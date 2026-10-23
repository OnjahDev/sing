import 'dotenv/config';
import { writeFileSync } from 'node:fs';
import { MistralConfigService } from '../src/mistral/mistral.config';
import { LlmCallQueue } from '../src/mistral/llm-call-queue.service';
import { MistralClient } from '../src/mistral/mistral.client';
import { MistralConversationsClient } from '../src/mistral/mistral-conversations.client';
import { MistralAgentProvisioner } from '../src/mistral/mistral-agent.provisioner';
import { LlmService } from '../src/llm/llm.service';
import type {
  AppSettingService,
  LlmModelTier,
} from '../src/app-settings/app-setting.service';
import { NewsSearchConfigService } from '../src/commercial-action-plan/news-verification/news-search.config';
import { TavilySearchProvider } from '../src/commercial-action-plan/news-verification/tavily-search.provider';
import { buildNewsBotUserAgent } from '../src/commercial-action-plan/news-verification/article-page-fetcher';
import { canonicalizeUrl } from '../src/commercial-action-plan/news-verification/url-canonical.util';
import { extractPublishedDate } from '../src/commercial-action-plan/news-verification/article-published-date.util';
import { isWithinRecency } from '../src/commercial-action-plan/news-verification/article-recency.util';
import {
  extractTitle,
  extractExcerpt,
} from '../src/commercial-action-plan/news-verification/article-content.util';
import { exhibitorNameMatches } from '../src/commercial-action-plan/news-verification/exhibitor-name-match.util';
import { buildBrief2SearchSpecs } from '../src/commercial-action-plan/brief2-search-specs';
import { getBrief2NewsDefaults } from '../src/commercial-action-plan/brief2-news-defaults';
import {
  articleRelevanceOutputSchema,
  type ArticleRelevanceVerdict,
} from '../src/commercial-action-plan/article-relevance.schema';

/**
 * A/B « palier LLM » du classifieur de pertinence du Brief 2 — 100 % LOCAL.
 *
 * Pour chaque exposant, fait UNE seule fois search Tavily + verify, puis classe le
 * MÊME jeu d'articles vérifiés avec MEDIUM (palier prod) ET LARGE. Le but est de
 * mesurer si LARGE rattrape les faux négatifs `isAboutExhibitor=false` constatés sur
 * les filiales de marques mondiales (TOYOTA FRANCE…). Comparaison à inputs identiques
 * → l'écart observé est imputable au seul palier de modèle.
 *
 *   npx tsx scripts/compare-brief2-tiers.ts                       # set par défaut
 *   npx tsx scripts/compare-brief2-tiers.ts "TOYOTA FRANCE" "AUDI AG - AUDI TRADITION"
 */

const MIN_CONFIDENCE = 0.5;
const MAX_AGE_DAYS = 365;
const SEARCH_TEMPERATURE = 0.2;
const FETCH_TIMEOUT_MS = 10_000;
const RELEVANCE_EXCERPT_MAX_CHARS = 600;
const RELEVANCE_INPUT_CAP = 30;
const TIERS: LlmModelTier[] = ['MEDIUM', 'LARGE'];

/** Comptes où verify passe mais la pertinence coupe tout (+ AUDI témoin qui marche). */
const DEFAULT_COMPANIES = [
  'TOYOTA FRANCE',
  'AUTO SPORTIVA',
  'BROAD ARROW FRANCE SAS',
  'AUDI AG - AUDI TRADITION',
];

const ARG_COMPANIES = process.argv.slice(2).filter((a) => a.trim().length > 0);
const COMPANIES = ARG_COMPANIES.length > 0 ? ARG_COMPANIES : DEFAULT_COMPANIES;
const OUTPUT_PATH = 'scripts/brief2-tier-comparison.md';

const stubSettings = {
  getModelTier: () => Promise.resolve('MEDIUM' as const),
  getModelTemperature: () => Promise.resolve(null),
  getSearchTemperature: () => Promise.resolve(SEARCH_TEMPERATURE),
} as unknown as AppSettingService;

type VerifiedTrace = {
  url: string;
  title: string | null;
  snippet: string | null;
  iso: string;
};

type Decision =
  | 'KEPT'
  | 'NOT_ABOUT'
  | 'NOT_ACTIONABLE'
  | 'LOW_CONF'
  | 'DUP_STORY'
  | 'NO_VERDICT';

type ArticleVerdict = {
  verdict: ArticleRelevanceVerdict | null;
  decision: Decision;
};

const USER_AGENT = buildNewsBotUserAgent();

async function rawFetch(url: string): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    if (!res.ok) return null;
    const ct = (res.headers.get('content-type') ?? '').toLowerCase();
    if (ct && !ct.includes('html')) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function toIso(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const ts = Date.parse(raw);
  return Number.isNaN(ts) ? null : new Date(ts).toISOString();
}

function delay(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

async function searchWithRetry(
  search: TavilySearchProvider,
  query: string,
  options: Parameters<TavilySearchProvider['search']>[1],
  attempts = 3,
): Promise<Awaited<ReturnType<TavilySearchProvider['search']>>> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await search.search(query, options);
    } catch (err) {
      lastErr = err;
      if (attempt < attempts) await delay(1500 * attempt);
    }
  }
  throw lastErr;
}

/** search + verify (mêmes filtres que la prod) → articles vérifiés triés par date. */
async function searchAndVerify(
  company: string,
  deps: {
    search: TavilySearchProvider;
    enrichmentKeywords: string[];
    stopwords: ReadonlySet<string>;
  },
  now: Date,
): Promise<VerifiedTrace[]> {
  const specs = buildBrief2SearchSpecs(company, undefined, {
    tradePressDomains: [],
    enrichmentKeywords: deps.enrichmentKeywords,
  });
  const lists = await Promise.all(
    specs.map((spec) =>
      searchWithRetry(deps.search, spec.query, {
        maxAgeDays: MAX_AGE_DAYS,
        includeDomains: spec.includeDomains,
        topic: spec.topic,
      }),
    ),
  );
  const byUrl = new Map<
    string,
    {
      url: string;
      title: string | null;
      snippet: string | null;
      tavilyDate: string | null;
    }
  >();
  for (const list of lists) {
    for (const r of list) {
      const url = canonicalizeUrl(r.url) ?? r.url;
      if (!byUrl.has(url)) {
        byUrl.set(url, {
          url,
          title: r.title ?? null,
          snippet: r.snippet ?? null,
          tavilyDate: r.publishedDate ?? null,
        });
      }
    }
  }

  const verified: VerifiedTrace[] = [];
  await Promise.all(
    [...byUrl.values()].map(async (c) => {
      const html = await rawFetch(c.url);
      if (!html) return;
      const iso = extractPublishedDate(html, c.url)?.iso ?? toIso(c.tavilyDate);
      if (!iso || !isWithinRecency(iso, now, MAX_AGE_DAYS)) return;
      const title = extractTitle(html) ?? c.title ?? '';
      const haystack = `${title} ${c.snippet ?? ''} ${extractExcerpt(html, 1500)}`;
      if (!exhibitorNameMatches(company, haystack, undefined, deps.stopwords))
        return;
      verified.push({
        url: c.url,
        title: title || c.title,
        snippet: c.snippet,
        iso,
      });
    }),
  );
  return verified.sort((a, b) => b.iso.localeCompare(a.iso));
}

function buildRelevancePrompt(
  exhibitorName: string,
  articles: ReadonlyArray<VerifiedTrace>,
  signalCategories: ReadonlyArray<string>,
): { systemPrompt: string; userPrompt: string } {
  const systemPrompt =
    "Tu es analyste veille. Tu juges la pertinence commerciale d'articles pour un " +
    'exposant donné. Tu réponds uniquement en JSON valide selon la consigne.';
  const blocks = articles
    .map((article, index) => {
      const excerpt = (article.snippet ?? '').slice(
        0,
        RELEVANCE_EXCERPT_MAX_CHARS,
      );
      return `Article id=${index + 1}\nURL : ${article.url}\nTitre : ${article.title ?? '(non disponible)'}\nExtrait : ${excerpt}`;
    })
    .join('\n\n');
  const userPrompt = `Exposant cible : « ${exhibitorName} ».

Pour CHAQUE article ci-dessous, juge :
- isAboutExhibitor : true UNIQUEMENT si l'article parle PRINCIPALEMENT de
  « ${exhibitorName} ». false si l'exposant n'est qu'une mention en passant, un lien
  connexe, ou si l'article porte sur le secteur / un concurrent / un autre acteur.
  Le NOM DE MARQUE compte, pas ses suffixes : « Safilo », « Safilo Group » et
  « Safilo France » désignent le MÊME exposant (ignore « France », « Group », « SAS »…).
  En revanche, une société DISTINCTE qui possède l'exposant (maison mère d'un autre
  nom, ex. un groupe qui rachète sa filiale) n'est PAS l'exposant.
- isActionable : true si c'est un signal exploitable par un commercial (nouveau
  produit, acquisition/fusion, nouveau marché, changement de stratégie, levée de
  fonds, ouverture, partenariat, distinction, bad buzz). false pour une actu
  générique, institutionnelle ou peu actionnable.
- category : une valeur parmi [${signalCategories.join(' | ')}].
- storyKey : identifiant court en kebab-case du FAIT d'actualité sous-jacent.
  Deux articles décrivant le MÊME événement DOIVENT avoir le MÊME storyKey.
- confidence : 0 à 1.

ARTICLES
${blocks}

Réponds UNIQUEMENT avec un objet JSON valide (sans markdown) :
{ "verdicts": [ { "id": 1, "isAboutExhibitor": true, "isActionable": true, "category": "nouveau_produit", "storyKey": "x", "confidence": 0.9 } ] }
Donne exactement un verdict par article, en reprenant l'« id » (numéro) de chaque article.`;
  return { systemPrompt, userPrompt };
}

/** Classe le jeu vérifié avec un palier donné — logique identique au classifieur prod. */
async function classifyWithTier(
  company: string,
  verified: VerifiedTrace[],
  tier: LlmModelTier,
  llm: LlmService,
  signalCategories: string[],
): Promise<ArticleVerdict[]> {
  if (verified.length === 0) return [];
  const input = verified.slice(0, RELEVANCE_INPUT_CAP);
  const { systemPrompt, userPrompt } = buildRelevancePrompt(
    company,
    input,
    signalCategories,
  );
  const output = await llm.generate({
    systemPrompt,
    userPrompt,
    modelTier: tier,
    schema: articleRelevanceOutputSchema,
    webSearch: false,
  });
  const verdictById = new Map(output.verdicts.map((v) => [v.id, v]));
  const seenStory = new Set<string>();
  return input.map((trace, index) => {
    const verdict = verdictById.get(index + 1) ?? null;
    if (!verdict) return { verdict, decision: 'NO_VERDICT' as Decision };
    if (!verdict.isAboutExhibitor) return { verdict, decision: 'NOT_ABOUT' };
    if (!verdict.isActionable) return { verdict, decision: 'NOT_ACTIONABLE' };
    if (verdict.confidence < MIN_CONFIDENCE)
      return { verdict, decision: 'LOW_CONF' };
    const storyKey = (verdict.storyKey ?? '').trim() || trace.url;
    if (seenStory.has(storyKey)) return { verdict, decision: 'DUP_STORY' };
    seenStory.add(storyKey);
    return { verdict, decision: 'KEPT' };
  });
}

function shortDecision(d: Decision): string {
  return {
    KEPT: '⭐ RETENU',
    NOT_ABOUT: 'about=false',
    NOT_ACTIONABLE: 'non-actionnable',
    LOW_CONF: 'conf<0.5',
    DUP_STORY: 'doublon',
    NO_VERDICT: 'no-verdict',
  }[d];
}

function fmtVerdict(av: ArticleVerdict): string {
  const v = av.verdict;
  if (!v) return shortDecision(av.decision);
  return `${shortDecision(av.decision)} (about=${v.isAboutExhibitor ? 'T' : 'F'} act=${v.isActionable ? 'T' : 'F'} conf=${v.confidence.toFixed(2)})`;
}

async function main(): Promise<void> {
  const searchConfig = new NewsSearchConfigService();
  if (!searchConfig.hasApiKey()) {
    console.error('TAVILY_API_KEY absente.');
    process.exit(1);
  }
  const mistralConfig = new MistralConfigService();
  if (!mistralConfig.hasApiKey()) {
    console.error('MISTRAL_API_KEY absente.');
    process.exit(1);
  }
  const defaults = getBrief2NewsDefaults();
  const stopwords = new Set(defaults.universalNameStopwords);
  const llm = new LlmService(
    mistralConfig,
    new LlmCallQueue(mistralConfig),
    new MistralClient(mistralConfig),
    new MistralConversationsClient(mistralConfig),
    new MistralAgentProvisioner(mistralConfig),
    stubSettings,
  );
  const deps = {
    search: new TavilySearchProvider(searchConfig),
    enrichmentKeywords: defaults.enrichmentKeywords,
    stopwords,
  };
  const now = new Date();

  const sections: string[] = [];
  const summaryRows: string[] = [];
  for (const [i, company] of COMPANIES.entries()) {
    console.log(`[${i + 1}/${COMPANIES.length}] ${company}…`);
    const verified = await searchAndVerify(company, deps, now);
    const byTier: Record<string, ArticleVerdict[]> = {};
    for (const tier of TIERS) {
      byTier[tier] = await classifyWithTier(
        company,
        verified,
        tier,
        llm,
        defaults.signalCategories,
      );
    }
    const keptByTier = Object.fromEntries(
      TIERS.map((t) => [
        t,
        byTier[t].filter((a) => a.decision === 'KEPT').length,
      ]),
    );
    const aboutTrueByTier = Object.fromEntries(
      TIERS.map((t) => [
        t,
        byTier[t].filter((a) => a.verdict?.isAboutExhibitor).length,
      ]),
    );
    console.log(
      `   → vérifiés ${verified.length} · retenus MEDIUM ${keptByTier.MEDIUM} / LARGE ${keptByTier.LARGE} · about=true MEDIUM ${aboutTrueByTier.MEDIUM} / LARGE ${aboutTrueByTier.LARGE}`,
    );
    summaryRows.push(
      `| ${company} | ${verified.length} | ${aboutTrueByTier.MEDIUM} → ${aboutTrueByTier.LARGE} | ${keptByTier.MEDIUM} → ${keptByTier.LARGE} |`,
    );

    const lines: string[] = [`## ${company}`, ''];
    lines.push(
      `Vérifiés : **${verified.length}** · retenus **MEDIUM ${keptByTier.MEDIUM} → LARGE ${keptByTier.LARGE}** · about=true **MEDIUM ${aboutTrueByTier.MEDIUM} → LARGE ${aboutTrueByTier.LARGE}**`,
    );
    lines.push('');
    if (verified.length === 0) {
      lines.push(
        '_0 article vérifié (goulot en amont : recall/verify, pas le palier LLM)._',
      );
      lines.push('');
      sections.push(lines.join('\n'));
      continue;
    }
    lines.push('| # | Article | MEDIUM | LARGE |');
    lines.push('|---|---|---|---|');
    verified.forEach((art, idx) => {
      const title = (art.title ?? '(sans titre)')
        .replace(/\s+/g, ' ')
        .slice(0, 70);
      const m = fmtVerdict(byTier.MEDIUM[idx]);
      const l = fmtVerdict(byTier.LARGE[idx]);
      const flag =
        byTier.MEDIUM[idx].decision !== byTier.LARGE[idx].decision ? ' ⚠️' : '';
      lines.push(
        `| ${idx + 1} | ${title} (${art.iso.slice(0, 10)}) | ${m} | ${l}${flag} |`,
      );
    });
    lines.push('');
    sections.push(lines.join('\n'));
  }

  const header = [
    '# Brief 2 — A/B palier LLM (MEDIUM vs LARGE) sur la pertinence',
    '',
    `Généré le ${now.toISOString().slice(0, 10)} · 100 % local · search+verify joué UNE fois par compte, puis classification du MÊME jeu vérifié par les deux paliers (écart imputable au seul modèle).`,
    '',
    'Lecture : `about` = isAboutExhibitor (T/F), `act` = isActionable, `conf` = confiance. ⚠️ = décision finale différente entre les deux paliers.',
    '',
    '## Synthèse',
    '',
    '| Compte | vérifiés | about=true (M → L) | retenus (M → L) |',
    '|---|---|---|---|',
    ...summaryRows,
    '',
    '---',
    '',
  ].join('\n');

  writeFileSync(OUTPUT_PATH, `${header}${sections.join('\n')}\n`, 'utf8');
  console.log(`\nComparatif écrit dans back/${OUTPUT_PATH}`);
}

main().catch((err: unknown) => {
  console.error('\nÉchec :', err instanceof Error ? err.message : err);
  process.exit(1);
});

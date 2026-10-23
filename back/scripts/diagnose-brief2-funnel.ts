import 'dotenv/config';
import { readFileSync, writeFileSync } from 'node:fs';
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
import {
  exhibitorNameMatches,
  significantNameTokens,
} from '../src/commercial-action-plan/news-verification/exhibitor-name-match.util';
import { isFetchableArticleUrl } from '../src/commercial-action-plan/news-verification/article-url-filter.util';
import { buildBrief2SearchSpecs } from '../src/commercial-action-plan/brief2-search-specs';
import { getBrief2NewsDefaults } from '../src/commercial-action-plan/brief2-news-defaults';
import {
  articleRelevanceOutputSchema,
  type ArticleRelevanceVerdict,
} from '../src/commercial-action-plan/article-relevance.schema';

/**
 * Diagnostic « entonnoir » du Brief 2 — back uniquement, 100 % LOCAL (clés dans
 * `back/.env`, aucune dépendance à la base ni au front).
 *
 * Pour CHAQUE exposant, rejoue le pipeline réel `search Tavily → verify → relevance`
 * et trace, ARTICLE PAR ARTICLE, où et pourquoi il est écarté ou retenu :
 *   - étape de recherche : quelle(s) requête(s) l'ont ramené ;
 *   - étape verify (en code) : HTTP non-2xx, type non-HTML, réseau/timeout, date
 *     absente, hors fenêtre 365 j, ou nom de l'exposant absent (garde-fou) ;
 *   - étape relevance (LLM) : verdict complet (isAboutExhibitor, isActionable,
 *     confidence, category, storyKey) puis décision (retenu, hors-sujet, non
 *     actionnable, confiance < seuil, ou doublon storyKey).
 *
 * Le but est de COMPRENDRE la restrictivité du système, pas de rédiger un brief :
 * il n'y a pas d'appel de rédaction (Phase 2).
 *
 * IMPORTANT — fidélité à la prod : ce script reproduit la même logique que
 * `Brief2NewsPipelineService` + `NewsVerificationService` + `ArticleRelevanceClassifier`
 * avec les défauts globaux versionnés (`brief2-news-defaults.json`). Faute d'accès
 * base, il NE charge PAS la config propre au salon (`ExpoSession.newsSearchDomains`,
 * stopwords additionnels, sites officiels par exposant). Cela correspond exactement à
 * ce que fait la prod pour une session dont les sources sectorielles ne sont pas encore
 * découvertes/configurées. Effet : recall de recherche minimal (pas de presse pro
 * sectorielle), ce qui n'affecte PAS les filtres verify/relevance étudiés ici.
 *
 *   npx tsx scripts/diagnose-brief2-funnel.ts                 # 20 comptes Rétromobile par défaut
 *   npx tsx scripts/diagnose-brief2-funnel.ts "VOLVO CAR FRANCE" "TOYOTA FRANCE"
 */

// Paramètres alignés sur la prod (Brief2NewsPipelineService).
const MODEL_TIER: LlmModelTier = 'MEDIUM'; // DEFAULT_BRIEF2_MODEL_TIER
const MIN_CONFIDENCE = 0.5; // DEFAULT_MIN_CONFIDENCE du classifieur
const MAX_AGE_DAYS = 365;
const MAX_ARTICLES = 3; // DEFAULT_MAX_ARTICLES (sélection finale)
const SEARCH_TEMPERATURE = 0.2;
const FETCH_TIMEOUT_MS = 10_000;
const EXCERPT_MAX_CHARS = 240;
// Taille de lot du classifieur (aligné sur DEFAULT_CHUNK_SIZE de la prod) : un trop
// gros lot fait timeouter Mistral (cas TOYOTA, 29 articles) et perd tout le compte.
const RELEVANCE_CHUNK_SIZE = 10;
// Le classifieur de prod tronque chaque extrait à 600 c. avant de l'envoyer au LLM.
const RELEVANCE_EXCERPT_MAX_CHARS = 600;

/** 20 premiers comptes Rétromobile 2027 (capture Salesforce du 2026-06-29). */
const DEFAULT_COMPANIES = [
  'VOLVO CAR FRANCE',
  'EMAS',
  'SAM HANCOCK',
  'MG MOTOR FRANCE',
  'MOTIKON',
  'ARTE LUSSO LIMITED',
  'M MOTORS AUTOMOBILES FRANCE',
  'BPM EXCLUSIVE',
  'TOURING SUPERLEGGERA',
  'AUTO SPORTIVA',
  'AUDI AG - AUDI TRADITION',
  'BOULEVARD MOTORCAR COMPANY',
  'TOYOTA FRANCE',
  'EVOLUTION GROUP',
  'HEDONIC',
  'ASCOTT COLLECTION',
  'BROAD ARROW FRANCE SAS',
  'FCA FRANCE',
  'HEIJSTEE',
  'MOTORWORLD',
];

const ARG_COMPANIES = process.argv.slice(2).filter((a) => a.trim().length > 0);
const COMPANIES = ARG_COMPANIES.length > 0 ? ARG_COMPANIES : DEFAULT_COMPANIES;

/**
 * Presse pro sectorielle pour la 4ᵉ passe de recherche. Chargée depuis le JSON produit
 * par `run-sector-discovery.ts` quand `BRIEF2_SECTOR_DOMAINS_FILE` pointe dessus
 * (sinon `[]` = run baseline « sans sources », comportement initial).
 */
function loadSectorDomains(): string[] {
  const file = process.env.BRIEF2_SECTOR_DOMAINS_FILE?.trim();
  if (!file) {
    return [];
  }
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8')) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((d): d is string => typeof d === 'string')
      : [];
  } catch (err) {
    console.error(
      `Lecture ${file} impossible : ${err instanceof Error ? err.message : String(err)}`,
    );
    return [];
  }
}

const SECTOR_DOMAINS = loadSectorDomains();
const OUTPUT_PATH =
  SECTOR_DOMAINS.length > 0
    ? 'scripts/brief2-funnel-retromobile-with-sources.md'
    : 'scripts/brief2-funnel-retromobile.md';

const stubSettings = {
  getModelTier: () => Promise.resolve(MODEL_TIER),
  getModelTemperature: () => Promise.resolve(null),
  getSearchTemperature: () => Promise.resolve(SEARCH_TEMPERATURE),
} as unknown as AppSettingService;

type VerifyStage =
  | 'OK'
  | 'SKIPPED_NON_ARTICLE'
  | 'FETCH_NON_2XX'
  | 'FETCH_NETWORK'
  | 'NOT_HTML'
  | 'NO_DATE'
  | 'TOO_OLD_OR_FUTURE'
  | 'NAME_MISMATCH';

type RelevanceDecision =
  | 'KEPT'
  | 'DROP_NOT_ABOUT'
  | 'DROP_NOT_ACTIONABLE'
  | 'DROP_LOW_CONFIDENCE'
  | 'DROP_DUP_STORY'
  | 'DROP_NO_VERDICT';

/** Trace complète d'un candidat à travers l'entonnoir. */
type CandidateTrace = {
  url: string;
  title: string | null;
  tavilyDate: string | null;
  snippet: string | null;
  foundByQueries: string[];
  // verify
  verifyStage: VerifyStage;
  verifyDetail: string;
  verifiedIso?: string;
  dateSource?: string;
  // relevance (seulement si verifyStage === 'OK')
  verdict?: ArticleRelevanceVerdict | null;
  relevanceDecision?: RelevanceDecision;
};

type CompanyOutcome = {
  company: string;
  nameTokens: string[]; // tokens significatifs du garde-fou nom
  queries: string[];
  rawCount: number; // somme brute toutes requêtes (avant dédup URL)
  uniqueCount: number;
  verifiedCount: number;
  relevantCount: number;
  selectedCount: number;
  traces: CandidateTrace[];
  error?: string;
};

const USER_AGENT = buildNewsBotUserAgent(); // neutre (pas de site salon en local)

/** Fetch brut CONSERVANT le statut (le fetcher de prod le masque en `null`). */
async function rawFetch(
  url: string,
): Promise<
  { ok: true; html: string } | { ok: false; stage: VerifyStage; detail: string }
> {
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
    if (!res.ok) {
      return {
        ok: false,
        stage: 'FETCH_NON_2XX',
        detail: `HTTP ${res.status}`,
      };
    }
    const ct = (res.headers.get('content-type') ?? '').toLowerCase();
    if (ct && !ct.includes('html')) {
      return { ok: false, stage: 'NOT_HTML', detail: ct };
    }
    return { ok: true, html: await res.text() };
  } catch (err) {
    const msg = err instanceof Error ? err.name : String(err);
    return { ok: false, stage: 'FETCH_NETWORK', detail: msg };
  } finally {
    clearTimeout(timer);
  }
}

function toIso(raw: string | null | undefined): string | null {
  if (!raw) {
    return null;
  }
  const ts = Date.parse(raw);
  return Number.isNaN(ts) ? null : new Date(ts).toISOString();
}

/** Pause non bloquante (backoff entre tentatives Tavily). */
function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Recherche Tavily avec quelques tentatives : l'API renvoie parfois un abort/`fetch
 * failed` transitoire qui, sinon, ferait tomber tout un compte à 0 article (faux
 * « système restrictif »). Backoff linéaire court.
 */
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
      if (attempt < attempts) {
        await delay(1500 * attempt);
      }
    }
  }
  throw lastErr;
}

/** Reproduit `NewsVerificationService.verifyOne` en exposant l'étape de rejet. */
async function verifyCandidate(
  company: string,
  trace: CandidateTrace,
  stopwords: ReadonlySet<string>,
  now: Date,
): Promise<void> {
  // Filtre URL non-article (PDF/doc/média) AVANT tout fetch — identique à la prod.
  if (!isFetchableArticleUrl(trace.url)) {
    trace.verifyStage = 'SKIPPED_NON_ARTICLE';
    trace.verifyDetail = 'URL non-article (PDF/doc/média)';
    return;
  }

  const fetched = await rawFetch(trace.url);
  if (!fetched.ok) {
    trace.verifyStage = fetched.stage;
    trace.verifyDetail = fetched.detail;
    return;
  }

  // Date : page (métadonnée/permalien) en priorité, sinon date Tavily en repli.
  const pageDate = extractPublishedDate(fetched.html, trace.url);
  const iso = pageDate?.iso ?? toIso(trace.tavilyDate);
  if (!iso) {
    trace.verifyStage = 'NO_DATE';
    trace.verifyDetail = 'aucune date (page + permalien + moteur)';
    return;
  }
  if (!isWithinRecency(iso, now, MAX_AGE_DAYS)) {
    trace.verifyStage = 'TOO_OLD_OR_FUTURE';
    trace.verifyDetail = `${iso.slice(0, 10)} (> ${MAX_AGE_DAYS} j ou futur)`;
    return;
  }

  const title = extractTitle(fetched.html) ?? trace.title ?? '';
  const snippet = trace.snippet?.trim() ?? '';
  const haystack = `${title} ${snippet} ${extractExcerpt(fetched.html, 1500)}`;
  if (!exhibitorNameMatches(company, haystack, undefined, stopwords)) {
    trace.verifyStage = 'NAME_MISMATCH';
    trace.verifyDetail = `nom « ${company} » absent de l'article`;
    return;
  }

  trace.verifyStage = 'OK';
  trace.verifiedIso = iso;
  trace.dateSource = pageDate?.source ?? 'search-provider';
  trace.verifyDetail = `${iso.slice(0, 10)} [${trace.dateSource}]`;
  // Titre lu dans la page : plus fiable que celui du moteur.
  if (title) {
    trace.title = title;
  }
}

/** Construit le prompt de pertinence — copie fidèle de `buildRelevancePrompt`. */
function buildRelevancePrompt(
  exhibitorName: string,
  articles: ReadonlyArray<CandidateTrace>,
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
      return `Article id=${index + 1}
URL : ${article.url}
Titre : ${article.title ?? '(non disponible)'}
Extrait : ${excerpt}`;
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
- storyKey : identifiant court en kebab-case du FAIT d'actualité sous-jacent
  (ex. « rachat-spy-serengeti »). Deux articles décrivant le MÊME événement (même
  annonce / opération, vus par des médias différents) DOIVENT avoir le MÊME storyKey ;
  des événements distincts ont des storyKey distincts.
- confidence : 0 à 1.

ARTICLES
${blocks}

Réponds UNIQUEMENT avec un objet JSON valide (sans markdown) :
{
  "verdicts": [
    { "id": 1, "isAboutExhibitor": true, "isActionable": true, "category": "nouveau_produit", "storyKey": "rachat-spy-serengeti", "confidence": 0.9 }
  ]
}
Donne exactement un verdict par article, en reprenant l'« id » (numéro) de chaque article.`;

  return { systemPrompt, userPrompt };
}

/**
 * Rejoue le classifieur de pertinence sur les articles vérifiés en annotant CHAQUE
 * article avec son verdict LLM + la décision retenir/écarter (logique identique à
 * `ArticleRelevanceClassifier.classify`, mais on conserve aussi les rejets).
 */
async function classifyVerified(
  company: string,
  verified: CandidateTrace[],
  llm: LlmService,
  signalCategories: string[],
): Promise<void> {
  if (verified.length === 0) {
    return;
  }
  // Découpe en lots séquentiels (comme la prod) : verdicts rapprochés par index
  // 1-based PROPRE AU LOT, puis reprojetés sur l'index global.
  const verdictByIndex = new Map<number, ArticleRelevanceVerdict>();
  let offset = 0;
  for (let i = 0; i < verified.length; i += RELEVANCE_CHUNK_SIZE) {
    const batch = verified.slice(i, i + RELEVANCE_CHUNK_SIZE);
    const { systemPrompt, userPrompt } = buildRelevancePrompt(
      company,
      batch,
      signalCategories,
    );
    const output = await llm.generate({
      systemPrompt,
      userPrompt,
      modelTier: MODEL_TIER,
      schema: articleRelevanceOutputSchema,
      webSearch: false,
    });
    for (const verdict of output.verdicts) {
      const globalIndex = offset + (verdict.id - 1);
      if (globalIndex >= offset && globalIndex < offset + batch.length) {
        verdictByIndex.set(globalIndex, verdict);
      }
    }
    offset += batch.length;
  }

  const seenStory = new Set<string>();
  // `verified` est trié par date décroissante → on garde l'occurrence la plus récente.
  verified.forEach((trace, index) => {
    const verdict = verdictByIndex.get(index) ?? null;
    trace.verdict = verdict;
    if (!verdict) {
      trace.relevanceDecision = 'DROP_NO_VERDICT';
      return;
    }
    if (!verdict.isAboutExhibitor) {
      trace.relevanceDecision = 'DROP_NOT_ABOUT';
      return;
    }
    if (!verdict.isActionable) {
      trace.relevanceDecision = 'DROP_NOT_ACTIONABLE';
      return;
    }
    if (verdict.confidence < MIN_CONFIDENCE) {
      trace.relevanceDecision = 'DROP_LOW_CONFIDENCE';
      return;
    }
    const storyKey = (verdict.storyKey ?? '').trim() || trace.url;
    if (seenStory.has(storyKey)) {
      trace.relevanceDecision = 'DROP_DUP_STORY';
      return;
    }
    seenStory.add(storyKey);
    trace.relevanceDecision = 'KEPT';
  });
}

async function runOne(
  company: string,
  deps: {
    search: TavilySearchProvider;
    llm: LlmService;
    enrichmentKeywords: string[];
    signalCategories: string[];
    stopwords: ReadonlySet<string>;
    sectorDomains: string[];
  },
  now: Date,
): Promise<CompanyOutcome> {
  const nameTokens = significantNameTokens(company, deps.stopwords);
  const outcome: CompanyOutcome = {
    company,
    nameTokens,
    queries: [],
    rawCount: 0,
    uniqueCount: 0,
    verifiedCount: 0,
    relevantCount: 0,
    selectedCount: 0,
    traces: [],
  };

  try {
    // Phase 1 — mêmes specs que la prod (sans presse pro ni site officiel : non
    // disponibles hors base). Ordre conservé pour tracer la requête d'origine.
    const specs = buildBrief2SearchSpecs(company, undefined, {
      tradePressDomains: deps.sectorDomains,
      enrichmentKeywords: deps.enrichmentKeywords,
    });
    outcome.queries = specs.map((s) => `[${s.topic}] ${s.query}`);

    const lists = await Promise.all(
      specs.map((spec) =>
        searchWithRetry(deps.search, spec.query, {
          maxAgeDays: MAX_AGE_DAYS,
          includeDomains: spec.includeDomains,
          topic: spec.topic,
        }),
      ),
    );
    outcome.rawCount = lists.reduce((sum, list) => sum + list.length, 0);

    // Fusion par URL canonique en gardant la trace des requêtes d'origine.
    const byUrl = new Map<string, CandidateTrace>();
    lists.forEach((list, specIndex) => {
      const label = outcome.queries[specIndex];
      for (const r of list) {
        const url = canonicalizeUrl(r.url) ?? r.url;
        const existing = byUrl.get(url);
        if (existing) {
          if (!existing.foundByQueries.includes(label)) {
            existing.foundByQueries.push(label);
          }
          continue;
        }
        byUrl.set(url, {
          url,
          title: r.title ?? null,
          tavilyDate: r.publishedDate ?? null,
          snippet: r.snippet ?? null,
          foundByQueries: [label],
          verifyStage: 'OK',
          verifyDetail: '',
        });
      }
    });
    const traces = [...byUrl.values()];
    outcome.uniqueCount = traces.length;

    // Verify (en code) — en parallèle, étape de rejet conservée par article.
    await Promise.all(
      traces.map((t) => verifyCandidate(company, t, deps.stopwords, now)),
    );

    // Tri date décroissante des vérifiés (comme la prod), puis relevance LLM.
    const verified = traces
      .filter((t) => t.verifyStage === 'OK')
      .sort((a, b) => (b.verifiedIso ?? '').localeCompare(a.verifiedIso ?? ''));
    outcome.verifiedCount = verified.length;

    await classifyVerified(company, verified, deps.llm, deps.signalCategories);

    outcome.relevantCount = verified.filter(
      (t) => t.relevanceDecision === 'KEPT',
    ).length;
    outcome.selectedCount = Math.min(outcome.relevantCount, MAX_ARTICLES);

    // Ordre d'affichage : vérifiés (par date) d'abord, puis les rejets verify.
    const rejected = traces.filter((t) => t.verifyStage !== 'OK');
    outcome.traces = [...verified, ...rejected];
    return outcome;
  } catch (err) {
    outcome.error = err instanceof Error ? err.message : String(err);
    return outcome;
  }
}

const VERIFY_LABEL: Record<VerifyStage, string> = {
  OK: 'vérifié',
  SKIPPED_NON_ARTICLE: 'ÉCARTÉ avant verify — URL non-article (PDF/doc/média)',
  FETCH_NON_2XX: 'REJET verify — page injoignable (HTTP non-2xx)',
  FETCH_NETWORK: 'REJET verify — erreur réseau / timeout',
  NOT_HTML: 'REJET verify — réponse non-HTML',
  NO_DATE: 'REJET verify — aucune date de publication vérifiable',
  TOO_OLD_OR_FUTURE: 'REJET verify — hors fenêtre 365 j (trop vieux / futur)',
  NAME_MISMATCH: "REJET verify — nom de l'exposant absent de l'article",
};

const RELEVANCE_LABEL: Record<RelevanceDecision, string> = {
  KEPT: 'RETENU',
  DROP_NOT_ABOUT: "REJET relevance — ne parle pas PRINCIPALEMENT de l'exposant",
  DROP_NOT_ACTIONABLE: 'REJET relevance — non actionnable commercialement',
  DROP_LOW_CONFIDENCE: `REJET relevance — confiance < ${MIN_CONFIDENCE}`,
  DROP_DUP_STORY:
    'REJET relevance — doublon (même storyKey, occurrence + ancienne)',
  DROP_NO_VERDICT: 'REJET relevance — aucun verdict LLM rendu pour cet article',
};

function clean(s: string | null | undefined): string {
  return (s ?? '').replace(/\s+/g, ' ').trim();
}

function renderArticle(t: CandidateTrace, index: number): string {
  const lines: string[] = [];
  const date =
    t.verifiedIso?.slice(0, 10) ??
    clean(t.tavilyDate).slice(0, 10) ??
    '????-??-??';
  const title = clean(t.title) || '(sans titre)';
  lines.push(`${index}. **${title}**`);
  lines.push(`   - URL : ${t.url}`);
  lines.push(
    `   - Date : ${date || '????-??-??'} · trouvé par : ${t.foundByQueries.join(' ; ')}`,
  );

  if (t.verifyStage !== 'OK') {
    lines.push(`   - ❌ ${VERIFY_LABEL[t.verifyStage]} (${t.verifyDetail})`);
    return lines.join('\n');
  }

  lines.push(`   - ✅ verify OK (${t.verifyDetail})`);
  const v = t.verdict;
  if (t.relevanceDecision === 'KEPT') {
    lines.push(
      `   - ⭐ ${RELEVANCE_LABEL.KEPT} — about=${v?.isAboutExhibitor} · actionable=${v?.isActionable} · conf=${v?.confidence?.toFixed(2)} · cat=${v?.category ?? '—'} · story=${v?.storyKey ?? '—'}`,
    );
  } else if (t.relevanceDecision) {
    const verdictStr = v
      ? `about=${v.isAboutExhibitor} · actionable=${v.isActionable} · conf=${v.confidence.toFixed(2)} · cat=${v.category ?? '—'} · story=${v.storyKey ?? '—'}`
      : '(pas de verdict)';
    lines.push(`   - ❌ ${RELEVANCE_LABEL[t.relevanceDecision]}`);
    lines.push(`     verdict LLM : ${verdictStr}`);
  }
  const excerpt = clean(t.snippet).slice(0, EXCERPT_MAX_CHARS);
  if (excerpt) {
    lines.push(
      `   - Extrait : ${excerpt}${clean(t.snippet).length > EXCERPT_MAX_CHARS ? '…' : ''}`,
    );
  }
  return lines.join('\n');
}

function renderCompany(o: CompanyOutcome): string {
  const lines: string[] = [];
  lines.push(`## ${o.company}`);
  lines.push('');
  lines.push(
    `Garde-fou nom — tokens significatifs : ${o.nameTokens.map((t) => `\`${t}\``).join(', ') || '(aucun)'}`,
  );
  lines.push('');
  lines.push('Requêtes Tavily :');
  for (const q of o.queries) {
    lines.push(`- ${q}`);
  }
  lines.push('');
  if (o.error) {
    lines.push(`> ⚠️ Échec : ${o.error}`);
    lines.push('');
    return lines.join('\n');
  }
  lines.push(
    `**Entonnoir** : ${o.rawCount} bruts → ${o.uniqueCount} uniques → ${o.verifiedCount} vérifiés → ${o.relevantCount} pertinents → ${o.selectedCount} retenus (cap ${MAX_ARTICLES}).`,
  );
  lines.push('');
  if (o.traces.length === 0) {
    lines.push('_Aucun résultat Tavily._');
    lines.push('');
    return lines.join('\n');
  }
  o.traces.forEach((t, i) => {
    lines.push(renderArticle(t, i + 1));
    lines.push('');
  });
  return lines.join('\n');
}

function renderSummary(outcomes: CompanyOutcome[]): string {
  const verifyCounts: Record<string, number> = {};
  const relevanceCounts: Record<string, number> = {};
  let unique = 0;
  let verified = 0;
  let relevant = 0;
  for (const o of outcomes) {
    unique += o.uniqueCount;
    verified += o.verifiedCount;
    relevant += o.relevantCount;
    for (const t of o.traces) {
      verifyCounts[t.verifyStage] = (verifyCounts[t.verifyStage] ?? 0) + 1;
      if (t.verifyStage === 'OK' && t.relevanceDecision) {
        relevanceCounts[t.relevanceDecision] =
          (relevanceCounts[t.relevanceDecision] ?? 0) + 1;
      }
    }
  }

  const lines: string[] = [];
  lines.push('## Synthèse globale — où meurent les articles');
  lines.push('');
  lines.push(
    `Entonnoir cumulé (${outcomes.length} comptes) : **${unique} articles uniques** trouvés → **${verified} vérifiés** → **${relevant} pertinents**.`,
  );
  lines.push('');
  lines.push('### Étape VERIFY (en code) — ventilation par issue');
  lines.push('');
  lines.push('| Issue | Articles |');
  lines.push('|---|---|');
  for (const [stage, n] of Object.entries(verifyCounts).sort(
    (a, b) => b[1] - a[1],
  )) {
    lines.push(`| ${VERIFY_LABEL[stage as VerifyStage]} | ${n} |`);
  }
  lines.push('');
  lines.push('### Étape RELEVANCE (LLM) — ventilation des articles vérifiés');
  lines.push('');
  lines.push('| Décision | Articles |');
  lines.push('|---|---|');
  for (const [dec, n] of Object.entries(relevanceCounts).sort(
    (a, b) => b[1] - a[1],
  )) {
    lines.push(`| ${RELEVANCE_LABEL[dec as RelevanceDecision]} | ${n} |`);
  }
  lines.push('');
  lines.push('### Par compte');
  lines.push('');
  lines.push('| Compte | bruts | uniques | vérifiés | pertinents | retenus |');
  lines.push('|---|---|---|---|---|---|');
  for (const o of outcomes) {
    lines.push(
      `| ${o.company} | ${o.rawCount} | ${o.uniqueCount} | ${o.verifiedCount} | ${o.relevantCount} | ${o.selectedCount} |`,
    );
  }
  lines.push('');
  return lines.join('\n');
}

async function main(): Promise<void> {
  const searchConfig = new NewsSearchConfigService();
  if (!searchConfig.hasApiKey()) {
    console.error('TAVILY_API_KEY absente de back/.env.');
    process.exit(1);
  }
  const mistralConfig = new MistralConfigService();
  if (!mistralConfig.hasApiKey()) {
    console.error('MISTRAL_API_KEY absente de back/.env.');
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
    llm,
    enrichmentKeywords: defaults.enrichmentKeywords,
    signalCategories: defaults.signalCategories,
    stopwords,
    sectorDomains: SECTOR_DOMAINS,
  };

  const now = new Date();
  const outcomes: CompanyOutcome[] = [];
  for (const [index, company] of COMPANIES.entries()) {
    console.log(`[${index + 1}/${COMPANIES.length}] ${company}…`);
    const outcome = await runOne(company, deps, now);
    console.log(
      `   → bruts ${outcome.rawCount} · uniques ${outcome.uniqueCount} · vérifiés ${outcome.verifiedCount} · pertinents ${outcome.relevantCount} · retenus ${outcome.selectedCount}${
        outcome.error ? ` · ERREUR: ${outcome.error}` : ''
      }`,
    );
    outcomes.push(outcome);
  }

  const sourcesLine =
    SECTOR_DOMAINS.length > 0
      ? `> ✅ **Avec presse spécialisée** : 4ᵉ passe de recherche ciblée sur ${SECTOR_DOMAINS.length} domaine(s) sectoriel(s) découverts pour Rétromobile : ${SECTOR_DOMAINS.map((d) => `\`${d}\``).join(', ')}. Les stopwords additionnels du salon et les sites officiels par exposant restent absents (base hors-ligne).`
      : "> ⚠️ **Sans presse spécialisée (baseline)** : faute d'accès base (VM hors-ligne), la presse pro sectorielle (`ExpoSession.newsSearchDomains`), les stopwords additionnels du salon et les sites officiels par exposant ne sont PAS chargés. On utilise les défauts globaux versionnés (`brief2-news-defaults.json`) et le socle universel de stopwords. C'est le comportement prod d'une session dont les sources ne sont pas encore découvertes.";
  const header = [
    '# Brief 2 — diagnostic « entonnoir » Rétromobile 2027',
    '',
    `Généré le ${now.toISOString().slice(0, 10)} · branche \`feat/sector-source-auto-discovery\` · exécution 100 % locale (Tavily + Mistral, sans base ni VM).`,
    '',
    'Pipeline réel rejoué : **search Tavily → verify (HTTP 200 + date réelle + < 365 j + garde-fou nom) → relevance LLM (Mistral MEDIUM) + dédup storyKey**. Pas de rédaction (Phase 2).',
    '',
    `Paramètres : modelTier=${MODEL_TIER} · minConfidence=${MIN_CONFIDENCE} · maxAgeDays=${MAX_AGE_DAYS} · maxArticles=${MAX_ARTICLES}.`,
    '',
    sourcesLine,
    '',
    '---',
    '',
  ].join('\n');

  const body =
    renderSummary(outcomes) +
    '\n---\n\n# Détail par compte\n\n' +
    outcomes.map(renderCompany).join('\n---\n\n');

  writeFileSync(OUTPUT_PATH, `${header}${body}\n`, 'utf8');
  console.log(`\nRapport écrit dans back/${OUTPUT_PATH}`);
}

main().catch((err: unknown) => {
  console.error(
    '\nÉchec du diagnostic :',
    err instanceof Error ? err.message : err,
  );
  process.exit(1);
});

import 'dotenv/config';
import { MistralConfigService } from '../src/mistral/mistral.config';
import { LlmCallQueue } from '../src/mistral/llm-call-queue.service';
import { MistralClient } from '../src/mistral/mistral.client';
import { MistralConversationsClient } from '../src/mistral/mistral-conversations.client';
import { MistralAgentProvisioner } from '../src/mistral/mistral-agent.provisioner';
import { LlmService } from '../src/llm/llm.service';
import type { AppSettingService } from '../src/app-settings/app-setting.service';
import { ArticlePageFetcher } from '../src/commercial-action-plan/news-verification/article-page-fetcher';
import {
  NewsVerificationService,
  type VerifiedArticle,
} from '../src/commercial-action-plan/news-verification/news-verification.service';
import { NewsSearchConfigService } from '../src/commercial-action-plan/news-verification/news-search.config';
import { TavilySearchProvider } from '../src/commercial-action-plan/news-verification/tavily-search.provider';
import { LinkupSearchConfigService } from '../src/commercial-action-plan/news-verification/linkup-search.config';
import { LinkupSearchProvider } from '../src/commercial-action-plan/news-verification/linkup-search.provider';
import { ArticleRelevanceClassifier } from '../src/commercial-action-plan/article-relevance.classifier';
import {
  buildBrief2SearchSpecs,
  type Brief2SearchSpec,
} from '../src/commercial-action-plan/brief2-search-specs';
import { opticalPilotSearchConfig } from './diagnostic-fixtures';
import type {
  NewsSearchProvider,
  NewsSearchResult,
} from '../src/commercial-action-plan/news-verification/news-search-provider';

/**
 * Comparatif Tavily vs Linkup sur le pipeline **complet** du Brief 2
 * (`search → verify → classify`), pour mesurer non plus la Phase 1 brute mais les
 * **actualités réellement retenues** en bout de chaîne.
 *
 * Pour chaque exposant et chaque moteur : recherche (stratégie Brief2) → vérification
 * (fetch + date réelle + fraîcheur < 365 j + garde-fou nom) → classifieur LLM
 * (principalement sur l'exposant + actionnable). Compte candidats → vérifiés → retenus
 * et liste les actus retenues (date + titre + source).
 *
 *   npx tsx scripts/compare-pipeline-tavily-linkup.ts "SAFILO FRANCE" "MARCOLIN SPA"
 */

const MAX_AGE_DAYS = 365;
/** Plafond d'articles vérifiés envoyés au classifieur LLM (ménage le free tier). */
const CLASSIFY_CAP = 25;

const COMPANIES = (() => {
  const names = process.argv.slice(2).filter((a) => a.trim().length > 0);
  return names.length > 0
    ? names
    : ['SAFILO FRANCE', 'MARCOLIN SPA', 'HOYA VISION CARE'];
})();

const stubSettings = {
  getModelTier: () => Promise.resolve('SMALL' as const),
  getModelTemperature: () => Promise.resolve(null),
  getSearchTemperature: () => Promise.resolve(0.2),
} as unknown as AppSettingService;

function urlKey(raw: string): string {
  try {
    const u = new URL(raw);
    return `${u.hostname.replace(/^www\./i, '').toLowerCase()}${u.pathname.replace(/\/+$/, '')}`;
  } catch {
    return raw.trim().toLowerCase();
  }
}

function dedupe(results: NewsSearchResult[]): NewsSearchResult[] {
  const seen = new Set<string>();
  const unique: NewsSearchResult[] = [];
  for (const r of results) {
    const key = urlKey(r.url);
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(r);
    }
  }
  return unique;
}

/** Pour Linkup, le `topic` n'existe pas : on fusionne les passes de requête identiques. */
function collapseSpecs(specs: Brief2SearchSpec[]): Brief2SearchSpec[] {
  const seen = new Set<string>();
  return specs.filter((s) => {
    const key = `${s.query}::${(s.includeDomains ?? []).join(',')}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function host(raw: string): string {
  try {
    return new URL(raw).hostname.replace(/^www\./i, '');
  } catch {
    return raw;
  }
}

type Deps = {
  verification: NewsVerificationService;
  relevance: ArticleRelevanceClassifier;
};

type PipelineOutcome = {
  candidates: number;
  verified: number;
  relevant: VerifiedArticle[];
};

async function runPipeline(
  label: string,
  provider: NewsSearchProvider,
  specs: Brief2SearchSpec[],
  company: string,
  deps: Deps,
): Promise<PipelineOutcome> {
  const lists = await Promise.all(
    specs.map((spec) =>
      provider.search(spec.query, {
        maxAgeDays: MAX_AGE_DAYS,
        includeDomains: spec.includeDomains,
        topic: spec.topic,
      }),
    ),
  );
  const candidates = dedupe(lists.flat());
  const verified = await deps.verification.verify(candidates, {
    referenceNow: new Date(),
    exhibitorName: company,
  });
  const capped = verified.slice(0, CLASSIFY_CAP);
  if (verified.length > CLASSIFY_CAP) {
    console.log(
      `  [${label}] ${verified.length} vérifiés → plafonnés à ${CLASSIFY_CAP} pour le classifieur`,
    );
  }
  const relevant = await deps.relevance.filter(company, capped);
  return { candidates: candidates.length, verified: verified.length, relevant };
}

function printOutcome(label: string, o: PipelineOutcome): void {
  console.log(
    `  ${label} : ${o.candidates} candidats → ${o.verified} vérifiés → ${o.relevant.length} actus retenues`,
  );
  for (const a of o.relevant) {
    console.log(
      `      ★ ${a.publishedIso.slice(0, 10)}  [${host(a.url)}]  ${a.title ?? '(sans titre)'}`,
    );
  }
}

async function main(): Promise<void> {
  const tavilyConfig = new NewsSearchConfigService();
  const linkupConfig = new LinkupSearchConfigService();
  const mistralConfig = new MistralConfigService();

  if (!tavilyConfig.hasApiKey()) {
    console.error('TAVILY_API_KEY absente de back/.env.');
    process.exit(1);
  }
  if (!linkupConfig.hasApiKey()) {
    console.error('LINKUP_API_KEY absente de back/.env.');
    process.exit(1);
  }
  if (!mistralConfig.hasApiKey()) {
    console.error('MISTRAL_API_KEY absente de back/.env (classifieur LLM).');
    process.exit(1);
  }

  const llm = new LlmService(
    mistralConfig,
    new LlmCallQueue(mistralConfig),
    new MistralClient(mistralConfig),
    new MistralConversationsClient(mistralConfig),
    new MistralAgentProvisioner(mistralConfig),
    stubSettings,
  );
  const deps: Deps = {
    verification: new NewsVerificationService(new ArticlePageFetcher()),
    relevance: new ArticleRelevanceClassifier(llm),
  };
  const tavily = new TavilySearchProvider(tavilyConfig);
  const linkup = new LinkupSearchProvider(linkupConfig);

  console.log(
    `Comparatif pipeline complet Tavily vs Linkup — ${MAX_AGE_DAYS} j — ` +
      `profondeur Linkup « ${linkupConfig.depth} » — classifieur SMALL\n` +
      `(la prod ne garde que les 3 plus récentes ; on liste ici toutes les retenues)`,
  );

  const summary: Array<{
    company: string;
    tav: PipelineOutcome;
    lnk: PipelineOutcome;
  }> = [];

  for (const company of COMPANIES) {
    console.log(`\n${'='.repeat(72)}\n${company}`);
    const specs = buildBrief2SearchSpecs(
      company,
      undefined,
      opticalPilotSearchConfig(),
    );
    // Séquentiel : le LLM (free tier, concurrence 1) est partagé entre les deux moteurs.
    const tav = await runPipeline('Tavily', tavily, specs, company, deps);
    printOutcome('Tavily', tav);
    const lnk = await runPipeline(
      'Linkup',
      linkup,
      collapseSpecs(specs),
      company,
      deps,
    );
    printOutcome('Linkup', lnk);
    summary.push({ company, tav, lnk });
  }

  console.log(`\n${'='.repeat(72)}\nSYNTHÈSE (candidats → vérifiés → retenus)`);
  for (const s of summary) {
    console.log(
      `  ${s.company.padEnd(20)} ` +
        `Tavily ${s.tav.candidates}→${s.tav.verified}→${s.tav.relevant.length}   ` +
        `Linkup ${s.lnk.candidates}→${s.lnk.verified}→${s.lnk.relevant.length}`,
    );
  }
}

main().catch((err: unknown) => {
  console.error('\nÉchec :', err instanceof Error ? err.message : err);
  process.exit(1);
});

import 'dotenv/config';
import { writeFileSync } from 'node:fs';
import { MistralConfigService } from '../src/mistral/mistral.config';
import { LlmCallQueue } from '../src/mistral/llm-call-queue.service';
import { MistralClient } from '../src/mistral/mistral.client';
import { MistralConversationsClient } from '../src/mistral/mistral-conversations.client';
import { MistralAgentProvisioner } from '../src/mistral/mistral-agent.provisioner';
import { LlmService } from '../src/llm/llm.service';
import type { AppSettingService } from '../src/app-settings/app-setting.service';
import { ArticlePageFetcher } from '../src/commercial-action-plan/news-verification/article-page-fetcher';
import { NewsVerificationService } from '../src/commercial-action-plan/news-verification/news-verification.service';
import { NewsSearchConfigService } from '../src/commercial-action-plan/news-verification/news-search.config';
import { TavilySearchProvider } from '../src/commercial-action-plan/news-verification/tavily-search.provider';
import {
  ArticleRelevanceClassifier,
  type ClassifiedArticle,
} from '../src/commercial-action-plan/article-relevance.classifier';
import { buildBrief2SearchSpecs } from '../src/commercial-action-plan/brief2-search-specs';
import { opticalPilotSearchConfig } from './diagnostic-fixtures';

/**
 * Batch diagnostic de la RÉCUPÉRATION d'articles du Brief 2 — back only.
 *
 * Rejoue search Tavily → verify → relevance pour chaque exposant et écrit un
 * fichier structuré listant, par compte, les ARTICLES RETENUS (sélection finale)
 * avec date, titre, catégorie, confiance, URL et extrait. Pas de rédaction LLM :
 * le but est de juger le choix des articles. Les clés sont lues dans `back/.env`.
 *
 *   npx tsx scripts/batch-brief2-pipeline.ts
 */

const SEARCH_TEMPERATURE = 0.2;
const EXCERPT_MAX_CHARS = 300;
// Palier LLM pour CE diagnostic uniquement (le stub n'affecte ni la prod ni les
// autres appels Mistral). On teste « LARGE » pour juger l'effet sur la sélection.
const MODEL_TIER = 'MEDIUM' as const;

const DEFAULT_COMPANIES = [
  'CHINA OPTOMETRIC & OPTICAL ASSOCIATION',
  'YYC EXHIBITION SERVICE LIMITED',
  'MARCOLIN SPA',
  'NOVACEL',
  'SAFILO FRANCE',
  'CLUB OPTICLIBRE',
  'MARCHON FRANCE',
  'SEAPORT SAS',
  'NIDEK',
  'HOYA VISION CARE',
];

// Comptes passés en argv (retest ciblé) → fichier dédié ; sinon liste complète.
const ARG_COMPANIES = process.argv.slice(2).filter((a) => a.trim().length > 0);
const COMPANIES = ARG_COMPANIES.length > 0 ? ARG_COMPANIES : DEFAULT_COMPANIES;
const OUTPUT_PATH =
  ARG_COMPANIES.length > 0
    ? 'scripts/brief2-retest-results.txt'
    : 'scripts/brief2-batch-results.txt';

const stubSettings = {
  getModelTier: () => Promise.resolve(MODEL_TIER),
  getModelTemperature: () => Promise.resolve(null),
  getSearchTemperature: () => Promise.resolve(SEARCH_TEMPERATURE),
} as unknown as AppSettingService;

type CompanyOutcome = {
  company: string;
  selected: ClassifiedArticle[];
  tavilyCount: number;
  verifiedCount: number;
  note?: string;
  error?: string;
};

async function runOne(
  company: string,
  deps: {
    search: TavilySearchProvider;
    verification: NewsVerificationService;
    relevance: ArticleRelevanceClassifier;
  },
): Promise<CompanyOutcome> {
  const base: CompanyOutcome = {
    company,
    selected: [],
    tavilyCount: 0,
    verifiedCount: 0,
  };
  try {
    // Phase 1 — recherche Tavily multi-requêtes, fusion par URL.
    const lists = await Promise.all(
      buildBrief2SearchSpecs(
        company,
        undefined,
        opticalPilotSearchConfig(),
      ).map((spec) =>
        deps.search.search(spec.query, {
          maxAgeDays: 365,
          includeDomains: spec.includeDomains,
          topic: spec.topic,
        }),
      ),
    );
    const seen = new Set<string>();
    const results = lists.flat().filter((result) => {
      if (seen.has(result.url)) {
        return false;
      }
      seen.add(result.url);
      return true;
    });
    base.tavilyCount = results.length;

    // Verify — joignable + date réelle + < 365 j + garde-fou nom exposant.
    const verified = await deps.verification.verify(results, {
      referenceNow: new Date(),
      exhibitorName: company,
    });
    base.verifiedCount = verified.length;
    if (verified.length === 0) {
      base.note =
        'aucun article vérifié (injoignable / date absente / hors fenêtre)';
      return base;
    }

    // Relevance — classifieur LLM + dédup sémantique par storyKey.
    base.selected = await deps.relevance.classify(company, verified);
    if (base.selected.length === 0) {
      base.note =
        'articles vérifiés présents mais aucun jugé pertinent/actionnable';
    }
    return base;
  } catch (err: unknown) {
    base.error = err instanceof Error ? err.message : String(err);
    return base;
  }
}

function renderBlock(outcome: CompanyOutcome): string {
  const lines: string[] = [outcome.company, ''];

  if (outcome.error) {
    lines.push(`(échec : ${outcome.error})`);
  } else if (outcome.selected.length === 0) {
    lines.push(`(aucun article retenu — ${outcome.note})`);
  } else {
    outcome.selected.forEach((entry, index) => {
      const { article, verdict } = entry;
      const date = article.publishedIso.slice(0, 10);
      const category = verdict?.category ?? '—';
      const confidence =
        verdict?.confidence != null ? verdict.confidence.toFixed(2) : '—';
      const excerpt = article.excerpt
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, EXCERPT_MAX_CHARS);
      lines.push(`${index + 1}. ${article.title ?? '(sans titre)'}`);
      lines.push(
        `   Date: ${date} · Catégorie: ${category} · Confiance: ${confidence}`,
      );
      lines.push(`   URL: ${article.url}`);
      if (excerpt) {
        lines.push(
          `   Extrait: ${excerpt}${article.excerpt.length > EXCERPT_MAX_CHARS ? '…' : ''}`,
        );
      }
      lines.push('');
    });
    lines.pop();
  }

  lines.push('');
  lines.push(
    `[diagnostic] Tavily: ${outcome.tavilyCount} · vérifiés: ${outcome.verifiedCount} · retenus: ${outcome.selected.length}`,
  );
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
    verification: new NewsVerificationService(new ArticlePageFetcher()),
    relevance: new ArticleRelevanceClassifier(llm),
  };

  const outcomes: CompanyOutcome[] = [];
  for (const [index, company] of COMPANIES.entries()) {
    console.log(`[${index + 1}/${COMPANIES.length}] ${company}…`);
    const outcome = await runOne(company, deps);
    console.log(
      `   → Tavily ${outcome.tavilyCount} · vérifiés ${outcome.verifiedCount} · retenus ${outcome.selected.length}${
        outcome.error ? ` · ERREUR: ${outcome.error}` : ''
      }`,
    );
    outcomes.push(outcome);
  }

  const header = [
    'Brief 2 — récupération & sélection des articles (sans rédaction)',
    'Pipeline : search Tavily → verify (HTTP 200 + date réelle + < 365 j + nom) → relevance LLM + dédup',
    `Comptes: ${COMPANIES.length}`,
    '',
    '='.repeat(72),
    '',
  ].join('\n');
  const body = outcomes.map(renderBlock).join('\n\n----\n\n');
  writeFileSync(OUTPUT_PATH, `${header}${body}\n`, 'utf8');
  console.log(`\nRésultats écrits dans back/${OUTPUT_PATH}`);
}

main().catch((err: unknown) => {
  console.error('\nÉchec du batch :', err instanceof Error ? err.message : err);
  process.exit(1);
});

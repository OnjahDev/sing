import 'dotenv/config';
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
  buildBrief2WriteUserPrompt,
  formatVerifiedArticles,
} from '../src/commercial-action-plan/brief2-write-prompt.builder';
import { llmBrief2OutputSchema } from '../src/commercial-action-plan/llm-output-brief2.schema';
import { ArticleRelevanceClassifier } from '../src/commercial-action-plan/article-relevance.classifier';

/**
 * Script de diagnostic du pipeline Brief 2 — back uniquement, sans front ni DB.
 *
 * Rejoue chaque étape (search Tavily → verify → write Mistral) et imprime le détail
 * intermédiaire : résultats de recherche, dates réelles vérifiées, et brief final.
 *
 * Lancer depuis `back/` (les clés sont lues dans `back/.env`, jamais imprimées) :
 *   npx tsx scripts/test-brief2-pipeline.ts "HOYA Vision Care" fr-FR
 */

const SEARCH_TEMPERATURE = 0.2;

/** Stub de settings : valeurs par défaut, évite toute dépendance à la base. */
const stubSettings = {
  getModelTier: () => Promise.resolve('SMALL' as const),
  getModelTemperature: () => Promise.resolve(null),
  getSearchTemperature: () => Promise.resolve(SEARCH_TEMPERATURE),
} as unknown as AppSettingService;

function line(): void {
  console.log('─'.repeat(72));
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const company = args[0];
  const locale = args.find((a) => a === 'fr-FR' || a === 'en-GB') ?? 'fr-FR';
  const officialSiteUrl = args.find((a) => a.startsWith('http'));
  if (!company) {
    console.error(
      'Usage : npx tsx scripts/test-brief2-pipeline.ts "<entreprise>" "[site officiel https://…]" "[fr-FR|en-GB]"',
    );
    process.exit(1);
  }

  const searchConfig = new NewsSearchConfigService();
  if (!searchConfig.hasApiKey()) {
    console.error(
      'TAVILY_API_KEY absente de back/.env — ajoute ta clé Tavily puis relance.',
    );
    process.exit(1);
  }
  const mistralConfig = new MistralConfigService();
  if (!mistralConfig.hasApiKey()) {
    console.error(
      'MISTRAL_API_KEY absente de back/.env — nécessaire pour la rédaction (Phase 2).',
    );
    process.exit(1);
  }

  const search = new TavilySearchProvider(searchConfig);
  const verification = new NewsVerificationService(new ArticlePageFetcher());
  const llm = new LlmService(
    mistralConfig,
    new LlmCallQueue(mistralConfig),
    new MistralClient(mistralConfig),
    new MistralConversationsClient(mistralConfig),
    new MistralAgentProvisioner(mistralConfig),
    stubSettings,
  );
  const relevance = new ArticleRelevanceClassifier(llm);

  console.log(`\nTest pipeline Brief 2 — « ${company} » (${locale})`);

  // ── Phase 1 — recherche Tavily ─────────────────────────────────────────
  line();
  console.log('PHASE 1 — recherche Tavily (topic=news, < 365 j)…');
  const officialDomain = officialSiteUrl
    ? new URL(officialSiteUrl).hostname.replace(/^www\./i, '').toLowerCase()
    : undefined;
  const specs: Array<{ query: string; includeDomains?: string[] }> = [
    { query: company },
    { query: `${company} new product launch acquisition partnership opening` },
  ];
  if (officialDomain) {
    console.log(`Requête site officiel ciblée : ${officialDomain}`);
    specs.push({ query: company, includeDomains: [officialDomain] });
  }
  const lists = await Promise.all(
    specs.map((spec) =>
      search.search(spec.query, {
        maxAgeDays: 365,
        includeDomains: spec.includeDomains,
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
  console.log(
    `\nRésultats Tavily (fusionnés sur ${specs.length} requêtes) : ${results.length}`,
  );
  for (const result of results) {
    console.log(`  • ${result.publishedDate ?? '????-??-??'}  ${result.url}`);
  }

  // ── Verify — code ──────────────────────────────────────────────────────
  line();
  console.log(
    `VERIFY — ${results.length} candidat(s) (HTTP 200 + date réelle + < 365 j + nom « ${company} »)…`,
  );
  const verified = await verification.verify(results, {
    referenceNow: new Date(),
    exhibitorName: company,
  });

  console.log(
    `\nArticles vérifiés (joignables + date réelle de la page + < 365 j) : ${verified.length}`,
  );
  for (const article of verified) {
    console.log(
      `  ✓ ${article.publishedIso.slice(0, 10)}  [${article.dateSource}]  ${
        article.title ?? '(sans titre)'
      }`,
    );
    console.log(`      ${article.url}`);
  }

  if (verified.length === 0) {
    line();
    console.log(
      'Aucun article vérifié → en prod, message de repli « Peu de signaux publics ».',
    );
    return;
  }

  // ── Relevance — classifieur LLM ────────────────────────────────────────
  line();
  console.log(
    'RELEVANCE — classifieur LLM (principalement sur l’exposant + actionnable)…',
  );
  const relevant = await relevance.filter(company, verified);
  console.log(`\nArticles pertinents retenus : ${relevant.length}`);
  for (const article of relevant) {
    console.log(
      `  ★ ${article.publishedIso.slice(0, 10)}  ${article.title ?? '(sans titre)'}`,
    );
  }

  if (relevant.length === 0) {
    line();
    console.log(
      'Aucun article pertinent → en prod, message de repli « Peu de signaux publics ».',
    );
    return;
  }

  // ── Phase 2 — rédaction ────────────────────────────────────────────────
  line();
  console.log('PHASE 2 — rédaction sur articles pertinents (sans web search)…');
  const systemPrompt =
    'Tu es commercial Silmo (Comexposium). Tu rédiges des briefs factuels et neutres.';
  // En prod, ces consignes viennent du prompt USER_BRIEF2 éditable ; ici, version
  // minimale en dur (le script n'a pas accès aux settings/templates).
  const editorialPrompt = `Rédige une actualité par article ci-dessous pour « ${company} », en ${locale}.\n\n${formatVerifiedArticles(
    relevant.slice(0, 3),
  )}`;
  const written = await llm.generate({
    systemPrompt,
    userPrompt: buildBrief2WriteUserPrompt(editorialPrompt, locale),
    schema: llmBrief2OutputSchema,
    webSearch: false,
  });

  line();
  console.log('BRIEF 2 FINAL :\n');
  console.log(written.brief2);
  line();
}

main().catch((err: unknown) => {
  console.error('\nÉchec du test :', err instanceof Error ? err.message : err);
  process.exit(1);
});

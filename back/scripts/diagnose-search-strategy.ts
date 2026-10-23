import 'dotenv/config';
import { NewsSearchConfigService } from '../src/commercial-action-plan/news-verification/news-search.config';
import { TavilySearchProvider } from '../src/commercial-action-plan/news-verification/tavily-search.provider';
import { exhibitorNameMatches } from '../src/commercial-action-plan/news-verification/exhibitor-name-match.util';

/**
 * Test A/B de la FORMULATION des requêtes Tavily (Phase 1 du Brief 2).
 *
 * Pour chaque exposant et chaque stratégie de requête, compte le nombre de
 * résultats dont le titre/extrait mentionne réellement l'exposant (proxy de
 * précision du recall). Aucun fetch ni appel LLM : on mesure la qualité brute
 * du moteur. But : décider, données en main, si forcer le nom exact réduit le
 * bruit sans tuer le recall des exposants bien couverts.
 *
 *   npx tsx scripts/diagnose-search-strategy.ts "NIDEK" "MARCOLIN SPA"
 */

const MAX_AGE_DAYS = 365;

const STRATEGIES: Array<{ label: string; build: (name: string) => string }> = [
  { label: 'plain   ', build: (name) => name },
  { label: 'quoted  ', build: (name) => `"${name}"` },
  { label: 'quoted+news', build: (name) => `"${name}" news` },
];

const COMPANIES =
  process.argv.slice(2).filter((a) => a.trim().length > 0).length > 0
    ? process.argv.slice(2).filter((a) => a.trim().length > 0)
    : ['NIDEK', 'NOVACEL', 'MARCOLIN SPA', 'SAFILO FRANCE'];

async function main(): Promise<void> {
  const config = new NewsSearchConfigService();
  if (!config.hasApiKey()) {
    console.error('TAVILY_API_KEY absente de back/.env.');
    process.exit(1);
  }
  const search = new TavilySearchProvider(config);

  for (const company of COMPANIES) {
    console.log(`\n${'='.repeat(60)}\n${company}`);
    for (const strategy of STRATEGIES) {
      const results = await search.search(strategy.build(company), {
        maxAgeDays: MAX_AGE_DAYS,
      });
      const hits = results.filter((r) =>
        exhibitorNameMatches(company, `${r.title ?? ''} ${r.snippet ?? ''}`),
      );
      const rate = results.length
        ? Math.round((hits.length / results.length) * 100)
        : 0;
      console.log(
        `  ${strategy.label}  total=${String(results.length).padStart(2)}  ` +
          `mentionnent l'exposant=${String(hits.length).padStart(2)} (${rate}%)`,
      );
    }
  }
}

main().catch((err: unknown) => {
  console.error('\nÉchec :', err instanceof Error ? err.message : err);
  process.exit(1);
});

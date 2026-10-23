import 'dotenv/config';
import { NewsSearchConfigService } from '../src/commercial-action-plan/news-verification/news-search.config';
import { TavilySearchProvider } from '../src/commercial-action-plan/news-verification/tavily-search.provider';
import { exhibitorNameMatches } from '../src/commercial-action-plan/news-verification/exhibitor-name-match.util';

/**
 * Dump des résultats BRUTS de Tavily par exposant (titre + date + flag « mentionne
 * l'exposant »), pour juger à la main si le moteur ramène de vrais articles sur
 * l'exposant ou seulement du bruit sectoriel.
 *
 *   npx tsx scripts/diagnose-search-dump.ts "NIDEK" "CHINA OPTOMETRIC & OPTICAL ASSOCIATION"
 */

const MAX_AGE_DAYS = 365;

const COMPANIES =
  process.argv.slice(2).filter((a) => a.trim().length > 0).length > 0
    ? process.argv.slice(2).filter((a) => a.trim().length > 0)
    : [
        'CHINA OPTOMETRIC & OPTICAL ASSOCIATION',
        'YYC EXHIBITION SERVICE LIMITED',
        'NOVACEL',
        'CLUB OPTICLIBRE',
        'SEAPORT SAS',
        'NIDEK',
        'HOYA VISION CARE',
      ];

async function main(): Promise<void> {
  const config = new NewsSearchConfigService();
  if (!config.hasApiKey()) {
    console.error('TAVILY_API_KEY absente de back/.env.');
    process.exit(1);
  }
  const search = new TavilySearchProvider(config);

  for (const company of COMPANIES) {
    const specs = [
      company,
      `${company} new product launch acquisition partnership opening`,
    ];
    const lists = await Promise.all(
      specs.map((q) => search.search(q, { maxAgeDays: MAX_AGE_DAYS })),
    );
    const seen = new Set<string>();
    const results = lists.flat().filter((r) => {
      if (seen.has(r.url)) {
        return false;
      }
      seen.add(r.url);
      return true;
    });

    const hits = results.filter((r) =>
      exhibitorNameMatches(company, `${r.title ?? ''} ${r.snippet ?? ''}`),
    );
    console.log(`\n${'='.repeat(72)}`);
    console.log(
      `${company} — ${results.length} résultats, ${hits.length} mentionnent l'exposant`,
    );
    for (const r of results) {
      const flag = exhibitorNameMatches(
        company,
        `${r.title ?? ''} ${r.snippet ?? ''}`,
      )
        ? '✓'
        : ' ';
      const date = (r.publishedDate ?? '????-??-??').slice(0, 10);
      console.log(
        `  [${flag}] ${date}  ${(r.title ?? '(sans titre)').slice(0, 95)}`,
      );
    }
  }
}

main().catch((err: unknown) => {
  console.error('\nÉchec :', err instanceof Error ? err.message : err);
  process.exit(1);
});

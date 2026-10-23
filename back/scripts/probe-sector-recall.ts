import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { NewsSearchConfigService } from '../src/commercial-action-plan/news-verification/news-search.config';
import { TavilySearchProvider } from '../src/commercial-action-plan/news-verification/tavily-search.provider';
import { exhibitorNameMatches } from '../src/commercial-action-plan/news-verification/exhibitor-name-match.util';
import { getBrief2NewsDefaults } from '../src/commercial-action-plan/brief2-news-defaults';

/**
 * Test CIBLÉ de l'apport des sources sectorielles découvertes : pour chaque exposant,
 * UNE seule requête Tavily restreinte aux domaines spécialisés (`include_domains`).
 * Isole proprement ce que la presse pro classic-cars apporte, sans le bruit du
 * pipeline complet (pas de fusion avec les passes news/general, pas de LLM).
 *
 * Répond à : « ces sites spécialisés contiennent-ils réellement des articles sur nos
 * exposants (surtout les niches) ? »
 *
 *   npx tsx scripts/probe-sector-recall.ts
 */

const DOMAINS: string[] = JSON.parse(
  readFileSync('scripts/retromobile-sector-domains.json', 'utf8'),
) as string[];

const COMPANIES = [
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

async function main(): Promise<void> {
  const config = new NewsSearchConfigService();
  if (!config.hasApiKey()) {
    console.error('TAVILY_API_KEY absente.');
    process.exit(1);
  }
  const search = new TavilySearchProvider(config);
  const stopwords = new Set(getBrief2NewsDefaults().universalNameStopwords);

  console.log(`Sources testées (${DOMAINS.length}) : ${DOMAINS.join(', ')}\n`);
  console.log(
    `${'Compte'.padEnd(30)} ${'résultats'.padStart(9)} ${'mentionnent'.padStart(11)}`,
  );
  console.log('-'.repeat(72));

  for (const company of COMPANIES) {
    let results: Awaited<ReturnType<TavilySearchProvider['search']>> = [];
    try {
      results = await search.search(company, {
        topic: 'general',
        includeDomains: DOMAINS,
      });
    } catch (err) {
      console.log(
        `${company.padEnd(30)} ${'ERR'.padStart(9)} (${err instanceof Error ? err.message.slice(0, 30) : ''})`,
      );
      continue;
    }
    const hits = results.filter((r) =>
      exhibitorNameMatches(
        company,
        `${r.title ?? ''} ${r.snippet ?? ''}`,
        undefined,
        stopwords,
      ),
    );
    console.log(
      `${company.padEnd(30)} ${String(results.length).padStart(9)} ${String(hits.length).padStart(11)}`,
    );
    for (const h of hits.slice(0, 3)) {
      const dom = (() => {
        try {
          return new URL(h.url).hostname.replace(/^www\./, '');
        } catch {
          return '';
        }
      })();
      console.log(`    • [${dom}] ${(h.title ?? '(sans titre)').slice(0, 80)}`);
    }
  }
}

main().catch((err: unknown) => {
  console.error('\nÉchec :', err instanceof Error ? err.message : err);
  process.exit(1);
});

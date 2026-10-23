import 'dotenv/config';
import { NewsSearchConfigService } from '../src/commercial-action-plan/news-verification/news-search.config';
import { TavilySearchProvider } from '../src/commercial-action-plan/news-verification/tavily-search.provider';
import { LinkupSearchConfigService } from '../src/commercial-action-plan/news-verification/linkup-search.config';
import { LinkupSearchProvider } from '../src/commercial-action-plan/news-verification/linkup-search.provider';
import { buildBrief2SearchSpecs } from '../src/commercial-action-plan/brief2-search-specs';
import { opticalPilotSearchConfig } from './diagnostic-fixtures';
import { exhibitorNameMatches } from '../src/commercial-action-plan/news-verification/exhibitor-name-match.util';
import type {
  NewsSearchProvider,
  NewsSearchResult,
} from '../src/commercial-action-plan/news-verification/news-search-provider';
import type { Brief2SearchSpec } from '../src/commercial-action-plan/brief2-search-specs';

/**
 * Comparatif Tavily vs Linkup sur la stratégie de recherche réelle du Brief 2
 * (`buildBrief2SearchSpecs`). Pour chaque exposant, rejoue les mêmes passes sur les
 * deux moteurs et mesure — sans fetch ni LLM — la qualité brute de la Phase 1 :
 *   - recall (nb de résultats fusionnés par URL),
 *   - précision proxy (% de résultats dont titre/extrait mentionne l'exposant),
 *   - couverture date (nb de résultats avec une date renvoyée par le moteur),
 *   - latence (temps mur des passes parallélisées),
 *   - recouvrement d'URLs entre les deux moteurs.
 *
 * Linkup n'a pas d'index `news` dédié : ses passes `news`/`general` de même requête sont
 * dédupliquées avant appel (le `topic` n'a pas de sens pour lui).
 *
 *   npx tsx scripts/compare-tavily-linkup.ts "NIDEK" "MARCOLIN SPA"
 *   npx tsx scripts/compare-tavily-linkup.ts --urls "SAFILO FRANCE"
 */

const MAX_AGE_DAYS = 365;

const SHOW_URLS = process.argv.includes('--urls');

const COMPANIES = (() => {
  const args = process.argv.slice(2).filter((a) => a !== '--urls');
  const names = args.filter((a) => a.trim().length > 0);
  return names.length > 0
    ? names
    : ['NIDEK', 'NOVACEL', 'MARCOLIN SPA', 'SAFILO FRANCE', 'HOYA VISION CARE'];
})();

/** Normalise une URL pour comparer le recouvrement (host sans www + path sans slash final). */
function urlKey(raw: string): string {
  try {
    const u = new URL(raw);
    const host = u.hostname.replace(/^www\./i, '').toLowerCase();
    const path = u.pathname.replace(/\/+$/, '');
    return `${host}${path}`;
  } catch {
    return raw.trim().toLowerCase();
  }
}

/** Déduplique des résultats par URL normalisée (comme le pipeline, en plus robuste). */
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

type EngineRun = {
  results: NewsSearchResult[];
  ms: number;
};

async function runEngine(
  provider: NewsSearchProvider,
  specs: Brief2SearchSpec[],
): Promise<EngineRun> {
  const t0 = Date.now();
  const lists = await Promise.all(
    specs.map((spec) =>
      provider.search(spec.query, {
        maxAgeDays: MAX_AGE_DAYS,
        includeDomains: spec.includeDomains,
        topic: spec.topic,
      }),
    ),
  );
  const ms = Date.now() - t0;
  return { results: dedupe(lists.flat()), ms };
}

type Metrics = {
  total: number;
  named: number;
  namedPct: number;
  dated: number;
};

function measure(company: string, results: NewsSearchResult[]): Metrics {
  const named = results.filter((r) =>
    exhibitorNameMatches(company, `${r.title ?? ''} ${r.snippet ?? ''}`),
  ).length;
  const dated = results.filter((r) => r.publishedDate !== null).length;
  return {
    total: results.length,
    named,
    namedPct: results.length ? Math.round((named / results.length) * 100) : 0,
    dated,
  };
}

function line(label: string, m: Metrics, ms: number): string {
  return (
    `  ${label}  ` +
    `fusionnés=${String(m.total).padStart(2)} | ` +
    `mention exposant=${String(m.named).padStart(2)} (${String(m.namedPct).padStart(3)}%) | ` +
    `avec date=${String(m.dated).padStart(2)} | ` +
    `${String(ms).padStart(5)} ms`
  );
}

async function main(): Promise<void> {
  const tavilyConfig = new NewsSearchConfigService();
  const linkupConfig = new LinkupSearchConfigService();

  if (!tavilyConfig.hasApiKey()) {
    console.error('TAVILY_API_KEY absente de back/.env.');
    process.exit(1);
  }
  if (!linkupConfig.hasApiKey()) {
    console.error(
      'LINKUP_API_KEY absente de back/.env.\n' +
        'Créez une clé gratuite (≈ 20 $/mois offerts) sur https://app.linkup.so puis ajoutez :\n' +
        '  LINKUP_API_KEY=...\n',
    );
    process.exit(1);
  }

  const tavily = new TavilySearchProvider(tavilyConfig);
  const linkup = new LinkupSearchProvider(linkupConfig);

  console.log(
    `Comparatif Tavily vs Linkup — fenêtre ${MAX_AGE_DAYS} j — profondeur Linkup « ${linkupConfig.depth} »`,
  );

  for (const company of COMPANIES) {
    const specs = buildBrief2SearchSpecs(
      company,
      undefined,
      opticalPilotSearchConfig(),
    );
    const [tav, lnk] = await Promise.all([
      runEngine(tavily, specs),
      runEngine(linkup, collapseSpecs(specs)),
    ]);

    const tavKeys = new Set(tav.results.map((r) => urlKey(r.url)));
    const lnkKeys = new Set(lnk.results.map((r) => urlKey(r.url)));
    const common = [...tavKeys].filter((k) => lnkKeys.has(k)).length;

    console.log(`\n${'='.repeat(72)}\n${company}`);
    console.log(line('Tavily', measure(company, tav.results), tav.ms));
    console.log(line('Linkup', measure(company, lnk.results), lnk.ms));
    console.log(
      `  Recouvrement : ${common} URL(s) commune(s) | ` +
        `Tavily seul ${tavKeys.size - common} | Linkup seul ${lnkKeys.size - common}`,
    );

    if (SHOW_URLS) {
      const onlyLinkup = lnk.results.filter((r) => !tavKeys.has(urlKey(r.url)));
      const onlyTavily = tav.results.filter((r) => !lnkKeys.has(urlKey(r.url)));
      const dump = (title: string, rows: NewsSearchResult[]) => {
        console.log(`  ${title} (${rows.length}) :`);
        for (const r of rows.slice(0, 8)) console.log(`    - ${r.url}`);
      };
      dump('Trouvés par Linkup seul', onlyLinkup);
      dump('Trouvés par Tavily seul', onlyTavily);
    }
  }
}

main().catch((err: unknown) => {
  console.error('\nÉchec :', err instanceof Error ? err.message : err);
  process.exit(1);
});

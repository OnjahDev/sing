import 'dotenv/config';
import { NewsSearchConfigService } from '../src/commercial-action-plan/news-verification/news-search.config';
import { TavilySearchProvider } from '../src/commercial-action-plan/news-verification/tavily-search.provider';
import { canonicalizeUrl } from '../src/commercial-action-plan/news-verification/url-canonical.util';
import { extractPublishedDate } from '../src/commercial-action-plan/news-verification/article-published-date.util';
import { isWithinRecency } from '../src/commercial-action-plan/news-verification/article-recency.util';
import {
  extractTitle,
  extractExcerpt,
} from '../src/commercial-action-plan/news-verification/article-content.util';
import { exhibitorNameMatches } from '../src/commercial-action-plan/news-verification/exhibitor-name-match.util';
import { buildBrief2SearchSpecs } from '../src/commercial-action-plan/brief2-search-specs';
import { opticalPilotSearchConfig } from './diagnostic-fixtures';

/**
 * Diagnostic de la couche `verify` du Brief 2 : pour chaque candidat de recherche,
 * isole l'ÉTAPE exacte de rejet (fetch non-2xx, date absente, hors fenêtre, nom non
 * matché) au lieu de masquer la cause. But : comprendre pourquoi des acteurs majeurs
 * (NIDEK, NOVACEL) tombent à 0 article vérifié.
 *
 *   npx tsx scripts/diagnose-verify.ts "NIDEK" "NOVACEL"
 */

const USER_AGENT =
  'Mozilla/5.0 (compatible; SingulierVAS-NewsBot/1.0; +https://www.silmoparis.com)';
const TIMEOUT_MS = 10_000;
const MAX_AGE_DAYS = 365;

type Stage =
  | 'FETCH_NON_2XX'
  | 'FETCH_NETWORK'
  | 'NOT_HTML'
  | 'NO_DATE'
  | 'TOO_OLD_OR_FUTURE'
  | 'NAME_MISMATCH'
  | 'OK';

type Diag = {
  url: string;
  stage: Stage;
  detail: string;
};

/** `"Company"` ou `"Company=domain.com"` (3ᵉ requête ciblée sur le newsroom). */
type Target = { name: string; domain?: string };

const rawArgs = process.argv.slice(2).filter((a) => a.trim().length > 0);
const TARGETS: Target[] = (
  rawArgs.length > 0 ? rawArgs : ['NIDEK', 'NOVACEL']
).map((arg) => {
  const [name, domain] = arg.split('=');
  return { name: name.trim(), domain: domain?.trim() || undefined };
});

/** Fetch brut qui CONSERVE le status (le fetcher de prod le masque en `null`). */
async function rawFetch(
  url: string,
): Promise<
  { ok: true; html: string } | { ok: false; stage: Stage; detail: string }
> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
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

async function diagnoseOne(
  company: string,
  candidate: {
    url: string;
    title: string | null;
    snippet: string | null;
    publishedDate: string | null;
  },
  now: Date,
): Promise<Diag> {
  const fetched = await rawFetch(candidate.url);
  if (!fetched.ok) {
    return { url: candidate.url, stage: fetched.stage, detail: fetched.detail };
  }

  const pageDate = extractPublishedDate(fetched.html, candidate.url);
  const iso = pageDate?.iso ?? toIso(candidate.publishedDate);
  if (!iso) {
    return {
      url: candidate.url,
      stage: 'NO_DATE',
      detail: 'page + moteur sans date',
    };
  }
  if (!isWithinRecency(iso, now, MAX_AGE_DAYS)) {
    return {
      url: candidate.url,
      stage: 'TOO_OLD_OR_FUTURE',
      detail: iso.slice(0, 10),
    };
  }

  const title = extractTitle(fetched.html) ?? candidate.title ?? '';
  const snippet = candidate.snippet?.trim() ?? '';
  const haystack = `${title} ${snippet} ${extractExcerpt(fetched.html, 1500)}`;
  if (!exhibitorNameMatches(company, haystack)) {
    return {
      url: candidate.url,
      stage: 'NAME_MISMATCH',
      detail: `nom « ${company} » absent`,
    };
  }

  const dateSource = pageDate?.source ?? 'search-provider';
  return {
    url: candidate.url,
    stage: 'OK',
    detail: `${iso.slice(0, 10)} [${dateSource}]`,
  };
}

async function main(): Promise<void> {
  const config = new NewsSearchConfigService();
  if (!config.hasApiKey()) {
    console.error('TAVILY_API_KEY absente de back/.env.');
    process.exit(1);
  }
  const search = new TavilySearchProvider(config);
  const now = new Date();

  for (const target of TARGETS) {
    const company = target.name;
    // Même stratégie que la prod (news + general + allowlist presse pro + site officiel).
    const specs = buildBrief2SearchSpecs(
      company,
      target.domain,
      opticalPilotSearchConfig(),
    );
    const lists = await Promise.all(
      specs.map((s) =>
        search.search(s.query, {
          maxAgeDays: MAX_AGE_DAYS,
          includeDomains: s.includeDomains,
          topic: s.topic,
        }),
      ),
    );
    const seen = new Set<string>();
    const candidates = lists
      .flat()
      .map((r) => ({ ...r, url: canonicalizeUrl(r.url) ?? r.url }))
      .filter((r) => {
        if (seen.has(r.url)) {
          return false;
        }
        seen.add(r.url);
        return true;
      });

    const diags = await Promise.all(
      candidates.map((c) => diagnoseOne(company, c, now)),
    );

    const counts = diags.reduce<Record<string, number>>((acc, d) => {
      acc[d.stage] = (acc[d.stage] ?? 0) + 1;
      return acc;
    }, {});

    console.log(`\n${'='.repeat(72)}`);
    console.log(`${company} — ${candidates.length} candidat(s)`);
    console.log('Ventilation des rejets par étape :');
    for (const [stage, n] of Object.entries(counts).sort(
      (a, b) => b[1] - a[1],
    )) {
      console.log(`  ${stage.padEnd(18)} ${n}`);
    }
    console.log('\nDétail :');
    for (const d of diags) {
      console.log(`  [${d.stage.padEnd(18)}] ${d.detail.padEnd(24)} ${d.url}`);
    }
  }
}

main().catch((err: unknown) => {
  console.error(
    '\nÉchec diagnostic :',
    err instanceof Error ? err.message : err,
  );
  process.exit(1);
});

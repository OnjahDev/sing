import { Inject, Injectable, Logger } from '@nestjs/common';
import type { LlmModelTier } from '../app-settings/app-setting.service';
import { PrismaService } from '../prisma/prisma.service';
import { LlmService } from '../llm/llm.service';
import {
  NEWS_SEARCH_PROVIDER,
  type NewsSearchProvider,
} from './news-verification/news-search-provider';
import { NewsSearchConfigService } from './news-verification/news-search.config';
import { toRegistrableDomain } from './sector-source-domain.util';
import { sectorSourceCurationOutputSchema } from './sector-source-curation.schema';

/** Salon context used to seed the discovery queries and the curation prompt. */
export type SectorSourceSeed = {
  sector: string | null;
  salonName: string;
  displayName: string;
  salonWebsiteUrl: string | null;
  locale: string;
};

/** A domain candidate tallied from the broad search, with a few sample hits. */
type DomainCandidate = {
  domain: string;
  count: number;
  samples: { title: string | null; snippet: string | null }[];
};

/** Model tier for the curation call — same rationale as the Brief 2 writer. */
const CURATION_MODEL_TIER: LlmModelTier = 'MEDIUM';

const SAMPLES_PER_DOMAIN = 3;
const SAMPLE_SNIPPET_MAX_CHARS = 240;

/**
 * Obvious non-source domains, dropped before the LLM to save tokens. The LLM
 * remains the real filter — keep this list short.
 */
const DOMAIN_DENYLIST = new Set([
  'wikipedia.org',
  'wikimedia.org',
  'wiktionary.org',
  'reddit.com',
  'quora.com',
  'facebook.com',
  'instagram.com',
  'linkedin.com',
  'tiktok.com',
  'twitter.com',
  'x.com',
  'youtube.com',
  'pinterest.com',
  'amazon.com',
  'amazon.fr',
  'google.com',
  'bing.com',
  'yahoo.com',
]);

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/**
 * Builds the curation prompt: an adaptation of the "Deep Search" editorial intent
 * into a JSON-output instruction. The LLM keeps only genuine *source* sites and
 * rejects the noise; "few but very solid".
 */
function buildCurationPrompt(
  candidates: ReadonlyArray<DomainCandidate>,
  seed: SectorSourceSeed,
): { systemPrompt: string; userPrompt: string } {
  const systemPrompt =
    "Tu es analyste senior chargé d'identifier les sites de référence d'un secteur " +
    "professionnel. À partir de domaines candidats issus d'une recherche web, tu ne " +
    'retiens QUE les vrais sites SOURCE que les professionnels du secteur consultent : ' +
    'médias professionnels sectoriels, sites officiels de salons, associations et ' +
    'fédérations professionnelles, sites corporate de grands acteurs, instituts / ' +
    'études de marché reconnus, annuaires sectoriels crédibles. Tu EXCLUS sans ' +
    'exception : Wikipédia et wikis, fermes à contenu SEO, agrégateurs génériques, ' +
    'blogs personnels non reconnus, forums, Reddit, Quora, réseaux sociaux, pages ' +
    "d'article ou d'actualité isolées, pages de résultats de recherche, sites non " +
    'spécialisés, non crédibles, inactifs ou abandonnés. Mieux vaut peu de sites très ' +
    'solides que beaucoup de liens médiocres. Tu réponds UNIQUEMENT en JSON valide.';

  const sector = (seed.sector ?? '').trim();
  const contextLines = [
    sector.length > 0
      ? `Secteur : ${sector}`
      : `Salon : ${(seed.salonName || seed.displayName || '(inconnu)').trim()}`,
    `Marché prioritaire : ${seed.locale}`,
  ].filter(Boolean);

  const blocks = candidates
    .map((candidate, index) => {
      const samples = candidate.samples
        .map((s) => {
          const title = s.title ?? '(sans titre)';
          const snippet = s.snippet ? ` — ${s.snippet}` : '';
          return `    • ${title}${snippet}`;
        })
        .join('\n');
      return `Candidat id=${index + 1}
  Domaine : ${candidate.domain}
  Occurrences : ${candidate.count}
  Exemples :
${samples || '    • (aucun)'}`;
    })
    .join('\n\n');

  const userPrompt = `Contexte salon
${contextLines.join('\n')}

Pour CHAQUE domaine candidat ci-dessous, décide :
- keep : true UNIQUEMENT si c'est un vrai site source crédible du secteur (cf. consignes),
  et qu'il est plausible que des exposants / acteurs du secteur le consultent réellement.
  false pour tout site douteux, générique, isolé, ou hors des catégories autorisées.
- type : une valeur parmi [presse_pro | salon | federation | corporate | institut | annuaire | autre].
- zone : "FR" si surtout pertinent pour la France, sinon "INTL".
- domain : reprends le domaine racine exact (ex. "exemple-media.fr"), sans "www." ni chemin.
- reason : justification très courte de la crédibilité (ou du rejet).

CANDIDATS
${blocks}

Réponds UNIQUEMENT avec un objet JSON valide (sans markdown) :
{
  "sources": [
    { "domain": "exemple-media.fr", "keep": true, "type": "presse_pro", "zone": "FR", "reason": "média professionnel de référence du secteur" }
  ]
}
Donne exactement une entrée par candidat, en reprenant son domaine.`;

  return { systemPrompt, userPrompt };
}

/**
 * Lazy, once-per-salon discovery of reliable sector source domains for Brief 2.
 *
 * On the first Brief 2 of a salon whose `newsSearchDomains` is empty, this runs a
 * broad Tavily search seeded from the salon's sector, tallies the candidate root
 * domains, has Mistral curate them ("Deep Search" intent), and persists the
 * surviving domains into `ExpoSession.newsSearchDomains`. The attempt is durably
 * recorded in `sectorSourcesDiscoveredAt` so it never re-runs automatically — even
 * after a restart, and even when nothing was found.
 */
@Injectable()
export class SectorSourceDiscoveryService {
  private readonly logger = new Logger(SectorSourceDiscoveryService.name);

  /** Collapses concurrent exhibitor Brief 2 calls onto a single discovery run. */
  private readonly inFlight = new Map<string, Promise<string[]>>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly llm: LlmService,
    @Inject(NEWS_SEARCH_PROVIDER)
    private readonly search: NewsSearchProvider,
    private readonly config: NewsSearchConfigService,
  ) {}

  /**
   * Returns the domains to use for THIS Brief 2 run. If `newsSearchDomains` is
   * already set, returns it; if discovery was already attempted, returns `[]`;
   * otherwise runs discovery once (guarded), persists, and returns the result.
   * Never throws — a discovery failure resolves to `[]` so Brief 2 proceeds.
   */
  async ensureForSession(
    sessionId: string,
    seed: SectorSourceSeed,
  ): Promise<string[]> {
    if (!this.config.sectorDiscoveryEnabled) {
      return [];
    }
    const current = await this.prisma.expoSession.findUnique({
      where: { id: sessionId },
      select: { newsSearchDomains: true, sectorSourcesDiscoveredAt: true },
    });
    if (current?.newsSearchDomains.length) {
      return current.newsSearchDomains;
    }
    if (current?.sectorSourcesDiscoveredAt) {
      return [];
    }

    const existing = this.inFlight.get(sessionId);
    if (existing) {
      return existing;
    }
    const promise = this.guardedRun(sessionId, seed, false).finally(() => {
      this.inFlight.delete(sessionId);
    });
    this.inFlight.set(sessionId, promise);
    return promise;
  }

  /**
   * Forces a fresh discovery (admin "relancer" button), bypassing the enabled
   * flag and the durable guard. Lets errors propagate so the caller can surface
   * a failure. Overwrites `newsSearchDomains` only with a non-empty result.
   */
  async rediscover(
    sessionId: string,
    seed: SectorSourceSeed,
  ): Promise<string[]> {
    return this.runDiscovery(sessionId, seed, true);
  }

  /** Runs discovery and swallows errors (lazy path must never fail Brief 2). */
  private async guardedRun(
    sessionId: string,
    seed: SectorSourceSeed,
    force: boolean,
  ): Promise<string[]> {
    try {
      return await this.runDiscovery(sessionId, seed, force);
    } catch (err) {
      this.logger.warn(
        `Découverte sources (sessionId=${sessionId}) échouée : ${errorMessage(err)} — ` +
          'pas estampillée, réessai au prochain Brief 2.',
      );
      return [];
    }
  }

  private async runDiscovery(
    sessionId: string,
    seed: SectorSourceSeed,
    force: boolean,
  ): Promise<string[]> {
    if (!force) {
      const current = await this.prisma.expoSession.findUnique({
        where: { id: sessionId },
        select: { newsSearchDomains: true, sectorSourcesDiscoveredAt: true },
      });
      if (current?.newsSearchDomains.length) {
        return current.newsSearchDomains;
      }
      if (current?.sectorSourcesDiscoveredAt) {
        return [];
      }
    }

    const queries = this.buildSeedQueries(seed);
    if (queries.length === 0) {
      this.logger.warn(
        `Découverte sources (sessionId=${sessionId}) : aucune requête seed ` +
          '(secteur et salon vides) — estampillée sans recherche.',
      );
      await this.stampAttempt(sessionId);
      return [];
    }

    const candidates = await this.collectCandidates(queries);
    const finalDomains =
      candidates.length > 0 ? await this.curate(candidates, seed) : [];

    return this.persist(sessionId, finalDomains, force);
  }

  /** Builds FR + international seed queries from the sector (or salon fallback). */
  private buildSeedQueries(seed: SectorSourceSeed): string[] {
    const queries: string[] = [];
    const sector = (seed.sector ?? '').trim();

    if (sector.length > 0) {
      queries.push(
        `${sector} presse spécialisée professionnelle`,
        `${sector} trade press industry magazine`,
        `${sector} fédération syndicat association professionnelle`,
        `${sector} industry association federation`,
        `${sector} salon professionnel officiel`,
        `${sector} trade show official site`,
        `${sector} étude de marché institut`,
        `${sector} market research institute`,
      );
    } else {
      const name = (seed.salonName || seed.displayName || '').trim();
      if (name.length > 0) {
        queries.push(
          `${name} secteur exposants`,
          `${name} presse professionnelle`,
          `${name} salon officiel`,
        );
      }
    }

    return [...new Set(queries.map((q) => q.trim()).filter(Boolean))].slice(
      0,
      this.config.sectorDiscoveryMaxQueries,
    );
  }

  /** Broad Tavily fan-out → tally of registrable domains with sample hits. */
  private async collectCandidates(
    queries: ReadonlyArray<string>,
  ): Promise<DomainCandidate[]> {
    const settled = await Promise.allSettled(
      queries.map((query) =>
        this.search.search(query, {
          topic: 'general',
          maxResults: this.config.sectorDiscoveryTavilyMaxResults,
        }),
      ),
    );

    const fulfilled = settled.filter(
      (
        r,
      ): r is PromiseFulfilledResult<
        Awaited<ReturnType<NewsSearchProvider['search']>>
      > => r.status === 'fulfilled',
    );
    // All queries failed → treat as a hard failure (e.g. missing API key / outage)
    // so the run is NOT stamped and can be retried, rather than recorded as "empty".
    if (fulfilled.length === 0) {
      throw new Error('Toutes les requêtes de découverte Tavily ont échoué.');
    }

    const tally = new Map<string, DomainCandidate>();
    for (const result of fulfilled) {
      for (const row of result.value) {
        const domain = toRegistrableDomain(row.url);
        if (!domain || DOMAIN_DENYLIST.has(domain)) {
          continue;
        }
        const entry = tally.get(domain) ?? { domain, count: 0, samples: [] };
        entry.count += 1;
        if (entry.samples.length < SAMPLES_PER_DOMAIN) {
          entry.samples.push({
            title: row.title,
            snippet: row.snippet
              ? row.snippet.slice(0, SAMPLE_SNIPPET_MAX_CHARS)
              : null,
          });
        }
        tally.set(domain, entry);
      }
    }

    return [...tally.values()]
      .sort((a, b) => b.count - a.count)
      .slice(0, this.config.sectorDiscoveryCandidates);
  }

  /** Single batch LLM curation; returns normalized, deduped, capped root domains. */
  private async curate(
    candidates: ReadonlyArray<DomainCandidate>,
    seed: SectorSourceSeed,
  ): Promise<string[]> {
    const { systemPrompt, userPrompt } = buildCurationPrompt(candidates, seed);
    const output = await this.llm.generate({
      systemPrompt,
      userPrompt,
      schema: sectorSourceCurationOutputSchema,
      webSearch: false,
      modelTier: CURATION_MODEL_TIER,
    });

    const kept: string[] = [];
    const seen = new Set<string>();
    for (const verdict of output.sources) {
      if (!verdict.keep) {
        continue;
      }
      const domain = toRegistrableDomain(verdict.domain);
      if (!domain || DOMAIN_DENYLIST.has(domain) || seen.has(domain)) {
        continue;
      }
      seen.add(domain);
      kept.push(domain);
      if (kept.length >= this.config.sectorDiscoveryMaxDomains) {
        break;
      }
    }
    return kept;
  }

  /** Persists the result; never clobbers an admin edit landed mid-discovery. */
  private async persist(
    sessionId: string,
    finalDomains: string[],
    force: boolean,
  ): Promise<string[]> {
    if (!force) {
      const current = await this.prisma.expoSession.findUnique({
        where: { id: sessionId },
        select: { newsSearchDomains: true, sectorSourcesDiscoveredAt: true },
      });
      if (current?.newsSearchDomains.length) {
        return current.newsSearchDomains;
      }
      if (current?.sectorSourcesDiscoveredAt) {
        return [];
      }
    }

    if (finalDomains.length > 0) {
      await this.prisma.expoSession.update({
        where: { id: sessionId },
        data: {
          newsSearchDomains: finalDomains,
          sectorSourcesDiscoveredAt: new Date(),
        },
      });
      this.logger.log(
        `Découverte sources (sessionId=${sessionId}) : ${finalDomains.length} domaine(s) retenu(s).`,
      );
      return finalDomains;
    }

    // Empty but legitimate (search ran, curation kept nothing): stamp only, never
    // wipe an existing list on a forced re-run that came back empty.
    await this.stampAttempt(sessionId);
    this.logger.log(
      `Découverte sources (sessionId=${sessionId}) : aucun domaine retenu (estampillée).`,
    );
    return [];
  }

  private async stampAttempt(sessionId: string): Promise<void> {
    await this.prisma.expoSession.update({
      where: { id: sessionId },
      data: { sectorSourcesDiscoveredAt: new Date() },
    });
  }
}

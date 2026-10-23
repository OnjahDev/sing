import { SectorSourceDiscoveryService } from './sector-source-discovery.service';
import type { PrismaService } from '../prisma/prisma.service';
import type { LlmService } from '../llm/llm.service';
import type { NewsSearchProvider } from './news-verification/news-search-provider';
import type { NewsSearchConfigService } from './news-verification/news-search.config';

type ExpoSessionRow = {
  newsSearchDomains: string[];
  sectorSourcesDiscoveredAt: Date | null;
};

function makeService(opts?: {
  enabled?: boolean;
  row?: ExpoSessionRow;
  searchUrls?: string[];
  searchRejects?: boolean;
  keptDomains?: string[];
}) {
  const row: ExpoSessionRow = opts?.row ?? {
    newsSearchDomains: [],
    sectorSourcesDiscoveredAt: null,
  };

  const findUnique = jest.fn().mockResolvedValue(row);
  const findUniqueOrThrow = jest.fn().mockResolvedValue(row);
  const update = jest.fn().mockResolvedValue({});
  const prisma = {
    expoSession: { findUnique, findUniqueOrThrow, update },
  } as unknown as PrismaService;

  const search = jest.fn();
  if (opts?.searchRejects) {
    search.mockRejectedValue(new Error('tavily down'));
  } else {
    const urls = opts?.searchUrls ?? ['https://www.acuite.fr/article/1'];
    search.mockResolvedValue(
      urls.map((url) => ({
        url,
        title: 'Titre',
        publishedDate: null,
        snippet: 'Extrait.',
      })),
    );
  }
  const provider = { search } as unknown as NewsSearchProvider;

  const kept = opts?.keptDomains ?? ['acuite.fr'];
  const generate = jest.fn().mockResolvedValue({
    sources: kept.map((domain) => ({
      domain,
      keep: true,
      type: 'presse_pro',
      zone: 'FR',
      reason: 'média de référence',
    })),
  });
  const llm = { generate } as unknown as LlmService;

  const config = {
    sectorDiscoveryEnabled: opts?.enabled ?? true,
    sectorDiscoveryMaxQueries: 8,
    sectorDiscoveryTavilyMaxResults: 20,
    sectorDiscoveryCandidates: 50,
    sectorDiscoveryMaxDomains: 25,
  } as unknown as NewsSearchConfigService;

  const service = new SectorSourceDiscoveryService(
    prisma,
    llm,
    provider,
    config,
  );
  return { service, findUnique, update, search, generate };
}

const SEED = {
  sector: 'optique lunetterie',
  salonName: 'SILMO',
  displayName: 'SILMO 2026',
  salonWebsiteUrl: null,
  locale: 'fr-FR',
};

describe('SectorSourceDiscoveryService', () => {
  // `expect.any(...)` is typed `any`; route it through `unknown` to satisfy the
  // strict no-unsafe-assignment rule (same trick as reco-job.service.spec.ts).
  const anyDate: unknown = expect.any(Date);

  it('returns [] without any work when discovery is disabled', async () => {
    const { service, search, generate, update } = makeService({
      enabled: false,
    });
    await expect(service.ensureForSession('s1', SEED)).resolves.toEqual([]);
    expect(search).not.toHaveBeenCalled();
    expect(generate).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it('returns the existing allowlist without running discovery', async () => {
    const { service, search } = makeService({
      row: { newsSearchDomains: ['x.fr'], sectorSourcesDiscoveredAt: null },
    });
    await expect(service.ensureForSession('s1', SEED)).resolves.toEqual([
      'x.fr',
    ]);
    expect(search).not.toHaveBeenCalled();
  });

  it('skips discovery when it was already attempted (durable guard)', async () => {
    const { service, search } = makeService({
      row: {
        newsSearchDomains: [],
        sectorSourcesDiscoveredAt: new Date('2026-01-01'),
      },
    });
    await expect(service.ensureForSession('s1', SEED)).resolves.toEqual([]);
    expect(search).not.toHaveBeenCalled();
  });

  it('runs discovery, persists curated domains and stamps the attempt', async () => {
    const { service, update, generate } = makeService({
      keptDomains: ['acuite.fr'],
    });
    await expect(service.ensureForSession('s1', SEED)).resolves.toEqual([
      'acuite.fr',
    ]);
    expect(generate).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith({
      where: { id: 's1' },
      data: {
        newsSearchDomains: ['acuite.fr'],
        sectorSourcesDiscoveredAt: anyDate,
      },
    });
  });

  it('stamps only (no domains written) when curation keeps nothing', async () => {
    const { service, update } = makeService({ keptDomains: [] });
    await expect(service.ensureForSession('s1', SEED)).resolves.toEqual([]);
    expect(update).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith({
      where: { id: 's1' },
      data: { sectorSourcesDiscoveredAt: anyDate },
    });
  });

  it('collapses concurrent calls onto a single discovery run', async () => {
    const { service, generate, update } = makeService();
    const [a, b] = await Promise.all([
      service.ensureForSession('s1', SEED),
      service.ensureForSession('s1', SEED),
    ]);
    expect(a).toEqual(['acuite.fr']);
    expect(b).toEqual(['acuite.fr']);
    expect(generate).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledTimes(1);
  });

  it('does not stamp when every Tavily query fails (retryable)', async () => {
    const { service, update } = makeService({ searchRejects: true });
    await expect(service.ensureForSession('s1', SEED)).resolves.toEqual([]);
    expect(update).not.toHaveBeenCalled();
  });

  it('rediscover forces an overwrite even if domains already exist', async () => {
    const { service, update, search, generate } = makeService({
      row: {
        newsSearchDomains: ['old.fr'],
        sectorSourcesDiscoveredAt: new Date('2026-01-01'),
      },
      keptDomains: ['new.fr'],
    });
    await expect(service.rediscover('s1', SEED)).resolves.toEqual(['new.fr']);
    expect(search).toHaveBeenCalled();
    expect(generate).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith({
      where: { id: 's1' },
      data: {
        newsSearchDomains: ['new.fr'],
        sectorSourcesDiscoveredAt: anyDate,
      },
    });
  });
});

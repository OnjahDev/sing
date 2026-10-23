import 'dotenv/config';
import { NewsSearchConfigService } from '../src/commercial-action-plan/news-verification/news-search.config';

/**
 * Compare les réglages Tavily (topic=news vs topic=general, et include_domains presse
 * pro) pour comprendre pourquoi de vraies actus (Acuité, FréquenceOptic, presse
 * ophtalmo) ne remontent pas avec la config actuelle (topic=news). Appel direct à
 * l'API pour faire varier les paramètres sans toucher au provider.
 *
 *   npx tsx scripts/diagnose-tavily-topic.ts
 */

const config = new NewsSearchConfigService();

type Variant = {
  label: string;
  body: Record<string, unknown>;
};

async function run(query: string, variant: Variant): Promise<void> {
  const res = await fetch(`${config.tavilyBaseUrl}/search`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.tavilyApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ query, max_results: 10, ...variant.body }),
  });
  if (!res.ok) {
    console.log(`  ${variant.label.padEnd(34)} HTTP ${res.status}`);
    return;
  }
  const json = (await res.json()) as {
    results?: Array<{ url?: string; title?: string }>;
  };
  const rows = json.results ?? [];
  const domains = rows
    .map((r) => {
      try {
        return new URL(String(r.url)).hostname.replace(/^www\./, '');
      } catch {
        return '?';
      }
    })
    .join(', ');
  console.log(`  ${variant.label.padEnd(34)} ${rows.length} résultats`);
  console.log(`      domaines: ${domains}`);
}

async function main(): Promise<void> {
  if (!config.hasApiKey()) {
    console.error('TAVILY_API_KEY absente.');
    process.exit(1);
  }
  const cases: Array<{ query: string; variants: Variant[] }> = [
    {
      query: 'Novacel verres optiques',
      variants: [
        {
          label: 'topic=news (actuel)',
          body: { topic: 'news', days: 365, search_depth: 'advanced' },
        },
        {
          label: 'topic=general',
          body: { topic: 'general', search_depth: 'advanced' },
        },
        {
          label: 'general + presse optique FR',
          body: {
            topic: 'general',
            search_depth: 'advanced',
            include_domains: ['acuite.fr', 'frequenceoptic.fr'],
          },
        },
      ],
    },
    {
      query: 'NIDEK Phantom refraction system',
      variants: [
        {
          label: 'topic=news (actuel)',
          body: { topic: 'news', days: 365, search_depth: 'advanced' },
        },
        {
          label: 'topic=general',
          body: { topic: 'general', search_depth: 'advanced' },
        },
      ],
    },
  ];

  for (const c of cases) {
    console.log(`\n${'='.repeat(72)}\nRequête : « ${c.query} »`);
    for (const v of c.variants) {
      await run(c.query, v);
    }
  }
}

main().catch((err: unknown) => {
  console.error('Échec :', err instanceof Error ? err.message : err);
  process.exit(1);
});

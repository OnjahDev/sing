import type { Prisma } from '@prisma/client';
import type { CommercialActionPlanStructuredContent } from './commercial-action-plan-content.types';

/** Parse le JSON Prisma vers le contenu structuré (supporte legacy `{ markdown }`). */
export function parseStoredPlanContent(
  raw: Prisma.JsonValue,
): CommercialActionPlanStructuredContent | null {
  if (raw == null || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }

  const obj = raw as Record<string, unknown>;

  if (
    typeof obj.schemaVersion === 'number' &&
    obj.brief3 &&
    typeof obj.brief3 === 'object'
  ) {
    const brief1 = typeof obj.brief1 === 'string' ? obj.brief1 : '';
    const brief2 = typeof obj.brief2 === 'string' ? obj.brief2 : '';
    return {
      ...(obj as unknown as CommercialActionPlanStructuredContent),
      brief1,
      brief2,
    };
  }

  if (typeof obj.markdown === 'string' && obj.markdown.trim()) {
    return legacyMarkdownToStructured(obj.markdown);
  }

  return null;
}

function legacyMarkdownToStructured(
  markdown: string,
): CommercialActionPlanStructuredContent | null {
  const salesperson = extractMeta(markdown, 'Commercial');
  const exhibitor =
    extractMeta(markdown, 'Exposant') || extractMeta(markdown, 'Exhibitor');

  const brief1 = extractSection(markdown, 'Brief 1 — Priorisation');
  const brief2 = extractSection(markdown, 'Brief 2 — Actualités exposant');
  const brief3Block = extractSection(markdown, "Brief 3 — Brief d'appel");

  if (!brief1 && !brief2 && !brief3Block) {
    return null;
  }

  const contact = extractBrief3Field(brief3Block, 'Contact');
  const callAngle =
    extractBrief3Field(brief3Block, "Angle d'appel") ||
    extractBrief3Field(brief3Block, 'Call angle');

  const pitchesBlock = extractSubsection(brief3Block, 'Produits à pitcher');
  const productPitches = parseProductPitches(pitchesBlock);

  return {
    schemaVersion: 1,
    exhibitor: { id: '', name: exhibitor },
    salesperson: { id: '', name: salesperson },
    generatedAt: new Date().toISOString(),
    locale: 'fr-FR',
    brief1,
    brief2,
    brief3: { contact, callAngle, productPitches },
  };
}

function extractMeta(markdown: string, label: string): string {
  const re = new RegExp(`\\*\\*${label}\\*\\*\\s*:\\s*(.+?)(?=\\n|$)`, 'i');
  return markdown.match(re)?.[1]?.trim() ?? '';
}

function extractSection(markdown: string, heading: string): string {
  const escaped = heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(
    `##\\s+${escaped}\\s*\\n([\\s\\S]*?)(?=\\n##\\s|$)`,
    'i',
  );
  return markdown.match(re)?.[1]?.trim() ?? '';
}

function extractSubsection(block: string, heading: string): string {
  const escaped = heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(
    `###\\s+${escaped}\\s*\\n([\\s\\S]*?)(?=\\n###\\s|$)`,
    'i',
  );
  return block.match(re)?.[1]?.trim() ?? '';
}

function extractBrief3Field(block: string, label: string): string {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(
    `\\*\\*${escaped}\\*\\*\\s*:\\s*(.+?)(?=\\n\\*\\*|\\n###|$)`,
    'is',
  );
  return block.match(re)?.[1]?.trim() ?? '';
}

function parseProductPitches(
  block: string,
): { productId: string; name: string; argument: string }[] {
  return block
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.startsWith('-'))
    .map((line) => {
      const withoutBullet = line.replace(/^\s*-\s+/, '');
      const match = withoutBullet.match(/^\*\*(.+?)\*\*\s*:\s*(.+)$/);
      if (match) {
        return {
          productId: '',
          name: match[1].trim(),
          argument: match[2].trim(),
        };
      }
      const colonIdx = withoutBullet.indexOf(':');
      if (colonIdx === -1) {
        return { productId: '', name: withoutBullet, argument: '' };
      }
      return {
        productId: '',
        name: withoutBullet.slice(0, colonIdx).replace(/\*\*/g, '').trim(),
        argument: withoutBullet.slice(colonIdx + 1).trim(),
      };
    })
    .filter((item) => item.name.length > 0);
}

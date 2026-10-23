/**
 * Parsing JSON tolérant des sorties LLM.
 *
 * Les modèles renvoient parfois leur JSON enrobé dans des fences markdown
 * (```` ```json … ``` ````), précédé/suivi de texte, voire **répété plusieurs fois**
 * (boucle de génération). `JSON.parse` brut échoue alors. Cet utilitaire :
 *   1. tente un parse direct,
 *   2. sinon extrait le **premier objet/tableau JSON équilibré** (ce qui ignore les
 *      fences, le préambule, la répétition et le bruit de fin).
 */

type ParseOutcome = { ok: true; value: unknown } | { ok: false; error: Error };

function tryParse(text: string): ParseOutcome {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err : new Error(String(err)),
    };
  }
}

function firstOpenIndex(text: string): number {
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '{' || text[i] === '[') {
      return i;
    }
  }
  return -1;
}

/**
 * Retourne le premier objet/tableau JSON équilibré de `raw` (en respectant les
 * chaînes et les échappements), ou `null` si aucun n'est trouvé.
 */
export function extractFirstJsonValue(raw: string): string | null {
  const start = firstOpenIndex(raw);
  if (start === -1) {
    return null;
  }

  const open = raw[start];
  const close = open === '{' ? '}' : ']';
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < raw.length; i++) {
    const char = raw[i];

    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (char === '\\') {
        escaped = true;
      } else if (char === '"') {
        inString = false;
      }
      continue;
    }

    if (char === '"') {
      inString = true;
    } else if (char === open) {
      depth += 1;
    } else if (char === close) {
      depth -= 1;
      if (depth === 0) {
        return raw.slice(start, i + 1);
      }
    }
  }

  return null;
}

/**
 * Parse une sortie LLM censée contenir du JSON. Lève l'erreur du parse direct si
 * rien d'exploitable n'est trouvé (pour conserver un message d'erreur parlant).
 */
export function parseLlmJson(raw: string): unknown {
  const direct = tryParse(raw.trim());
  if (direct.ok) {
    return direct.value;
  }

  const candidate = extractFirstJsonValue(raw);
  if (candidate !== null) {
    const recovered = tryParse(candidate);
    if (recovered.ok) {
      return recovered.value;
    }
  }

  throw direct.error;
}

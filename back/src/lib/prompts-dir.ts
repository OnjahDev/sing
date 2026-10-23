import path from 'node:path';

/**
 * Répertoire des templates de prompt LLM (`back/prompts` par défaut).
 * Override : `COMEXPOSIUM_PROMPTS_DIR`.
 */
export function getPromptsDir(): string {
  const fromEnv = process.env.COMEXPOSIUM_PROMPTS_DIR;
  if (fromEnv && fromEnv.length > 0) {
    return path.resolve(fromEnv);
  }
  return path.resolve(process.cwd(), 'prompts');
}

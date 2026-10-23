import { join, sep } from 'node:path';

/**
 * Résout le schéma partagé à la racine du monorepo (`graphql/schema.graphql`).
 * Fonctionne depuis `src/` (Jest/ts) et depuis `dist/src/` (Nest compilé).
 */
export function getGraphqlSchemaPath(): string {
  const isCompiled = __dirname.includes(`${sep}dist${sep}`);
  const upToRoot = isCompiled ? ['..', '..', '..'] : ['..', '..'];
  return join(__dirname, ...upToRoot, 'graphql', 'schema.graphql');
}

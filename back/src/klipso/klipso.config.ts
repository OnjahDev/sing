import type { KlipsoConfig, KlipsoUpdateStrategy } from './klipso.types';

function parseUpdateStrategy(raw: string | undefined): KlipsoUpdateStrategy {
  const value = raw?.trim().toLowerCase();
  return value === 'update' ? 'update' : 'recreate';
}

/**
 * Trace dry-run : les appels Gaia sont journalisés, aucun HTTP n'est émis.
 *
 * **Coupe-circuit d'exploitation, et rien d'autre.** Seul `KLIPSO_TRACE_DRY_RUN=true`
 * l'active, c'est-à-dire un geste délibéré d'administrateur sur un environnement.
 *
 * Une session sans jeton Gaia n'y bascule plus : c'est une erreur de configuration,
 * pas un mode de fonctionnement. L'export la refuse désormais avec un message en
 * clair. Le repli précédent transformait un salon mal configuré en succès apparent,
 * le commercial voyant un devis créé alors que rien n'était parti. « Simulation » ne
 * veut rien dire pour lui, et un état qu'il ne comprend pas ne le protège pas.
 *
 * L'absence de jeton reste évidemment sans danger : `GaiaAuthService` lève avant tout
 * appel HTTP. Ce qui change est la lisibilité, pas la sûreté.
 */
export function resolveTraceDryRun(env: NodeJS.ProcessEnv): boolean {
  return env.KLIPSO_TRACE_DRY_RUN?.trim().toLowerCase() === 'true';
}

/**
 * Persistance réelle du devis chez Klipso (`savePanier` de `Basket/Valorize`).
 *
 * **En production, le drapeau n'est pas lu : la valeur est forcée à `true`.**
 * `KLIPSO_SAVE_PANIER` est un levier de test pour le développement et pour staging,
 * où l'on veut appeler Gaia pour de vrai sans laisser de devis derrière soi. En
 * production il n'existe aucune raison légitime de simuler, et le lire y créait deux
 * pièges silencieux :
 * - le défaut étant `false`, un `.env.prod` sans la variable faisait simuler toute la
 *   production. Les commerciaux auraient poussé des devis pendant des semaines sans
 *   que rien n'arrive chez Klipso, avec un toast vert à chaque fois ;
 * - une faute de frappe (`True`, `1`, un espace) produisait le même effet.
 *
 * `NODE_ENV` est un discriminant sûr ici, posé explicitement des deux côtés et non
 * déduit : `Environment=NODE_ENV=development` dans l'unité systemd de staging,
 * `NODE_ENV: production` dans `deploy/docker-compose.yml`. Le sens de la panne est
 * d'ailleurs le bon : un `NODE_ENV` perdu en production ramène au drapeau, donc à la
 * simulation, jamais à une écriture non voulue.
 *
 * Conséquence recherchée : combiné au refus d'export sans jeton et au dry-run réservé
 * à `KLIPSO_TRACE_DRY_RUN`, `simulated` ne peut plus jamais valoir `true` en
 * production. Le mot « Simulation » disparaît de l'écran des commerciaux.
 */
export function resolveSavePanier(env: NodeJS.ProcessEnv): boolean {
  if (env.NODE_ENV === 'production') {
    return true;
  }
  return env.KLIPSO_SAVE_PANIER === 'true';
}

export function parseKlipsoConfig(
  env: NodeJS.ProcessEnv = process.env,
): KlipsoConfig {
  return {
    baseDomain: env.KLIPSO_BASE_DOMAIN?.trim() || 'svc.calypso-event.net',
    clientApp: env.KLIPSO_CLIENT_APP?.trim() || 'ApiWsBO',
    savePanier: resolveSavePanier(env),
    updateStrategy: parseUpdateStrategy(env.KLIPSO_UPDATE_STRATEGY),
  };
}

/**
 * A Klipso instance is a single DNS label (e.g. `cmxpsilmo`): it becomes the leftmost
 * label of the Gaia host. Anything else (dot, slash, `#`, `@`, `:`) could move the
 * request, and the session's Basic credential with it, to another host.
 */
const KLIPSO_INSTANCE_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;

export function isValidKlipsoInstance(instance: string): boolean {
  return KLIPSO_INSTANCE_PATTERN.test(instance);
}

export function buildGaiaServiceUrl(
  ctx: { instance: string; baseDomain: string },
  service: string,
  verb: string,
): string {
  const base = ctx.baseDomain.replace(/^\./, '').replace(/\/$/, '');
  const instance = ctx.instance.replace(/^\//, '').replace(/\/$/, '');
  // Checked at the point of use too: the instance also comes from the datalake, not
  // only from the "Configurer" dialog.
  if (!isValidKlipsoInstance(instance)) {
    throw new Error(`Instance Klipso invalide : « ${ctx.instance} »`);
  }
  const svc = service.replace(/^\//, '').replace(/\/$/, '');
  const v = verb.replace(/^\//, '').replace(/\/$/, '');
  return `https://${instance}.${base}/${instance}/${svc}/${v}`;
}

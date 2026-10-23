/**
 * Validation du tenant Entra utilisé par le SSO Microsoft (`auth.ts`) et par
 * l'embed Power BI (`powerbi.service.ts`).
 *
 * Le tenant EST le contrôle d'accès de l'application : `AuthScopeService` accorde
 * MANAGER à tout profil authentifié dépourvu d'`EmailRoleGrant` explicite, en
 * partant du principe que le filtrage a déjà eu lieu côté Entra. Un tenant
 * « ouvert » (`common` & co., ou variable absente) laisse donc n'importe quel
 * compte Microsoft entrer avec ce rôle — y compris un compte personnel créé pour
 * l'occasion. Comme `back/.env.example` livre justement `common`, la dégradation
 * est facile à introduire et invisible dans les logs : on refuse de démarrer.
 */

/** Valeurs Entra qui acceptent des comptes extérieurs à l'annuaire. */
export const OPEN_MICROSOFT_TENANTS = [
  'common',
  'organizations',
  'consumers',
] as const;

/** Opt-in explicite, pour un déploiement multi-tenant réellement voulu. */
const ALLOW_ANY_TENANT_VAR = 'MICROSOFT_ALLOW_ANY_TENANT';

type TenantEnv = {
  MICROSOFT_TENANT_ID?: string;
  [ALLOW_ANY_TENANT_VAR]?: string;
};

/**
 * Renvoie le tenant à utiliser, ou lève si la configuration ouvrirait l'accès à
 * tout l'écosystème Microsoft. À n'appeler que lorsque le SSO est configuré
 * (MICROSOFT_CLIENT_ID + MICROSOFT_CLIENT_SECRET présents) : sans SSO, la
 * variable n'a aucun effet et un poste de dev n'a pas à la renseigner.
 */
export function resolveMicrosoftTenantId(env: TenantEnv): string {
  const tenantId = env.MICROSOFT_TENANT_ID?.trim() ?? '';
  const allowAnyTenant =
    env[ALLOW_ANY_TENANT_VAR]?.trim().toLowerCase() === 'true';

  if (allowAnyTenant) {
    return tenantId || 'common';
  }
  if (!tenantId) {
    throw new Error(
      "MICROSOFT_TENANT_ID manquant alors que le SSO Microsoft est activé : l'application " +
        "accepterait n'importe quel compte Microsoft et lui accorderait le rôle MANAGER. " +
        `Renseignez le GUID du tenant, ou ${ALLOW_ANY_TENANT_VAR}=true si le multi-tenant est voulu.`,
    );
  }
  if (
    (OPEN_MICROSOFT_TENANTS as readonly string[]).includes(
      tenantId.toLowerCase(),
    )
  ) {
    throw new Error(
      `MICROSOFT_TENANT_ID vaut « ${tenantId} », qui accepte des comptes extérieurs à l'annuaire : ` +
        "l'application accorderait le rôle MANAGER à n'importe quel compte Microsoft. " +
        `Renseignez le GUID du tenant, ou ${ALLOW_ANY_TENANT_VAR}=true si le multi-tenant est voulu.`,
    );
  }
  return tenantId;
}

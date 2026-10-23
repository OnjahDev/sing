---
name: SSO Microsoft Better Auth
overview: Documenter les variables d’environnement Microsoft Entra, enregistrer le provider social `microsoft` dans Better Auth (callback `/api/auth/callback/microsoft`), et remplacer le toast factice du bouton SSO par un vrai `signIn.social` côté front.
todos:
  - id: env-examples
    content: Ajouter MICROSOFT_* (+ commentaires redirect) dans back/.env.example et deploy/.env.prod.example ; optionnel front/.env.example
    status: completed
  - id: auth-ts
    content: Étendre back/src/auth.ts avec socialProviders.microsoft conditionnel aux env
    status: completed
  - id: login-ui
    content: Brancher signIn.social(microsoft) dans login-form.tsx + i18n login fr/en
    status: completed
isProject: false
---

# SSO Microsoft Entra (Better Auth)

## Contexte technique

- Le backend Nest expose déjà Better Auth sur [`back/src/main.ts`](back/src/main.ts) (`/api/auth/{*path}`) et la config actuelle n’a que `emailAndPassword` dans [`back/src/auth.ts`](back/src/auth.ts).
- Le bouton SSO dans [`front/src/components/login-form.tsx`](front/src/components/login-form.tsx) appelle aujourd’hui `toast.info` (phase 2) ; les libellés sont dans [`front/src/locales/fr/login.json`](front/src/locales/fr/login.json) / [`front/src/locales/en/login.json`](front/src/locales/en/login.json).
- **Redirection Azure** : avec le provider intégré `microsoft`, l’URL à enregistrer dans l’App Registration est **`{BETTER_AUTH_URL}/api/auth/callback/microsoft`** (local : `http://localhost:3000/api/auth/callback/microsoft`). Ce n’est pas `/callback/azure-ad` ; vous avez confirmé l’usage de ce chemin officiel.

```mermaid
sequenceDiagram
  participant Browser
  participant Front
  participant Back as Back_BetterAuth
  participant Entra as Microsoft_Entra
  Browser->>Front: Clic SSO
  Front->>Back: signIn.social microsoft
  Back->>Entra: Redirect authorization
  Entra->>Back: GET /api/auth/callback/microsoft
  Back->>Browser: Session cookie + redirect
```

## 1. Variables d’environnement (exemples)

**[`back/.env.example`](back/.env.example)** — ajouter un bloc commenté (noms alignés sur la [doc Better Auth Microsoft](https://better-auth.com/docs/authentication/microsoft)) :

- `MICROSOFT_CLIENT_ID` — Application (client) ID  
- `MICROSOFT_CLIENT_SECRET` — secret client (ou référence doc si certificat : hors scope code, rester sur secret classique)  
- `MICROSOFT_TENANT_ID` — Directory (tenant) ID ; défaut documenté `common` si absent (multi-tenant) ou valeur GUID pour un tenant unique  
- Optionnel : `MICROSOFT_AUTHORITY` — défaut `https://login.microsoftonline.com` (CIAM : autre host documenté par Microsoft)  
- Optionnel : `MICROSOFT_PROMPT` — ex. `select_account`  
- Rappel explicite : `BETTER_AUTH_URL` doit être l’URL **publique du backend** (déjà le cas en prod dans [`deploy/.env.prod.example`](deploy/.env.prod.example)) car c’est la base des redirect OAuth.

**[`deploy/.env.prod.example`](deploy/.env.prod.example)** — mêmes clés (valeurs vides + commentaire sur la redirection à whitelister : `https://vas-comexposium.westeurope.cloudapp.azure.com/api/auth/callback/microsoft`).

**Front** : pas de secret côté Vite ; le client [`front/src/lib/auth-client.ts`](front/src/lib/auth-client.ts) continue d’utiliser `VITE_API_URL` / proxy. Aucune variable obligatoire pour le flux ; optionnellement une ligne dans [`front/.env.example`](front/.env.example) du type « le SSO utilise le même `VITE_API_URL` que le reste » si vous voulez clarifier le déploiement.

## 2. Backend — activer `socialProviders.microsoft`

Fichier principal : [`back/src/auth.ts`](back/src/auth.ts).

- Construire un petit garde-fou (ex. `hasMicrosoftSso = Boolean(process.env.MICROSOFT_CLIENT_ID?.trim() && process.env.MICROSOFT_CLIENT_SECRET?.trim())`).
- Si `hasMicrosoftSso`, ajouter `socialProviders: { microsoft: { clientId, clientSecret, tenantId, authority?, prompt? } }` en lisant les env ci-dessus (valeurs par défaut raisonnables : `tenantId` depuis env ou `'common'`, `authority` par défaut `https://login.microsoftonline.com`, `prompt: 'select_account'`).
- Si les variables ne sont pas définies, **ne pas** enregistrer le provider (évite d’exposer un flux cassé en local).

**PKCE** : le provider documenté « Microsoft » dans Better Auth suit le flux authorization code côté serveur (client secret) ; la doc ne met pas en avant un toggle PKCE pour `socialProviders.microsoft` comme pour le plugin `genericOAuth`. Si vous exigez PKCE *avec* client public plus tard, il faudrait migrer vers `genericOAuth` + `microsoftEntraId` + `pkce: true` et changer l’URL de callback Azure en `/api/auth/oauth2/callback/...`. Hors scope vu votre choix « built-in ».

**Claims / email** : la doc Better Auth rappelle qu’Entra peut ne pas fournir `email` par défaut ; le plan peut mentionner (commentaire `.env.example` ou README deploy) d’ajouter les [optional claims](https://learn.microsoft.com/en-us/entra/identity-platform/optional-claims) `email` / `profile` côté Azure si besoin métier. Si en pratique les utilisateurs arrivent sans email, envisager ensuite `mapProfileToUser` (OIDC) — à ne faire que si un bug réel apparaît, pour rester minimal.

## 3. Frontend — bouton SSO fonctionnel

Fichier : [`front/src/components/login-form.tsx`](front/src/components/login-form.tsx).

- Remplacer le `onClick` du bouton outline par un handler async qui appelle `authClient.signIn.social({ provider: "microsoft", callbackURL: "/" })` (ou `window.location.origin + '/'` si vous préférez une URL absolue — la doc utilise souvent un chemin relatif).
- Gérer `pending` / désactivation du bouton pendant l’appel ; en cas de `error`, `toast.error` ; en cas de succès avec redirection gérée par Better Auth, suivre le même schéma que l’email (souvent `window.location.assign` si `disableRedirect` n’est pas utilisé — vérifier le comportement exact du client React 1.6.9 au moment de l’implémentation).
- Mettre à jour les chaînes `ssoToast` dans les JSON i18n (message d’erreur réseau / non configuré au lieu du message « phase 2 »).

Aucun plugin `genericOAuthClient` n’est nécessaire pour le provider `microsoft` intégré.

## 4. Vérifications post-implémentation (manuelles)

- Azure : redirect URIs pour **Web** : dev + prod (`/api/auth/callback/microsoft`).
- `BETTER_AUTH_URL` et `FRONTEND_URL` cohérents avec l’URL réelle (déjà critique pour CORS / cookies ; voir [`back/src/main.ts`](back/src/main.ts)).
- Test : connexion Microsoft → utilisateur créé/lié dans les tables Prisma Better Auth existantes ([`back/prisma/schema.prisma`](back/prisma/schema.prisma) `User` / `Account`).

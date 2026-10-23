#!/usr/bin/env node
// Garde-fou CI : échoue si `npm audit --omit=dev` remonte une vulnérabilité
// critique qui n'a pas été explicitement arbitrée ci-dessous.
//
// `npm audit --audit-level=critical` ne sait pas ignorer un avis nommément :
// c'est tout ou rien. Sans ce filtre, un seul avis assumé rend le job rouge en
// permanence sur toutes les PR, et le signal ne veut plus rien dire.
import { execFileSync } from 'node:child_process';

/**
 * Avis critiques assumés, à revoir à chaque montée de version.
 * Chaque entrée doit porter la raison de l'arbitrage et sa date.
 */
const ALLOWLIST = {
  // better-auth figé en 1.6.9 : la montée en 1.7.x casse la connexion SSO
  // (cf. « fix(auth): revient a better-auth 1.6.9 pour retablir la connexion »).
  // Toutes les 1.6.x sont couvertes par l'avis, il n'existe pas de correctif
  // dans la ligne. Exposition réelle nulle : la plateforme n'est jamais publiée
  // sur Internet, l'accès passe par le VPN Comexposium, et le flux OAuth visé
  // (oidc-provider / mcp) n'est pas activé. Arbitré le 01/09/2026.
  'GHSA-pw9m-5jxm-xr6h': 'better-auth 1.6.9 figé — intranet/VPN, oidc-provider non activé',
  // tinypool n'arrive que par vitest 3 (lanceur de tests de front et cli-admin). Il
  // remonte dans l'audit « production » uniquement parce que better-auth déclare
  // vitest en peer optionnel, mais aucun code de l'application ne le charge à
  // l'exécution. Le correctif impose vitest 5 (montée majeure de l'outillage de
  // test), à traiter à part. Arbitré le 06/10/2026.
  'GHSA-5gmw-xhrv-c9v3': 'tinypool via vitest 3 — outil de test, jamais chargé en production',
  'GHSA-85c8-ppgw-ccpr': 'tinypool via vitest 3 — outil de test, jamais chargé en production',
};

let raw;
try {
  raw = execFileSync('npm', ['audit', '--omit=dev', '--json'], {
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });
} catch (error) {
  // `npm audit` sort en 1 dès qu'il trouve une vulnérabilité : le rapport JSON
  // est sur stdout et reste exploitable.
  raw = error.stdout ?? '';
  if (!raw.trim()) {
    console.error("Échec de `npm audit` (aucun rapport JSON) :", error.stderr ?? error.message);
    process.exit(1);
  }
}

let report;
try {
  report = JSON.parse(raw);
} catch {
  console.error('Rapport `npm audit` illisible (sortie non JSON).');
  process.exit(1);
}

const advisoryId = (url) => String(url ?? '').split('/').pop() ?? '';
const criticals = new Map();
for (const vuln of Object.values(report.vulnerabilities ?? {})) {
  for (const via of vuln.via ?? []) {
    // Les entrées `via` de type chaîne ne sont que de la propagation
    // transitive : seuls les objets portent un avis réel.
    if (typeof via === 'object' && via.severity === 'critical') {
      criticals.set(advisoryId(via.url), { package: via.name, title: via.title });
    }
  }
}

const blocking = [...criticals].filter(([id]) => !(id in ALLOWLIST));
const ignored = [...criticals].filter(([id]) => id in ALLOWLIST);

for (const [id, info] of ignored) {
  console.log(`· ignoré  ${id} (${info.package}) — ${ALLOWLIST[id]}`);
}

if (blocking.length === 0) {
  console.log(`Aucune vulnérabilité critique non arbitrée en production (${ignored.length} ignorée(s)).`);
  process.exit(0);
}

console.error(`\n${blocking.length} vulnérabilité(s) critique(s) non arbitrée(s) :`);
for (const [id, info] of blocking) {
  console.error(`  ✗ ${id} — ${info.package} : ${info.title}`);
  console.error(`    https://github.com/advisories/${id}`);
}
console.error(
  '\nCorriger la dépendance, ou ajouter l’avis à ALLOWLIST dans ce fichier ' +
    'avec la raison et la date de l’arbitrage.',
);
process.exit(1);

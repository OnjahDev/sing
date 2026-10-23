import { beforeAll, describe, expect, it } from 'vitest';

import {
  buildDumpCommand,
  buildRestoreCommand,
  checkDbEnv,
  dbLogFileName,
  dumpEnvTag,
  dumpFileName,
  PROD_PG_CONTAINER,
  shouldScrubCredentials,
} from '../src/services/db.js';
import { checkCwdIsGitRepo } from '../src/services/preflightChecks.js';

const NOW = new Date('2026-06-01T14:15:16.789Z');

// Les commandes STAGING lisent back/.env.staging via getRepoRoot() → il faut
// initialiser le repo root (le test tourne depuis cli-admin, dans le clone).
beforeAll(async () => {
  await checkCwdIsGitRepo();
});

describe('dumpFileName', () => {
  it('horodatage UTC, `:` → `-`, suffixe env après le timestamp', () => {
    expect(dumpFileName('STAGING', NOW)).toBe('db-dump-vascockpit-2026-06-01T14-15-16-STAGING.dump');
    expect(dumpFileName('PROD', NOW)).toBe('db-dump-vascockpit-2026-06-01T14-15-16-PROD.dump');
  });

  it('tag optionnel inséré avant le suffixe env', () => {
    expect(dumpFileName('PROD', NOW, 'pre-restore')).toBe(
      'db-dump-vascockpit-2026-06-01T14-15-16-pre-restore-PROD.dump',
    );
  });

  it('supporte le suffixe LOCAL', () => {
    expect(dumpFileName('LOCAL', NOW)).toBe('db-dump-vascockpit-2026-06-01T14-15-16-LOCAL.dump');
  });

  it('le tri alphabétique décroissant suit la chronologie inverse', () => {
    const recent = dumpFileName('PROD', new Date('2026-06-01T14:15:16Z'));
    const older = dumpFileName('PROD', new Date('2026-06-01T09:02:03Z'));
    // Le plus récent (14h) doit arriver en tête d'un tri décroissant (comme listDumps).
    const sorted = [older, recent].sort((x, y) => (x < y ? 1 : x > y ? -1 : 0));
    expect(sorted[0]).toBe(recent);
  });
});

describe('dbLogFileName', () => {
  it('aligné sur le naming des logs deploy (compact, sans séparateurs)', () => {
    expect(dbLogFileName('restore', 'PROD', NOW)).toBe('db-restore-prod-20260601141516.log');
  });
});

describe('buildDumpCommand — STAGING (natif)', () => {
  it('utilise pg_dump -Fc avec -f vers le chemin de sortie', () => {
    const cmd = buildDumpCommand('STAGING', '/srv/vas-dumps/x.dump');
    expect(cmd.cmd).toBe('pg_dump');
    expect(cmd.args).toContain('-Fc');
    expect(cmd.args).toContain('-f');
    expect(cmd.args).toContain('/srv/vas-dumps/x.dump');
  });

  it('mot de passe via PGPASSWORD, jamais dans argv (anti-fuite)', () => {
    const cmd = buildDumpCommand('STAGING', '/srv/vas-dumps/x.dump');
    const pw = cmd.env?.PGPASSWORD as string | undefined;
    expect(pw).toBeTruthy();
    expect(cmd.args).not.toContain(pw);
    // aucun arg ne contient le mot de passe en sous-chaîne (ex. une URL).
    expect(cmd.args.some((a) => pw && a.includes(pw))).toBe(false);
  });
});

describe('buildDumpCommand — LOCAL (natif, DATABASE_URL de ~/comexposium_vas/back/.env)', () => {
  it('pg_dump natif, mot de passe via PGPASSWORD (anti-fuite)', () => {
    const cmd = buildDumpCommand('LOCAL', '/srv/vas-dumps/x.dump');
    expect(cmd.cmd).toBe('pg_dump');
    expect(cmd.args).toContain('-Fc');
    expect(cmd.args).toContain('-f');
    const pw = cmd.env?.PGPASSWORD as string | undefined;
    expect(pw).toBeTruthy();
    expect(cmd.args).not.toContain(pw);
  });

  it('checkDbEnv(LOCAL) ok quand le fichier + DATABASE_URL existent', () => {
    expect(checkDbEnv('LOCAL')).toEqual({ ok: true });
  });
});

describe('buildDumpCommand — PROD (conteneur)', () => {
  it('enveloppe dans bash -c avec redirection hôte (binaire hors flux CLI)', () => {
    const cmd = buildDumpCommand('PROD', '/srv/vas-dumps/x.dump');
    expect(cmd.cmd).toBe('bash');
    expect(cmd.args[0]).toBe('-c');
    const script = cmd.args[1];
    expect(script).toContain(`docker exec ${PROD_PG_CONTAINER}`);
    expect(script).toContain('pg_dump -Fc');
    expect(script).toContain("> '/srv/vas-dumps/x.dump'");
    // $POSTGRES_USER résolu DANS le conteneur (single-quotes → pas d'expansion hôte).
    expect(script).toContain(`sh -c 'pg_dump -Fc -U "$POSTGRES_USER" "$POSTGRES_DB"'`);
  });
});

describe('buildRestoreCommand', () => {
  it('STAGING : reset du schéma puis pg_restore --clean --if-exists --no-owner, PGPASSWORD', () => {
    const cmd = buildRestoreCommand('STAGING', '/srv/vas-dumps/x.dump');
    // Le restore hors PROD est un script bash : psql (reset schéma, fail-fast)
    // puis pg_restore, chaînés par && pour ne jamais restaurer sur une base
    // à moitié nettoyée.
    expect(cmd.cmd).toBe('bash');
    const script = cmd.args[1];
    expect(script).toContain('psql');
    expect(script).toContain('ON_ERROR_STOP=1');
    expect(script).toContain('pg_restore --clean --if-exists --no-owner');
    expect(script).toContain("'/srv/vas-dumps/x.dump'");
    expect(cmd.env?.PGPASSWORD).toBeTruthy();
  });

  it('PROD : cat fichier | docker exec -i … pg_restore (stdin conteneur)', () => {
    const cmd = buildRestoreCommand('PROD', '/srv/vas-dumps/x.dump');
    expect(cmd.cmd).toBe('bash');
    const script = cmd.args[1];
    expect(script).toContain("cat '/srv/vas-dumps/x.dump'");
    expect(script).toContain(`docker exec -i ${PROD_PG_CONTAINER}`);
    expect(script).toContain('pg_restore --clean --if-exists --no-owner');
  });

  it('PROD : chemin avec apostrophe correctement échappé pour le shell', () => {
    const cmd = buildRestoreCommand('PROD', "/srv/vas-dumps/it's a.dump");
    // Single-quote escaping POSIX : ' → '\''
    expect(cmd.args[1]).toContain(`cat '/srv/vas-dumps/it'\\''s a.dump'`);
  });
});

describe('dumpEnvTag', () => {
  it('reconnaît le suffixe d’environnement du nom de dump', () => {
    expect(dumpEnvTag('db-dump-vascockpit-2026-09-18T04-00-01-cron-PROD.dump')).toBe('PROD');
    expect(dumpEnvTag('db-dump-vascockpit-2026-09-18T04-00-01-STAGING.dump')).toBe('STAGING');
    expect(dumpEnvTag('db-dump-vascockpit-2026-09-18T04-00-01-LOCAL.dump')).toBe('LOCAL');
  });

  it('rend null sur un nom non reconnu', () => {
    expect(dumpEnvTag('sauvegarde.dump')).toBeNull();
    expect(dumpEnvTag('db-dump-vascockpit-PROD-renomme.dump')).toBeNull();
  });
});

describe('shouldScrubCredentials', () => {
  it('ne purge pas un dump restauré dans son environnement d’origine', () => {
    expect(shouldScrubCredentials('x-PROD.dump', 'PROD')).toBe(false);
    expect(shouldScrubCredentials('x-STAGING.dump', 'STAGING')).toBe(false);
  });

  it('purge un dump venu d’un autre environnement', () => {
    // Le cas qui motive tout : identifiants Gaia de production installés sur staging,
    // qui sort du dry-run dès qu'un jeton est présent.
    expect(shouldScrubCredentials('x-PROD.dump', 'STAGING')).toBe(true);
    expect(shouldScrubCredentials('x-PROD.dump', 'LOCAL')).toBe(true);
    expect(shouldScrubCredentials('x-STAGING.dump', 'LOCAL')).toBe(true);
  });

  it('purge quand l’origine est inconnue (fail-closed)', () => {
    // Un dump renommé, copié ou produit à la main perd son suffixe. Purger à tort
    // coûte une ressaisie ; ne pas purger à tort laisse vivre une crédential de prod.
    expect(shouldScrubCredentials('sauvegarde.dump', 'STAGING')).toBe(true);
    expect(shouldScrubCredentials('sauvegarde.dump', 'PROD')).toBe(true);
  });
});

describe('buildRestoreCommand — purge des crédentials', () => {
  it('purge les trois porteuses après un restore inter-environnements', () => {
    const script = buildRestoreCommand('PROD', '/srv/vas-dumps/x-STAGING.dump')
      .args[1];

    expect(script).toContain('UPDATE expo_session SET klipso_basic_token = NULL');
    expect(script).toContain('"accessToken" = NULL');
    expect(script).toContain('"refreshToken" = NULL');
    expect(script).toContain('"idToken" = NULL');
    expect(script).toContain('DELETE FROM session;');
  });

  it('ne purge pas un restore dans le même environnement', () => {
    // Sinon une restauration de secours de la prod sur elle-même détruirait ses
    // propres crédentials.
    const script = buildRestoreCommand('PROD', '/srv/vas-dumps/x-PROD.dump')
      .args[1];

    expect(script).not.toContain('klipso_basic_token');
    expect(script).not.toContain('DELETE FROM session;');
  });

  it('enchaîne la purge après le restore, jamais avant ni en cas d’échec', () => {
    const script = buildRestoreCommand('PROD', '/srv/vas-dumps/x-STAGING.dump')
      .args[1];

    // Une purge lancée avant le pg_restore serait écrasée par le dump ; lancée sans
    // `&&`, elle tournerait sur des tables absentes et masquerait l'erreur d'origine.
    expect(script.indexOf('pg_restore')).toBeLessThan(
      script.indexOf('klipso_basic_token'),
    );
    expect(script).toContain('&&');
  });
});

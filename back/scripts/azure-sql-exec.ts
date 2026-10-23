import 'dotenv/config';
import fs from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { stdin as inputStdin } from 'node:process';
import sql from 'mssql';
import { parseDatalakeSqlConfig } from '../src/datalake-sql/datalake-sql.config';

function printUsage(): void {
  console.error(
    [
      'Usage:',
      '  npm run azure:sql -- "<SQL>"',
      '  npm run azure:sql -- --file path/to/query.sql',
      '  cat query.sql | npm run azure:sql --',
      '',
      'Lit le fichier back/.env (DATALAKE_SQL_*). Sortie JSON sur stdout.',
    ].join('\n'),
  );
}

function parseArgv(argv: string[]): {
  filePath: string | null;
  positionals: string[];
} {
  const positionals: string[] = [];
  let filePath: string | null = null;
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--file' || a === '-f') {
      const next = argv[i + 1];
      if (!next || next.startsWith('-')) {
        throw new Error('Option --file nécessite un chemin.');
      }
      filePath = path.resolve(next);
      i += 1;
      continue;
    }
    if (a === '--help' || a === '-h') {
      return { filePath: null, positionals: ['__HELP__'] };
    }
    positionals.push(a);
  }
  return { filePath, positionals };
}

async function readStdinSql(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of inputStdin) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString('utf8').trim();
}

/** Évite de bloquer sur stdin quand npm fournit un fd non-TTY sans données (ex. CI). */
function stdinLooksLikeRedirectedInput(): boolean {
  if (inputStdin.isTTY) {
    return false;
  }
  try {
    const st = fs.fstatSync(0);
    return st.isFIFO() || st.isFile();
  } catch {
    return false;
  }
}

async function resolveSqlText(argv: string[]): Promise<string> {
  const { filePath, positionals } = parseArgv(argv);

  if (positionals.includes('__HELP__')) {
    printUsage();
    process.exit(0);
  }

  if (positionals.length > 0) {
    return positionals.join(' ').trim();
  }

  if (filePath) {
    return (await readFile(filePath, 'utf8')).trim();
  }

  if (stdinLooksLikeRedirectedInput()) {
    const fromStdin = await readStdinSql();
    if (fromStdin.length > 0) {
      return fromStdin;
    }
  }

  printUsage();
  process.exit(1);
}

function jsonReplacer(_key: string, value: unknown): unknown {
  if (typeof value === 'bigint') {
    return value.toString();
  }
  if (value instanceof Buffer) {
    return { __type: 'Buffer', base64: value.toString('base64') };
  }
  return value;
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const sqlText = await resolveSqlText(argv);

  if (!sqlText) {
    console.error('Requête SQL vide.');
    process.exit(1);
  }

  const cfg = parseDatalakeSqlConfig(process.env);
  if (!cfg) {
    console.error(
      'Connexion Azure SQL DataLake non configurée : définir DATALAKE_SQL_SERVER, DATALAKE_SQL_DATABASE, DATALAKE_SQL_USER, DATALAKE_SQL_PASSWORD dans back/.env.',
    );
    process.exit(1);
  }

  let pool: sql.ConnectionPool | null = null;
  try {
    pool = new sql.ConnectionPool(cfg);
    await pool.connect();
    const result = await pool.request().query(sqlText);
    const recordsets = result.recordsets;
    const recordsetList = Array.isArray(recordsets)
      ? recordsets
      : recordsets
        ? Object.values(recordsets)
        : [];
    const payload =
      recordsetList.length > 0
        ? recordsetList.length === 1
          ? result.recordset
          : recordsetList
        : result.recordset;
    process.stdout.write(`${JSON.stringify(payload, jsonReplacer, 2)}\n`);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(message);
    process.exit(1);
  } finally {
    if (pool) {
      try {
        await pool.close();
      } catch {
        /* ignore close errors */
      }
    }
  }
}

void main();

import 'reflect-metadata';
import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { SalesforceCliModule } from '../src/salesforce/salesforce-cli.module';
import { SalesforceService } from '../src/salesforce/salesforce.service';
import {
  authenticateSalesforce,
  querySalesforceUserIdByEmail,
} from '../src/salesforce/salesforce-auth.service';
import { parseSalesforceConfig } from '../src/salesforce/salesforce.config';

type TaskAction = 'create' | 'read' | 'edit' | 'rm';

type ParsedArgs = {
  action: TaskAction | null;
  help: boolean;
  force: boolean;
  id?: string;
  subject?: string;
  description?: string;
  status?: string;
  priority?: string;
  ownerId?: string;
  ownerEmail?: string;
  whatId?: string;
  whoId?: string;
};

function printUsage(): void {
  console.error(
    [
      'Usage:',
      '  npm run task:create -- [--subject "Mon sujet"] [--description "..."] [--status "..."] [--priority "..."] [--owner-email user@domain] [--owner-id 005xxxxxxxxxxxx] [--what-id 001xxxxxxxxxxxx] [--who-id 003xxxxxxxxxxxx]',
      '  npm run task:read -- --id 00Txxxxxxxxxxxx',
      '  npm run task:edit -- --id 00Txxxxxxxxxxxx [--subject "..."] [--description "..."] [--status "..."] [--priority "..."] [--owner-email ...] [--owner-id ...] [--what-id ...] [--who-id ...]',
      '  npm run task:rm -- --id 00Txxxxxxxxxxxx',
      '',
      'Options:',
      '  --force                Écrit même si SF_TASK_SYNC_DRY_RUN est actif (staging → org de PRODUCTION)',
      '',
      'Lit back/.env (SF_*). Opérations Task Salesforce via JWT Bearer.',
    ].join('\n'),
  );
}

function parseArgv(argv: string[]): ParsedArgs {
  let action: TaskAction | null = null;
  const result: ParsedArgs = { action: null, help: false, force: false };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      result.help = true;
      return result;
    }

    if (arg === '--force') {
      result.force = true;
      continue;
    }

    if (!action && ['create', 'read', 'edit', 'rm'].includes(arg)) {
      action = arg as TaskAction;
      result.action = action;
      continue;
    }

    const readValue = (): string => {
      const next = argv[i + 1];
      if (!next || next.startsWith('-')) {
        throw new Error(`Option ${arg} nécessite une valeur.`);
      }
      i += 1;
      return next;
    };

    switch (arg) {
      case '--id':
      case '-i':
        result.id = readValue();
        break;
      case '--subject':
      case '-s':
        result.subject = readValue();
        break;
      case '--description':
      case '-d':
        result.description = readValue();
        break;
      case '--status':
        result.status = readValue();
        break;
      case '--priority':
        result.priority = readValue();
        break;
      case '--owner-id':
        result.ownerId = readValue();
        break;
      case '--owner-email':
        result.ownerEmail = readValue();
        break;
      case '--what-id':
        result.whatId = readValue();
        break;
      case '--who-id':
        result.whoId = readValue();
        break;
      default:
        throw new Error(`Argument inconnu : ${arg}`);
    }
  }

  return result;
}

async function main(): Promise<void> {
  const args = parseArgv(process.argv.slice(2));
  if (args.help || !args.action) {
    printUsage();
    process.exit(args.help ? 0 : 1);
  }

  // Commande humaine ponctuelle : `--force` lève le dry-run pour ce seul processus.
  // Bruyant à dessein — sur staging, l'org visée est celle de production.
  if (args.force) {
    console.error(
      '⚠️  --force : dry-run levé pour cette commande. Les écritures partiront ' +
        'réellement vers l’org Salesforce configurée.',
    );
    process.env.SF_TASK_SYNC_DRY_RUN = 'false';
  }

  const app = await NestFactory.createApplicationContext(SalesforceCliModule, {
    logger: ['error', 'warn', 'log'],
  });

  try {
    const salesforce = app.get(SalesforceService);
    let output: unknown;

    const resolveOwnerId = async (): Promise<string | undefined> => {
      if (args.ownerId?.trim()) {
        return args.ownerId.trim();
      }
      if (!args.ownerEmail?.trim()) {
        return undefined;
      }
      const email = args.ownerEmail.trim();
      const session = await authenticateSalesforce(parseSalesforceConfig());
      const ownerId = await querySalesforceUserIdByEmail(session, email);
      if (!ownerId) {
        throw new Error(
          `Aucun utilisateur Salesforce actif trouvé pour l'email « ${email} ».`,
        );
      }
      console.error(`OwnerId résolu pour ${email} : ${ownerId}`);
      return ownerId;
    };

    switch (args.action) {
      case 'create': {
        const ownerId = await resolveOwnerId();
        if (
          args.subject ||
          args.description ||
          args.status ||
          args.priority ||
          ownerId ||
          args.whatId ||
          args.whoId
        ) {
          output = await salesforce.createTask({
            Subject: args.subject?.trim() || '[VAS] Tâche de test',
            Description: args.description,
            Status: args.status ?? 'Not Started',
            Priority: args.priority ?? 'Normal',
            OwnerId: ownerId,
            WhatId: args.whatId?.trim() || undefined,
            WhoId: args.whoId?.trim() || undefined,
          });
        } else {
          output = await salesforce.createTestTask(args.subject);
        }
        break;
      }
      case 'read': {
        if (!args.id) {
          throw new Error('task:read nécessite --id.');
        }
        output = await salesforce.getTask(args.id);
        break;
      }
      case 'edit': {
        if (!args.id) {
          throw new Error('task:edit nécessite --id.');
        }
        const ownerId = await resolveOwnerId();
        output = await salesforce.updateTask(args.id, {
          Subject: args.subject,
          Description: args.description,
          Status: args.status,
          Priority: args.priority,
          OwnerId: ownerId,
          WhatId: args.whatId?.trim() || undefined,
          WhoId: args.whoId?.trim() || undefined,
        });
        break;
      }
      case 'rm': {
        if (!args.id) {
          throw new Error('task:rm nécessite --id.');
        }
        output = await salesforce.deleteTask(args.id);
        break;
      }
      default:
        printUsage();
        process.exit(1);
    }

    console.log(JSON.stringify(output, null, 2));
  } finally {
    await app.close();
  }
}

void main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
  process.exit(1);
});

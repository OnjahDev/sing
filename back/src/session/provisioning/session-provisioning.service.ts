import type { PrismaClient } from '@prisma/client';
import {
  provisionGroupsForSession,
  type EnrichProductGroupRowsFn,
} from './group-provisioning.service';
import {
  provisionTaxonomyForSession,
  type TaxonomyProvisioningOptions,
} from './taxonomy-provisioning.service';

export type ProvisioningStep = 'taxonomy' | 'groups';

export type SessionProvisioningOptions = {
  steps?: ProvisioningStep[];
  mock?: boolean;
  force?: boolean;
  dryRun?: boolean;
  importGroupsToDb?: boolean;
  enrichGroupRows?: EnrichProductGroupRowsFn;
  onLog?: (message: string) => void;
};

const DEFAULT_STEPS: ProvisioningStep[] = ['taxonomy', 'groups'];

export type SessionProvisioningResult = {
  sessionId: string;
  taxonomy?: { artifactPath: string; termCount: number };
  groups?: { seedCount: number; imported: number; groupsDir: string };
  skippedSteps: string[];
};

export async function provisionSessionData(
  prisma: PrismaClient,
  sessionId: string,
  options?: SessionProvisioningOptions,
): Promise<SessionProvisioningResult> {
  const log = options?.onLog ?? ((msg: string) => console.log(msg));
  const steps = options?.steps?.length ? options.steps : DEFAULT_STEPS;
  const session = await prisma.expoSession.findUnique({
    where: { id: sessionId.trim() },
  });
  if (!session) {
    throw new Error(`Session inconnue : ${sessionId}`);
  }

  const result: SessionProvisioningResult = {
    sessionId: session.id,
    skippedSteps: [],
  };

  const taxOpts: TaxonomyProvisioningOptions = {
    mock: options?.mock,
    force: options?.force,
    onLog: log,
  };

  if (steps.includes('taxonomy')) {
    result.taxonomy = await provisionTaxonomyForSession(
      prisma,
      session.id,
      session.dataLakeSessionLabel,
      taxOpts,
    );
  } else {
    result.skippedSteps.push('taxonomy');
  }

  if (steps.includes('groups')) {
    result.groups = await provisionGroupsForSession(
      prisma,
      session.id,
      session.dataLakeSessionLabel,
      {
        mock: options?.mock,
        force: options?.force,
        dryRun: options?.dryRun,
        importToDb: options?.importGroupsToDb ?? false,
        enrichRows: options?.enrichGroupRows,
        onLog: log,
      },
    );
  } else {
    result.skippedSteps.push('groups');
  }

  log(
    'Entrées recommender : prediction_codemarketing.csv global (data/input) ; input_catalogue_vas.csv optionnel per-session.',
  );

  return result;
}

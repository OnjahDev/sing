import { SessionSetupStep, SessionSetupStepStatus } from '../generated/graphql';
import type {
  SetupState,
  SetupStepId,
  SetupStepOutcome,
  SetupStepRunResult,
} from './session-setup.service';

const STEP_FROM_GQL: Record<SessionSetupStep, SetupStepId> = {
  [SessionSetupStep.Reco]: 'reco',
  [SessionSetupStep.Import]: 'import',
  [SessionSetupStep.Taxonomy]: 'taxonomy',
  [SessionSetupStep.Groups]: 'groups',
};

const STEP_TO_GQL: Record<SetupStepId, SessionSetupStep> = {
  reco: SessionSetupStep.Reco,
  import: SessionSetupStep.Import,
  taxonomy: SessionSetupStep.Taxonomy,
  groups: SessionSetupStep.Groups,
};

const STATUS_TO_GQL: Record<SetupStepOutcome, SessionSetupStepStatus> = {
  pending: SessionSetupStepStatus.Pending,
  skipped: SessionSetupStepStatus.Skipped,
  running: SessionSetupStepStatus.Running,
  completed: SessionSetupStepStatus.Completed,
  failed: SessionSetupStepStatus.Failed,
};

export function sessionSetupStepFromGql(step: SessionSetupStep): SetupStepId {
  return STEP_FROM_GQL[step];
}

export function toSessionSetupStepResultGql(result: SetupStepRunResult): {
  step: SessionSetupStep;
  status: SessionSetupStepStatus;
  message?: string | null;
  percent?: number | null;
} {
  return {
    step: STEP_TO_GQL[result.step],
    status: STATUS_TO_GQL[result.status],
    message: result.message ?? null,
    percent: result.percent ?? null,
  };
}

export function toExpoSessionSetupStateGql(state: SetupState): {
  sessionId: string;
  displayName: string;
  running: boolean;
  steps: ReturnType<typeof toSessionSetupStepResultGql>[];
} {
  return {
    sessionId: state.sessionId,
    displayName: state.displayName,
    running: state.running,
    steps: state.steps.map(toSessionSetupStepResultGql),
  };
}

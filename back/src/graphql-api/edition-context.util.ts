import type { ResolvedSession } from '../session/session.types';

/** @deprecated Remplacé par `sessionId` + `ResolvedSession` (multi-tenant v2). */
export type EditionContextInputGql =
  | {
      sessionCurrent?: string | null;
      sessionPrevious?: string | null;
      sessionAnalytiquePrefix?: string | null;
    }
  | null
  | undefined;

export function sessionCurrentLabel(resolved: ResolvedSession): string {
  return resolved.dataLakeSessionLabel;
}

export function sessionPreviousLabel(resolved: ResolvedSession): string | null {
  return resolved.previousDataLakeSessionLabel;
}

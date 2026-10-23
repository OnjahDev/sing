export type WeeklyObjectiveUiMock = {
  /** Objectif d’appels sur la semaine (mock). */
  callsTarget: number;
  /** Appels déjà réalisés (mock). */
  callsDone: number;
  /** Conversions associées (mock). */
  conversions: number;
};

/** Données fictives déterministes (ticket #8 — mock pur client). */
export function mockWeeklyObjective(
  salespersonId: string,
): WeeklyObjectiveUiMock {
  let h = 0;
  for (let i = 0; i < salespersonId.length; i++) {
    h = (h * 33 + salespersonId.charCodeAt(i)) >>> 0;
  }
  const h2 = (h >>> 8) >>> 0;
  const h3 = (h >>> 16) >>> 0;
  const callsTarget = 28 + (h % 23);
  const ratio = 0.12 + (h2 % 70) / 100;
  const callsDone = Math.min(
    callsTarget - 1,
    Math.max(0, Math.round(callsTarget * ratio)),
  );
  const conversions =
    callsDone === 0
      ? 0
      : Math.min(callsDone, 1 + (h3 % Math.min(12, callsDone)));

  return {
    callsTarget,
    callsDone,
    conversions,
  };
}

/** Part d’appels réalisés pour la barre de progression (0–100). */
export function weeklyCallsProgressPercent(
  obj: WeeklyObjectiveUiMock,
): number {
  if (obj.callsTarget <= 0) {
    return 0;
  }
  return Math.min(
    100,
    Math.max(0, Math.round((100 * obj.callsDone) / obj.callsTarget)),
  );
}

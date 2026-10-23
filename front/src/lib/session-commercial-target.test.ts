import { describe, expect, it } from "vitest";
import {
  computeSessionCommercialTargetMetrics,
  progressPercentBarColorClass,
  progressPercentColorClass,
} from "./session-commercial-target";

describe("computeSessionCommercialTargetMetrics", () => {
  it("calcule progression et reste à générer", () => {
    const m = computeSessionCommercialTargetMetrics({
      currentHt: "175000.00",
      targetHt: "250000.00",
    });
    expect(m.progressPercent).toBe(70);
    expect(m.remainingHt).toBe(75000);
  });

  it("plafonne la progression à 100 %", () => {
    const m = computeSessionCommercialTargetMetrics({
      currentHt: "300000",
      targetHt: "250000",
    });
    expect(m.progressPercent).toBe(100);
    expect(m.remainingHt).toBe(0);
  });

  it("retourne null si objectif invalide", () => {
    const m = computeSessionCommercialTargetMetrics({
      currentHt: "1000",
      targetHt: "0",
    });
    expect(m.progressPercent).toBeNull();
    expect(m.remainingHt).toBeNull();
  });
});

describe("progressPercentColorClass", () => {
  it("applique une couleur ambre en dessous de 50 %", () => {
    expect(progressPercentColorClass(49)).toContain("amber");
  });

  it("applique la couleur primaire entre 50 % et 80 %", () => {
    expect(progressPercentColorClass(50)).toBe("text-primary");
    expect(progressPercentColorClass(80)).toBe("text-primary");
  });

  it("applique une couleur verte au-dessus de 80 %", () => {
    expect(progressPercentColorClass(81)).toContain("green");
  });
});

describe("progressPercentBarColorClass", () => {
  it("aligne la barre sur les mêmes seuils", () => {
    expect(progressPercentBarColorClass(30)).toContain("amber");
    expect(progressPercentBarColorClass(70)).toBe("bg-primary");
    expect(progressPercentBarColorClass(90)).toContain("green");
  });
});

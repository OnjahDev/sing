import { describe, expect, it } from "vitest";
import { computeAbsoluteDelta } from "@/lib/kpi-delta";

describe("computeAbsoluteDelta", () => {
  it("returns current minus previous", () => {
    expect(computeAbsoluteDelta("264", "100")).toBe("164");
  });

  it("counts a missing previous value as 0", () => {
    expect(computeAbsoluteDelta("36", null)).toBe("36");
  });

  it("returns null without a current value", () => {
    expect(computeAbsoluteDelta(null, "100")).toBeNull();
  });
});

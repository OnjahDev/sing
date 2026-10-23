import { describe, expect, it } from "vitest";
import { displayedStandSurface } from "@/lib/prospection-state";

describe("displayedStandSurface", () => {
  it("shows the requested area for a prospect", () => {
    expect(
      displayedStandSurface({
        prospectionState: "NOT_CONTACTED",
        requestedSurfaceSqm: "264",
        surfaceStandNu: "0",
      }),
    ).toEqual({ value: "264", isRequested: true });
  });

  it("shows no area for a prospect without a requested area", () => {
    expect(
      displayedStandSurface({
        prospectionState: "INTEREST",
        requestedSurfaceSqm: null,
        surfaceStandNu: "0",
      }),
    ).toEqual({ value: null, isRequested: true });
  });

  it("shows the ordered area for a registered exhibitor", () => {
    expect(
      displayedStandSurface({
        prospectionState: "INSCRIT_ENREGISTRE",
        requestedSurfaceSqm: "264",
        surfaceStandNu: "120",
      }),
    ).toEqual({ value: "120", isRequested: false });
  });

  it("shows the ordered area when the prospection state is unknown", () => {
    expect(
      displayedStandSurface({
        prospectionState: null,
        requestedSurfaceSqm: "264",
        surfaceStandNu: "120",
      }),
    ).toEqual({ value: "120", isRequested: false });
  });
});

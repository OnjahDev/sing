import { describe, expect, it } from "vitest";

import { splitPromptIntoTokens } from "./highlight-prompt-placeholders";

describe("splitPromptIntoTokens", () => {
  it("splits text and placeholders", () => {
    const tokens = splitPromptIntoTokens(
      "Nom : {exposant.nom} et reco {algo.reco_historique}.",
    );

    expect(tokens).toEqual([
      { kind: "text", value: "Nom : " },
      { kind: "placeholder", value: "{exposant.nom}", key: "exposant.nom" },
      { kind: "text", value: " et reco " },
      {
        kind: "placeholder",
        value: "{algo.reco_historique}",
        key: "algo.reco_historique",
      },
      { kind: "text", value: "." },
    ]);
  });

  it("returns plain text when no placeholders", () => {
    expect(splitPromptIntoTokens("hello")).toEqual([
      { kind: "text", value: "hello" },
    ]);
  });
});

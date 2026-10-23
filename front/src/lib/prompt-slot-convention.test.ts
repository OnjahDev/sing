import { describe, expect, it } from "vitest";
import {
  getPromptVersionDate,
  listVersionsForSlot,
  parseVersionNameDate,
  type AppPromptNode,
} from "./prompt-slot-convention";

function prompt(overrides: Partial<AppPromptNode>): AppPromptNode {
  return {
    id: "id",
    sessionId: "silmo-paris-2026",
    type: "USER_PITCH",
    name: "user-pitch-prompt-2026-05-29-18-49",
    description: null,
    content: "content",
    isDefault: false,
    createdAt: "2026-06-01T17:39:00.000Z",
    updatedAt: "2026-06-01T17:39:00.000Z",
    ...overrides,
  };
}

describe("parseVersionNameDate", () => {
  it("extrait la date locale depuis le nom de version", () => {
    const date = parseVersionNameDate(
      "user-pitch-prompt-2026-05-29-18-49",
      "USER_PITCH",
    );
    expect(date).toEqual(new Date(2026, 4, 29, 18, 49));
  });

  it("retourne null si le nom ne correspond pas au slot", () => {
    expect(
      parseVersionNameDate("user-brief1-prompt-2026-05-29-18-49", "USER_PITCH"),
    ).toBeNull();
  });
});

describe("getPromptVersionDate", () => {
  it("privilégie la date encodée dans le nom plutôt que createdAt", () => {
    const date = getPromptVersionDate(
      prompt({ createdAt: "2026-06-01T17:39:00.000Z" }),
    );
    expect(date).toEqual(new Date(2026, 4, 29, 18, 49));
  });

  it("retombe sur createdAt pour un prompt par défaut", () => {
    const createdAt = "2024-03-15T10:00:00.000Z";
    const date = getPromptVersionDate(
      prompt({
        name: "Default user pitch prompt",
        isDefault: true,
        createdAt,
      }),
    );
    expect(date).toEqual(new Date(createdAt));
  });
});

describe("listVersionsForSlot", () => {
  it("trie du plus récent au plus ancien et place le seed default en dernier", () => {
    const versions = listVersionsForSlot(
      [
        prompt({
          id: "default",
          name: "Default user pitch prompt",
          isDefault: true,
          createdAt: "2026-06-01T17:38:00.000Z",
        }),
        prompt({
          id: "v1",
          name: "user-pitch-prompt-2026-05-29-17-37",
        }),
        prompt({
          id: "v2",
          name: "user-pitch-prompt-2026-05-29-19-10",
        }),
        prompt({
          id: "v3",
          name: "user-pitch-prompt-2026-05-29-18-49",
        }),
      ],
      "USER_PITCH",
    );

    expect(versions.map((version) => version.id)).toEqual([
      "v2",
      "v3",
      "v1",
      "default",
    ]);
  });
});

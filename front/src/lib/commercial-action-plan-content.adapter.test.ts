import { describe, expect, it } from "vitest";

import {
  planContentToSheetData,
  structuredContentToSheetData,
} from "./commercial-action-plan-content.adapter";

describe("commercial-action-plan-content.adapter", () => {
  it("maps structured GraphQL content to sheet data", () => {
    const sheet = structuredContentToSheetData(
      {
        schemaVersion: 1,
        generatedAt: "2026-03-15T10:00:00.000Z",
        locale: "fr-FR",
        exhibitor: { id: "ex-1", name: "Opti Vision" },
        salesperson: { id: "sp-1", name: "Paul Martin" },
        brief1: "Brief priorisation test.",
        brief2: "Brief actualités test.",
        brief3: {
          contact: "Marie Dupont",
          callAngle: "Relancer Silmo.",
          productPitches: [
            {
              productId: "p1",
              name: "Interview SILMO TV",
              argument: "Accroche test.",
            },
          ],
        },
      },
      "fr-FR",
    );

    expect(sheet.exhibitor).toBe("Opti Vision");
    expect(sheet.salesperson).toBe("Paul Martin");
    expect(sheet.brief1).toContain("Brief priorisation");
    expect(sheet.brief3.productPitches).toHaveLength(1);
    expect(sheet.brief3.productPitches[0]?.name).toBe("Interview SILMO TV");
  });

  it("parses legacy markdown via planContentToSheetData", () => {
    const markdown = `# Aide à la vente — Silmo VAS

**Date** : 15/03/2026
**Commercial** : Paul Martin
**Exposant** : Opti Vision

## Brief 1 — Priorisation

Texte brief 1.

## Brief 2 — Actualités exposant

Texte brief 2.

## Brief 3 — Brief d'appel

**Contact** : Marie Dupont
**Angle d'appel** : Relancer.

### Produits à pitcher
- **Interview SILMO TV** : Accroche.
`;

    const sheet = planContentToSheetData({ markdown }, "fr-FR");
    expect(sheet?.exhibitor).toBe("Opti Vision");
    expect(sheet?.brief3.productPitches[0]?.name).toBe("Interview SILMO TV");
  });
});

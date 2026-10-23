import { describe, expect, it } from "vitest";

import { buildCommercialActionPlanContent } from "./build-commercial-action-plan-content";
import {
  isLegacyCommercialActionPlanMarkdown,
  parseCommercialActionPlanMarkdown,
} from "./parse-commercial-action-plan-markdown";
import { PLAN_SECTION_BRIEF_1 } from "./commercial-action-plan-markdown-sections";

const LEGACY_MARKDOWN = `# Plan d'Action Commerciale
**Date** : 01/01/2026
**Commercial** : Jean Dupont
**Exposant** : ACME

## Produits Sélectionnés
- Produit A

## Discours à Tenir
**Introduction** :
*"Bonjour"*
`;

describe("buildCommercialActionPlanContent", () => {
  it("produces three brief sections in French", () => {
    const { markdown } = buildCommercialActionPlanContent({
      exhibitorName: "Maison Test",
      salespersonName: "Commercial Demo",
      locale: "fr-FR",
      products: [
        { id: "1", name: "Bannière web" },
        { id: "2", name: "Raison sociale en gras" },
      ],
      generatedAt: new Date("2026-05-21"),
    });

    expect(markdown).toContain(`## ${PLAN_SECTION_BRIEF_1}`);
    expect(markdown).toContain("Maison Test");
    expect(markdown).toContain("**Bannière web**");
    expect(markdown).toContain("**Raison sociale en gras**");
    expect(markdown).toContain("Marie Dupont");
  });

  it("produces English briefs when locale is en", () => {
    const { markdown } = buildCommercialActionPlanContent({
      exhibitorName: "Test Inc",
      salespersonName: "Sales Rep",
      locale: "en-US",
      products: [{ id: "1", name: "Web banner" }],
    });

    expect(markdown).toContain("**Exhibitor** : Test Inc");
    expect(markdown).toContain("**Call angle**");
    expect(markdown).toContain("The exhibitor's sector is");
  });
});

describe("parseCommercialActionPlanMarkdown", () => {
  it("round-trips generated markdown", () => {
    const { markdown } = buildCommercialActionPlanContent({
      exhibitorName: "Opti Vision",
      salespersonName: "Paul Martin",
      locale: "fr-FR",
      products: [{ id: "p1", name: "Interview SILMO TV" }],
      generatedAt: new Date("2026-03-15"),
    });

    const parsed = parseCommercialActionPlanMarkdown(markdown);
    expect(parsed).not.toBeNull();
    expect(parsed?.exhibitor).toBe("Opti Vision");
    expect(parsed?.salesperson).toBe("Paul Martin");
    expect(parsed?.brief1).toContain("Opti Vision");
    expect(parsed?.brief2.length).toBeGreaterThan(20);
    expect(parsed?.brief3.contact).toContain("Marie Dupont");
    expect(parsed?.brief3.productPitches).toHaveLength(1);
    expect(parsed?.brief3.productPitches[0]?.name).toBe("Interview SILMO TV");
  });

  it("detects legacy format and returns null", () => {
    expect(isLegacyCommercialActionPlanMarkdown(LEGACY_MARKDOWN)).toBe(true);
    expect(parseCommercialActionPlanMarkdown(LEGACY_MARKDOWN)).toBeNull();
  });
});

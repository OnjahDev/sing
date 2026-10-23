import {
  LEGACY_SECTION_PRODUCTS,
  LEGACY_SECTION_SPEECH,
  PLAN_SECTION_BRIEF_1,
  PLAN_SECTION_BRIEF_2,
  PLAN_SECTION_BRIEF_3,
  PLAN_SUBSECTION_PRODUCT_PITCHES,
} from "./commercial-action-plan-markdown-sections";

export type CommercialActionPlanSheetData = {
  date: string;
  salesperson: string;
  exhibitor: string;
  brief1: string;
  brief2: string;
  brief3: {
    contact: string;
    callAngle: string;
    productPitches: {
      productId: string | null;
      name: string;
      argument: string;
      /** Code Klipso résolu via `plan.products` côté adapter, vide sinon. */
      code: string;
    }[];
  };
};

function extractMetaField(markdown: string, label: string): string {
  const re = new RegExp(`\\*\\*${label}\\*\\*\\s*:\\s*(.+?)(?=\\n|$)`, "i");
  const match = markdown.match(re);
  return match?.[1]?.trim() ?? "";
}

function extractSection(markdown: string, heading: string): string {
  const escaped = heading.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(
    `##\\s+${escaped}\\s*\\n([\\s\\S]*?)(?=\\n##\\s|$)`,
    "i",
  );
  const match = markdown.match(re);
  return match?.[1]?.trim() ?? "";
}

function parseProductArguments(
  block: string,
): {
  productId: string | null;
  name: string;
  argument: string;
  code: string;
}[] {
  return block
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("-"))
    .map((line) => {
      const withoutBullet = line.replace(/^\s*-\s+/, "");
      const match = withoutBullet.match(/^\*\*(.+?)\*\*\s*:\s*(.+)$/);
      if (match) {
        return {
          productId: null,
          name: match[1].trim(),
          argument: match[2].trim(),
          code: "",
        };
      }
      const colonIdx = withoutBullet.indexOf(":");
      if (colonIdx === -1) {
        return { productId: null, name: withoutBullet, argument: "", code: "" };
      }
      return {
        productId: null,
        name: withoutBullet.slice(0, colonIdx).replace(/\*\*/g, "").trim(),
        argument: withoutBullet.slice(colonIdx + 1).trim(),
        code: "",
      };
    })
    .filter((item) => item.name.length > 0);
}

function extractBrief3Field(block: string, label: string): string {
  const re = new RegExp(
    `\\*\\*${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\*\\*\\s*:\\s*(.+?)(?=\\n\\*\\*|\\n###|$)`,
    "is",
  );
  const match = block.match(re);
  return match?.[1]?.trim() ?? "";
}

function extractSubsection(block: string, heading: string): string {
  const escaped = heading.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(
    `###\\s+${escaped}\\s*\\n([\\s\\S]*?)(?=\\n###\\s|$)`,
    "i",
  );
  const match = block.match(re);
  return match?.[1]?.trim() ?? "";
}

export function isLegacyCommercialActionPlanMarkdown(markdown: string): boolean {
  const trimmed = markdown.trim();
  if (!trimmed) {
    return false;
  }
  const hasBrief1 = new RegExp(
    `##\\s+${PLAN_SECTION_BRIEF_1.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`,
    "i",
  ).test(trimmed);
  if (hasBrief1) {
    return false;
  }
  return (
    new RegExp(
      `##\\s+${LEGACY_SECTION_PRODUCTS.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`,
      "i",
    ).test(trimmed) ||
    new RegExp(
      `##\\s+${LEGACY_SECTION_SPEECH.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`,
      "i",
    ).test(trimmed)
  );
}

export function parseCommercialActionPlanMarkdown(
  markdown: string,
): CommercialActionPlanSheetData | null {
  if (!markdown.trim()) {
    return null;
  }

  if (isLegacyCommercialActionPlanMarkdown(markdown)) {
    return null;
  }

  const brief1 = extractSection(markdown, PLAN_SECTION_BRIEF_1);
  const brief2 = extractSection(markdown, PLAN_SECTION_BRIEF_2);
  const brief3Block = extractSection(markdown, PLAN_SECTION_BRIEF_3);

  if (!brief1 && !brief2 && !brief3Block) {
    return null;
  }

  const pitchesBlock = extractSubsection(
    brief3Block,
    PLAN_SUBSECTION_PRODUCT_PITCHES,
  );

  const contact = extractBrief3Field(brief3Block, "Contact");
  const callAngle =
    extractBrief3Field(brief3Block, "Angle d'appel") ||
    extractBrief3Field(brief3Block, "Call angle");

  return {
    date: extractMetaField(markdown, "Date"),
    salesperson: extractMetaField(markdown, "Commercial"),
    exhibitor:
      extractMetaField(markdown, "Exposant") ||
      extractMetaField(markdown, "Exhibitor"),
    brief1,
    brief2,
    brief3: {
      contact,
      callAngle,
      productPitches: parseProductArguments(pitchesBlock),
    },
  };
}

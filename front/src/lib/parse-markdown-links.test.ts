import { describe, expect, it } from "vitest";

import { parseMarkdownLinks } from "./parse-markdown-links";

describe("parseMarkdownLinks", () => {
  it("returns a single text token when no link is present", () => {
    expect(parseMarkdownLinks("Peu de signaux publics.")).toEqual([
      { kind: "text", value: "Peu de signaux publics." },
    ]);
  });

  it("tokenizes a text containing a markdown link", () => {
    expect(
      parseMarkdownLinks("Source : [acuite.fr](https://www.acuite.fr)"),
    ).toEqual([
      { kind: "text", value: "Source : " },
      { kind: "link", label: "acuite.fr", href: "https://www.acuite.fr" },
    ]);
  });

  it("supports several links and surrounding text", () => {
    const tokens = parseMarkdownLinks(
      "Voir [a](http://a.com) puis [b](https://b.io/path?x=1) fin.",
    );

    expect(tokens).toEqual([
      { kind: "text", value: "Voir " },
      { kind: "link", label: "a", href: "http://a.com" },
      { kind: "text", value: " puis " },
      { kind: "link", label: "b", href: "https://b.io/path?x=1" },
      { kind: "text", value: " fin." },
    ]);
  });

  it("ignores patterns whose URL is not http(s)", () => {
    const input = "Lien suspect [click](javascript:alert(1)) ici.";
    expect(parseMarkdownLinks(input)).toEqual([
      { kind: "text", value: input },
    ]);
  });

  it("returns an empty array on empty input", () => {
    expect(parseMarkdownLinks("")).toEqual([]);
  });

  it("tokenizes bold segments", () => {
    expect(parseMarkdownLinks("Point **clé** ici.")).toEqual([
      { kind: "text", value: "Point " },
      { kind: "bold", value: "clé" },
      { kind: "text", value: " ici." },
    ]);
  });

  it("supports links and bold in the same string", () => {
    expect(
      parseMarkdownLinks(
        "**Source** : [acuite.fr](https://www.acuite.fr) pour le détail.",
      ),
    ).toEqual([
      { kind: "bold", value: "Source" },
      { kind: "text", value: " : " },
      { kind: "link", label: "acuite.fr", href: "https://www.acuite.fr" },
      { kind: "text", value: " pour le détail." },
    ]);
  });

  it("parses links inside bold segments", () => {
    expect(
      parseMarkdownLinks(
        "**Voir [a](http://a.com)** pour en savoir plus.",
      ),
    ).toEqual([
      { kind: "bold", value: "Voir [a](http://a.com)" },
      { kind: "text", value: " pour en savoir plus." },
    ]);
  });

  it("prefers the earliest inline token when link and bold overlap in order", () => {
    expect(parseMarkdownLinks("**a** [b](http://b.com)")).toEqual([
      { kind: "bold", value: "a" },
      { kind: "text", value: " " },
      { kind: "link", label: "b", href: "http://b.com" },
    ]);
  });
});

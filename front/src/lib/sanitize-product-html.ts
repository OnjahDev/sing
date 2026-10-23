import DOMPurify from "dompurify";

let linkHooksInstalled = false;

function ensureExternalLinkRelHook(): void {
  if (linkHooksInstalled || typeof window === "undefined") {
    return;
  }
  linkHooksInstalled = true;
  DOMPurify.addHook("afterSanitizeAttributes", (node) => {
    if (node.nodeName !== "A") {
      return;
    }
    const el = node as HTMLAnchorElement;
    const href = el.getAttribute("href");
    if (href && /^https?:\/\//i.test(href)) {
      el.setAttribute("rel", "noopener noreferrer");
    }
  });
}

/**
 * HTML issu du catalogue (CSV) — balises restreintes pour limiter le XSS.
 */
export function sanitizeProductDescriptionHtml(dirty: string): string {
  ensureExternalLinkRelHook();
  return DOMPurify.sanitize(dirty, {
    ALLOWED_TAGS: [
      "p",
      "br",
      "strong",
      "em",
      "b",
      "i",
      "u",
      "ul",
      "ol",
      "li",
      "a",
      "span",
      "div",
      "sub",
      "sup",
      "h2",
      "h3",
      "blockquote",
    ],
    ALLOWED_ATTR: ["href", "target", "rel", "class", "title"],
    ALLOW_DATA_ATTR: false,
  });
}

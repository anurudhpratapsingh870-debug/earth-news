import DOMPurify from "dompurify";

/**
 * Sanitizes editorial HTML client-side before rendering via dangerouslySetInnerHTML.
 * Works alongside server-side sanitization for defense-in-depth XSS prevention.
 */
export function sanitizeHtmlClient(dirty: string | null | undefined): string {
  if (!dirty) return "";
  return DOMPurify.sanitize(dirty, {
    ALLOWED_TAGS: [
      "p",
      "br",
      "strong",
      "b",
      "em",
      "i",
      "u",
      "blockquote",
      "h2",
      "h3",
      "h4",
      "ul",
      "ol",
      "li",
      "a",
      "figure",
      "figcaption",
      "img",
      "hr",
      "span",
      "cite",
      "mark",
    ],
    ALLOWED_ATTR: ["href", "target", "rel", "src", "alt", "title", "class"],
    ALLOW_DATA_ATTR: false,
  });
}

import sanitizeHtml from "sanitize-html";

const EDITORIAL_ALLOWED_TAGS = [
  "p", "br", "h1", "h2", "h3", "h4", "blockquote",
  "ul", "ol", "li", "strong", "b", "em", "i", "u",
  "a", "img", "figure", "figcaption", "hr", "span",
];

/**
 * Strict server-side HTML sanitizer for scraped articles and newsroom submissions.
 * Eliminates XSS vectors (scripts, inline event handlers, iframes, javascript: URIs).
 */
export function sanitizeEditorialHtml(dirtyHtml: string): string {
  if (!dirtyHtml) return "";
  return sanitizeHtml(dirtyHtml, {
    allowedTags: EDITORIAL_ALLOWED_TAGS,
    allowedAttributes: {
      a: ["href", "target", "rel"],
      img: ["src", "alt", "title", "class"],
      p: ["class"],
      h1: ["class"],
      h2: ["class"],
      h3: ["class"],
      h4: ["class"],
      blockquote: ["class"],
      span: ["class"],
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowedSchemesByTag: {
      img: ["http", "https"],
    },
    allowProtocolRelative: false,
    transformTags: {
      a: (tagName, attribs) => ({
        tagName,
        attribs: {
          ...attribs,
          rel: "noopener noreferrer",
          target: attribs.href?.startsWith("/") ? "_self" : "_blank",
        },
      }),
    },
  });
}

/**
 * Escapes plain text for safe inclusion inside HTML paragraphs.
 */
export function escapeHtmlText(text: string): string {
  return (text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

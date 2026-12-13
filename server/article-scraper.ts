import { load } from "cheerio";
import { validateSafeExternalUrl } from "@shared/editorial-utils";
import { sanitizeEditorialHtml, escapeHtmlText } from "./sanitize";

const MAX_RESPONSE_BYTES = 2 * 1024 * 1024; // 2MB cap

export async function fetchFullContent(url: string): Promise<{
  title: string;
  excerpt: string;
  bodyHtml: string;
  author?: string;
  publishedAt?: string;
  mainImage?: string;
} | null> {
  // SSRF protection: strictly validate external URL before fetching
  const check = validateSafeExternalUrl(url);
  if (!check.safe) {
    console.warn(`[scraper] Blocked unsafe URL (${check.reason}): ${url}`);
    return null;
  }

  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent": "LeTemoinReader/1.0 (+https://letemoin.press/methodology)",
        Accept: "text/html,application/xhtml+xml",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(8000),
    });

    // Re-validate final URL after redirects against SSRF
    if (response.url) {
      const finalCheck = validateSafeExternalUrl(response.url);
      if (!finalCheck.safe) {
        console.warn(`[scraper] Blocked unsafe redirect target (${finalCheck.reason}): ${response.url}`);
        return null;
      }
    }

    if (!response.ok) {
      console.warn(`[scraper] Failed to fetch ${url} - Status ${response.status}`);
      return null;
    }

    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("text/html") && !contentType.includes("application/xhtml")) {
      console.warn(`[scraper] Non-HTML content type: ${contentType}`);
      return null;
    }

    const rawBuffer = await response.arrayBuffer();
    if (rawBuffer.byteLength > MAX_RESPONSE_BYTES) {
      console.warn(`[scraper] Response exceeded 2MB cap for ${url}`);
      return null;
    }

    const html = new TextDecoder("utf-8").decode(rawBuffer);
    const $ = load(html);

    const title = $("title").text().split("|")[0].split("—")[0].trim() || $("h1").first().text().trim();
    const excerpt = $('meta[name="description"]').attr("content") || $('meta[property="og:description"]').attr("content") || "";
    const mainImage = $('meta[property="og:image"]').attr("content") || $('meta[name="twitter:image"]').attr("content") || "";
    const author = $('meta[name="author"]').attr("content") || $('meta[property="article:author"]').attr("content") || "";
    const publishedAt = $('meta[property="article:published_time"]').attr("content") || $('meta[name="publish-date"]').attr("content") || "";

    $("script, style, iframe, nav, footer, aside, header, form, noscript, svg, .ads, .advertisement, .social-share, .recommended, .sidebar, .menu, .comments, .related-posts, .newsletter-signup").remove();

    const selectors = [
      "article",
      "[role='main']",
      ".article-body",
      ".post-content",
      ".entry-content",
      ".story-body",
      ".main-content",
      "#main-content",
      ".article-text",
      ".story-content",
      ".caas-body",
      ".article__content",
      ".content-area",
    ];

    let $content: any = null;
    for (const selector of selectors) {
      const candidate = $(selector).first();
      if (candidate.length > 0 && candidate.find("p").length > 2) {
        $content = candidate;
        break;
      }
    }

    if (!$content || $content.length === 0 || $content.find("p").length < 3) {
      let maxPCount = 0;
      let $bestCandidate: any = $("body");
      $("div, section, main").each((_, el) => {
        const pCount = $(el).children("p").length;
        if (pCount > maxPCount) {
          maxPCount = pCount;
          $bestCandidate = $(el);
        }
      });
      $content = $bestCandidate;
    }

    const bodyParts: string[] = [];
    $content.find("p, h2, h3, h4, img, ul, ol, blockquote").each((_: any, el: any) => {
      const tagName = el.tagName.toLowerCase();
      const $el = $(el);

      if (tagName !== "img" && $el.text().trim().length < 10 && $el.find("img").length === 0) return;

      if (tagName === "img") {
        const src = $el.attr("src") || $el.attr("data-src") || $el.attr("srcset")?.split(" ")[0];
        if (src && (src.startsWith("https://") || src.startsWith("http://"))) {
          const altText = escapeHtmlText($el.attr("alt") || "Source article photograph");
          bodyParts.push(`<img src="${escapeHtmlText(src)}" class="w-full my-6 border border-border" alt="${altText}" />`);
        }
      } else {
        const inner = $el.html()?.trim();
        if (inner) {
          bodyParts.push(`<${tagName} class="mb-4">${inner}</${tagName}>`);
        }
      }
    });

    const sanitizedBody = sanitizeEditorialHtml(
      bodyParts.join("\n") || `<p>${escapeHtmlText(excerpt)}</p>`
    );

    return {
      title,
      excerpt,
      bodyHtml: sanitizedBody,
      author: author || undefined,
      publishedAt: publishedAt || undefined,
      mainImage: mainImage || undefined,
    };
  } catch (err) {
    console.error(`[scraper] Error for ${url}:`, err);
    return null;
  }
}

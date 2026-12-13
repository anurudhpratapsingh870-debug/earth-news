/**
 * Pure, framework-agnostic editorial, bias, clustering, and security utilities.
 * Decoupled so they can be rigorously unit-tested via node:test.
 */

export type BiasSide = "left" | "center" | "right";

export interface ClusterBiasSummary {
  left: number;
  center: number;
  right: number;
  total: number;
  leftPercent: number;
  centerPercent: number;
  rightPercent: number;
  dominantBias: BiasSide | "balanced";
  isSingleSource: boolean;
}

/**
 * Safely converts a Date, ISO string, timestamp number, or nullish value into an ISO string.
 * Eliminates runtime TypeErrors when JSON-serialized dates are passed as strings.
 */
export function toIsoSafe(value: Date | string | number | null | undefined, fallback?: Date): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString();
  }
  if (typeof value === "string" || typeof value === "number") {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString();
    }
  }
  return (fallback ?? new Date()).toISOString();
}

/**
 * Safely parses a date value into a valid Date or null.
 */
export function parseDateSafe(value: Date | string | number | null | undefined): Date | null {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Proper singular/plural source count formatting.
 */
export function formatSourceCount(count: number): string {
  const safe = Math.max(0, Math.floor(count || 0));
  return safe === 1 ? "1 source" : `${safe} sources`;
}

/**
 * Computes real bias distribution percentages from actual cluster sources.
 * Never invents synthetic percentages for single-source stories.
 */
export function computeClusterBias(
  sources: ReadonlyArray<{ bias: BiasSide }>
): ClusterBiasSummary {
  const left = sources.filter((s) => s.bias === "left").length;
  const center = sources.filter((s) => s.bias === "center").length;
  const right = sources.filter((s) => s.bias === "right").length;
  const total = left + center + right;

  if (total === 0) {
    return {
      left: 0,
      center: 0,
      right: 0,
      total: 0,
      leftPercent: 0,
      centerPercent: 0,
      rightPercent: 0,
      dominantBias: "balanced",
      isSingleSource: false,
    };
  }

  const leftPercent = Math.round((left / total) * 100);
  const centerPercent = Math.round((center / total) * 100);
  const rightPercent = Math.max(0, 100 - leftPercent - centerPercent);

  let dominantBias: BiasSide | "balanced" = "balanced";
  if (left > center && left > right) dominantBias = "left";
  else if (right > center && right > left) dominantBias = "right";
  else if (center > left && center > right) dominantBias = "center";

  return {
    left,
    center,
    right,
    total,
    leftPercent,
    centerPercent,
    rightPercent,
    dominantBias,
    isSingleSource: total === 1,
  };
}

/**
 * True cluster-level blindspot detection.
 * - "missed_by_left": Heavily covered by Right sources (>=65%), minimally by Left (<=15%).
 * - "missed_by_right": Heavily covered by Left sources (>=65%), minimally by Right (<=15%).
 */
export function detectClusterBlindspot(
  summary: ClusterBiasSummary,
  minClusterSize: number = 2
): "missed_by_left" | "missed_by_right" | null {
  if (summary.total < minClusterSize) return null;
  if (summary.rightPercent >= 65 && summary.leftPercent <= 15 && summary.right > 0) {
    return "missed_by_left";
  }
  if (summary.leftPercent >= 65 && summary.rightPercent <= 15 && summary.left > 0) {
    return "missed_by_right";
  }
  return null;
}

const KNOWN_PUBLISHER_NAMES: Record<string, string> = {
  "cnn.com": "CNN",
  "cnn": "CNN",
  "nytimes.com": "The New York Times",
  "new york times": "The New York Times",
  "washingtonpost.com": "The Washington Post",
  "washington post": "The Washington Post",
  "msnbc.com": "MSNBC",
  "foxnews.com": "Fox News",
  "fox news": "Fox News",
  "wsj.com": "The Wall Street Journal",
  "wall street journal": "The Wall Street Journal",
  "bbc.com": "BBC News",
  "bbc.co.uk": "BBC News",
  "bbc": "BBC News",
  "theguardian.com": "The Guardian",
  "guardian": "The Guardian",
  "reuters.com": "Reuters",
  "reuters": "Reuters",
  "apnews.com": "Associated Press",
  "ap": "Associated Press",
  "aljazeera.com": "Al Jazeera",
  "aljazeera": "Al Jazeera",
  "npr.org": "NPR",
  "npr": "NPR",
  "politico.com": "Politico",
  "bloomberg.com": "Bloomberg",
  "ft.com": "Financial Times",
  "economist.com": "The Economist",
  "abcnews.go.com": "ABC News",
  "nbcnews.com": "NBC News",
  "cbsnews.com": "CBS News",
  "nypost.com": "New York Post",
  "breitbart.com": "Breitbart",
  "dailywire.com": "The Daily Wire",
  "nationalreview.com": "National Review",
  "national review": "National Review",
  "theatlantic.com": "The Atlantic",
  "vox.com": "Vox",
  "theintercept.com": "The Intercept",
  "huffpost.com": "HuffPost",
  "usatoday.com": "USA Today",
  "latimes.com": "Los Angeles Times",
  "chicagotribune.com": "Chicago Tribune",
  "time.com": "TIME",
  "newsweek.com": "Newsweek",
  "forbes.com": "Forbes",
  "cnbc.com": "CNBC",
  "axios.com": "Axios",
  "thehill.com": "The Hill",
  "propublica.org": "ProPublica",
  "telegraph.co.uk": "The Telegraph",
  "independent.co.uk": "The Independent",
  "sky.com": "Sky News",
  "france24.com": "France 24",
  "france24 news": "France 24",
  "dw.com": "Deutsche Welle",
  "euronews.com": "Euronews",
  "lemonde.fr": "Le Monde",
  "lefigaro.fr": "Le Figaro",
  "thehindu.com": "The Hindu",
  "indianexpress.com": "The Indian Express",
  "ndtv.com": "NDTV",
  "timesofindia.indiatimes.com": "The Times of India",
  "hindustantimes.com": "Hindustan Times",
  "economictimes.indiatimes.com": "The Economic Times",
  "business-standard.com": "Business Standard",
  "scroll.in": "Scroll.in",
  "news18.com": "News18",
  "scmp.com": "South China Morning Post",
  "japantimes.co.jp": "The Japan Times",
  "straitstimes.com": "The Straits Times",
  "channelnewsasia.com": "Channel NewsAsia",
  "techcrunch.com": "TechCrunch",
  "theverge.com": "The Verge",
  "wired.com": "WIRED",
  "arstechnica.com": "Ars Technica",
  "espn.com": "ESPN",
  "le-temoin": "Le Témoin",
  "letemoin.press": "Le Témoin",
  "al jazeera en": "Al Jazeera",
  "abc.net.au": "ABC News Australia",
  "abc net": "ABC News Australia",
  "scientificamerican.com": "Scientific American",
  "scientificamerican": "Scientific American",
  "csmonitor.com": "Christian Science Monitor",
  "csmonitor": "Christian Science Monitor",
  "reutersagency.com": "Reuters",
  "reutersagency": "Reuters",
  "democracynow.org": "Democracy Now!",
  "democracynow": "Democracy Now!",
  "motherjones.com": "Mother Jones",
  "motherjones": "Mother Jones",
  "newrepublic.com": "The New Republic",
  "newrepublic": "The New Republic",
  "nationalpost.com": "National Post",
  "nationalpost": "National Post",
  "theamericanconservative.com": "The American Conservative",
  "theamericanconservative": "The American Conservative",
  "bangkokpost.com": "Bangkok Post",
  "bangkokpost": "Bangkok Post",
  "swarajyamag.com": "Swarajya",
  "swarajyamag": "Swarajya",
  "slate.com": "Slate",
  "jacobin.com": "Jacobin",
  "dailykos.com": "Daily Kos",
  "rawstory.com": "Raw Story",
  "pbs.org": "PBS News",
  "marketwatch.com": "MarketWatch",
  "businessinsider.com": "Business Insider",
  "dailycaller.com": "The Daily Caller",
  "newsmax.com": "Newsmax",
  "washingtontimes.com": "The Washington Times",
  "theepochtimes.com": "The Epoch Times",
  "theblaze.com": "TheBlaze",
  "oann.com": "OAN",
  "spectator.org": "The American Spectator",
  "freebeacon.com": "Washington Free Beacon",
  "thefederalist.com": "The Federalist",
  "zeenews.india.com": "Zee News",
  "thequint.com": "The Quint",
  "thewire.in": "The Wire",
  "opindia.com": "OpIndia",
  "print.in": "ThePrint",
  "skynews.com": "Sky News",
  "cnet.com": "CNET",
  "engadget.com": "Engadget",
  "gizmodo.com": "Gizmodo",
  "nature.com": "Nature",
  "thejournal.ie": "TheJournal.ie",
  "irishtimes.com": "The Irish Times",
  "smh.com.au": "Sydney Morning Herald",
  "theage.com.au": "The Age",
  "cbc.ca": "CBC News",
  "thestar.com": "Toronto Star",
  "globeandmail.com": "The Globe and Mail",
  "rt.com": "RT",
  "tass.com": "TASS",
  "globaltimes.cn": "Global Times",
  "xinhuanet.com": "Xinhua",
  "haaretz.com": "Haaretz",
  "jpost.com": "The Jerusalem Post",
  "timesofisrael.com": "The Times of Israel",
  "themoscowtimes.com": "The Moscow Times",
  "thehindubusinessline.com": "The Hindu BusinessLine",
  "financialexpress.com": "The Financial Express",
  "livemint.com": "Mint",
  "tribune.com.pk": "The Express Tribune",
  "thestar.com.my": "The Star Malaysia",
  "jakartapost.com": "The Jakarta Post",
  "philstar.com": "Philstar",
  "manilatimes.net": "The Manila Times",
  "fortune.com": "Fortune",
};

/**
 * Filters out e-commerce affiliate deals and promotional wire headlines so they
 * never pollute the newsroom front page.
 */
export function isPromotionalHeadline(title: string): boolean {
  if (!title) return true;
  return /\b(save \$\d+|% off\b|promo code|coupon code|black friday|cyber monday|prime day|amazon deals?|best deals? on|discount code|espresso machine|shop now|lowest price ever|deals? to shop|gift guide)\b/i.test(
    title
  );
}

/**
 * Normalizes raw domain keys (e.g. "nytimes.com") into clean editorial publisher names.
 */
export function normalizePublisherName(rawName: string): string {
  const trimmed = (rawName || "").trim();
  if (!trimmed) return "Independent Wire";

  const lower = trimmed.toLowerCase().replace(/^www\./, "");
  if (KNOWN_PUBLISHER_NAMES[lower]) {
    return KNOWN_PUBLISHER_NAMES[lower];
  }

  // If it looks like a bare domain (e.g., "dailycaller.com" or "news.sky.com")
  if (/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(lower)) {
    const base = lower
      .replace(/\.(com|org|net|co\.uk|co\.in|in|fr|de|eu|gov|edu|io|news|press|tv|ca|au|ie|cn|jp|my|pk)$/i, "")
      .replace(/^(news|feeds|rss|edition)\./i, "");
    if (KNOWN_PUBLISHER_NAMES[base]) {
      return KNOWN_PUBLISHER_NAMES[base];
    }
    return base
      .split(/[.-]+/)
      .filter(Boolean)
      .map((part) => (part.length <= 3 ? part.toUpperCase() : part[0].toUpperCase() + part.slice(1)))
      .join(" ");
  }

  return trimmed;
}

/**
 * Validates that an external URL is safe to fetch server-side (SSRF mitigation).
 * Blocks non-HTTP(S) protocols, credentials, localhost, private IPv4/IPv6 ranges, and internal TLDs.
 */
export function validateSafeExternalUrl(rawUrl: string): { safe: boolean; reason?: string } {
  if (!rawUrl || typeof rawUrl !== "string") {
    return { safe: false, reason: "Empty URL" };
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { safe: false, reason: "Malformed URL" };
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { safe: false, reason: `Disallowed protocol: ${parsed.protocol}` };
  }

  if (parsed.username || parsed.password) {
    return { safe: false, reason: "Embedded URL credentials are not allowed" };
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host) return { safe: false, reason: "Missing hostname" };

  // Block localhost and internal hostnames
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "metadata.google.internal"
  ) {
    return { safe: false, reason: "Internal hostname blocked" };
  }

  // Block IPv6 loopback / unique local / link-local
  if (
    host === "::1" ||
    host === "::" ||
    host.startsWith("fe80:") ||
    host.startsWith("fc") ||
    host.startsWith("fd") ||
    host.startsWith("::ffff:")
  ) {
    return { safe: false, reason: "Private IPv6 address blocked" };
  }

  // Block private / loopback / link-local / CGNAT IPv4 addresses
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    ) {
      return { safe: false, reason: "Private or reserved IPv4 address blocked" };
    }
  }

  // Require at least one dot for public DNS hosts
  if (!host.includes(".")) {
    return { safe: false, reason: "Non-FQDN hostname blocked" };
  }

  return { safe: true };
}

/**
 * Estimates reading time in minutes (at ~220 words per minute).
 */
export function estimateReadingMinutes(htmlOrText: string | null | undefined): number {
  if (!htmlOrText) return 1;
  const plain = htmlOrText.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const words = plain ? plain.split(" ").length : 0;
  return Math.max(1, Math.round(words / 220));
}

/**
 * Computes a 0-100 media diet balance score based on Left/Center/Right reading distribution.
 * Perfect balance (33/33/33) scores 100; 100% single-side scores ~25.
 */
export function calculateMediaDietScore(
  leftCount: number,
  centerCount: number,
  rightCount: number
): { score: number; label: string; recommendation: string } {
  const total = leftCount + centerCount + rightCount;
  if (total === 0) {
    return {
      score: 0,
      label: "No History Yet",
      recommendation: "Read stories across multiple desks to generate your independent media audit.",
    };
  }

  const lp = leftCount / total;
  const cp = centerCount / total;
  const rp = rightCount / total;
  const ideal = 1 / 3;
  // L1 distance from uniform (max distance is 4/3 when 100% on one side)
  const distance = Math.abs(lp - ideal) + Math.abs(cp - ideal) + Math.abs(rp - ideal);
  const normalized = Math.max(0, 1 - distance / (4 / 3));
  const score = Math.round(25 + normalized * 75);

  if (score >= 82) {
    return {
      score,
      label: "Broadly Balanced",
      recommendation: "Your reading spans Left, Center, and Right newsrooms evenly.",
    };
  }
  if (score >= 60) {
    const lowest =
      leftCount <= rightCount && leftCount <= centerCount
        ? "left-leaning"
        : rightCount <= leftCount && rightCount <= centerCount
        ? "right-leaning"
        : "centrist";
    return {
      score,
      label: "Moderately Skewed",
      recommendation: `Explore more ${lowest} coverage in Angles Morts to round out your perspective.`,
    };
  }

  const dominant =
    leftCount >= rightCount && leftCount >= centerCount
      ? "Left"
      : rightCount >= leftCount && rightCount >= centerCount
      ? "Right"
      : "Center";
  return {
    score,
    label: `Heavy ${dominant} Tilt`,
    recommendation: `Most of your recent reading comes from ${dominant} outlets. Try comparing contrasting headlines on the Story Hub.`,
  };
}

import test from "node:test";
import assert from "node:assert/strict";
import {
  toIsoSafe,
  parseDateSafe,
  formatSourceCount,
  computeClusterBias,
  detectClusterBlindspot,
  normalizePublisherName,
  isPromotionalHeadline,
  validateSafeExternalUrl,
  estimateReadingMinutes,
  calculateMediaDietScore,
} from "../shared/editorial-utils";
import { sanitizeEditorialHtml } from "../server/sanitize";

test("toIsoSafe handles Date objects, ISO strings, timestamps, and invalid values without throwing", () => {
  const d = new Date("2026-12-12T10:30:00.000Z");
  assert.equal(toIsoSafe(d), "2026-12-12T10:30:00.000Z");
  assert.equal(toIsoSafe("2026-12-12T10:30:00.000Z"), "2026-12-12T10:30:00.000Z");
  assert.equal(toIsoSafe(d.getTime()), "2026-12-12T10:30:00.000Z");

  const fallback = new Date("2026-01-01T00:00:00.000Z");
  assert.equal(toIsoSafe("not-a-date", fallback), "2026-01-01T00:00:00.000Z");
  assert.equal(toIsoSafe(null, fallback), "2026-01-01T00:00:00.000Z");
  assert.equal(parseDateSafe("invalid"), null);
});

test("formatSourceCount uses correct singular and plural grammar", () => {
  assert.equal(formatSourceCount(0), "0 sources");
  assert.equal(formatSourceCount(1), "1 source");
  assert.equal(formatSourceCount(2), "2 sources");
  assert.equal(formatSourceCount(14), "14 sources");
});

test("computeClusterBias accurately summarizes single-source and multi-source clusters", () => {
  const single = computeClusterBias([{ bias: "left" }]);
  assert.equal(single.isSingleSource, true);
  assert.equal(single.total, 1);
  assert.equal(single.leftPercent, 100);
  assert.equal(single.centerPercent, 0);
  assert.equal(single.rightPercent, 0);
  assert.equal(single.dominantBias, "left");

  const balanced = computeClusterBias([
    { bias: "left" },
    { bias: "center" },
    { bias: "right" },
  ]);
  assert.equal(balanced.isSingleSource, false);
  assert.equal(balanced.total, 3);
  assert.equal(balanced.leftPercent + balanced.centerPercent + balanced.rightPercent, 100);
  assert.equal(balanced.dominantBias, "balanced");
});

test("detectClusterBlindspot enforces multi-source threshold and >=65% / <=15% skew", () => {
  const singleRight = computeClusterBias([{ bias: "right" }]);
  assert.equal(detectClusterBlindspot(singleRight), null);

  const missedByLeft = computeClusterBias([
    { bias: "right" },
    { bias: "right" },
    { bias: "center" },
  ]);
  assert.equal(detectClusterBlindspot(missedByLeft), "missed_by_left");

  const missedByRight = computeClusterBias([
    { bias: "left" },
    { bias: "left" },
    { bias: "center" },
  ]);
  assert.equal(detectClusterBlindspot(missedByRight), "missed_by_right");

  const contested = computeClusterBias([
    { bias: "left" },
    { bias: "right" },
    { bias: "right" },
  ]);
  // Left is 33% (> 15%), so NOT a blindspot
  assert.equal(detectClusterBlindspot(contested), null);
});

test("normalizePublisherName maps raw domains and slugs into clean editorial titles", () => {
  assert.equal(normalizePublisherName("nytimes.com"), "The New York Times");
  assert.equal(normalizePublisherName("www.bbc.co.uk"), "BBC News");
  assert.equal(normalizePublisherName("letemoin.press"), "Le Témoin");
  assert.equal(normalizePublisherName("reuters.com"), "Reuters");
  assert.equal(normalizePublisherName("scientificamerican.com"), "Scientific American");
  assert.equal(normalizePublisherName("csmonitor.com"), "Christian Science Monitor");
  assert.equal(normalizePublisherName("theamericanconservative.com"), "The American Conservative");
  assert.equal(normalizePublisherName("abc.net.au"), "ABC News Australia");
  assert.equal(normalizePublisherName("al jazeera en"), "Al Jazeera");
  assert.equal(normalizePublisherName(""), "Independent Wire");
});

test("isPromotionalHeadline rejects affiliate shopping spam while preserving real journalism", () => {
  assert.equal(isPromotionalHeadline("Save $320 on De'Longhi's espresso machine today"), true);
  assert.equal(isPromotionalHeadline("Best Amazon Deals for Black Friday 2026"), true);
  assert.equal(isPromotionalHeadline("European Central Bank Holds Rates Steady Amid Energy Debate"), false);
});

test("validateSafeExternalUrl blocks SSRF vectors and allows public HTTPS news URLs", () => {
  assert.equal(validateSafeExternalUrl("https://www.reuters.com/world/story").safe, true);
  assert.equal(validateSafeExternalUrl("http://localhost:3000/api/admin").safe, false);
  assert.equal(validateSafeExternalUrl("http://127.0.0.1/secret").safe, false);
  assert.equal(validateSafeExternalUrl("http://169.254.169.254/latest/meta-data").safe, false);
  assert.equal(validateSafeExternalUrl("http://10.0.0.5/internal").safe, false);
  assert.equal(validateSafeExternalUrl("http://192.168.1.1/router").safe, false);
  assert.equal(validateSafeExternalUrl("http://[::1]:8080/").safe, false);
  assert.equal(validateSafeExternalUrl("file:///etc/passwd").safe, false);
  assert.equal(validateSafeExternalUrl("https://user:pass@example.com/path").safe, false);
});

test("sanitizeEditorialHtml strips XSS payloads while keeping semantic editorial markup", () => {
  const dirty =
    '<p>Lead paragraph.</p><script>alert(1)</script><img src="x" onerror="alert(2)" /><a href="javascript:alert(3)">bad</a><blockquote class="q">Verified quote</blockquote>';
  const clean = sanitizeEditorialHtml(dirty);
  assert.equal(clean.includes("<script"), false);
  assert.equal(clean.includes("onerror"), false);
  assert.equal(clean.includes("javascript:"), false);
  assert.equal(clean.includes("<p>Lead paragraph.</p>"), true);
  assert.equal(clean.includes("<blockquote"), true);
  assert.equal(clean.includes("Verified quote</blockquote>"), true);
});

test("estimateReadingMinutes and calculateMediaDietScore produce bounded editorial metrics", () => {
  assert.equal(estimateReadingMinutes("short blurb"), 1);
  assert.equal(estimateReadingMinutes("word ".repeat(450)), 2);

  const empty = calculateMediaDietScore(0, 0, 0);
  assert.equal(empty.score, 0);

  const even = calculateMediaDietScore(10, 10, 10);
  assert.equal(even.score, 100);
  assert.equal(even.label, "Broadly Balanced");

  const oneSided = calculateMediaDietScore(10, 0, 0);
  assert.equal(oneSided.score, 25);
  assert.equal(oneSided.label, "Heavy Left Tilt");
});

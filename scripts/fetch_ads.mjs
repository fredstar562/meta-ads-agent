#!/usr/bin/env node
// Pull a business's ads from Meta's public Ad Library (no login, no API key).
//
//   node scripts/fetch_ads.mjs --page "Business name" [--country US] [--max 40]
//   node scripts/fetch_ads.mjs --page-id 123456789
//   node scripts/fetch_ads.mjs --url "https://www.facebook.com/ads/library/?...view_all_page_id=..."
//   node scripts/fetch_ads.mjs --keyword "roof replacement dallas"      (ads from any advertiser)
//
// Writes output/<name>-<country>-<date>.json and prints a short summary.
// It opens the same public page a person would, once, and scrolls it. Keep it to
// one advertiser at a time.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const opt = (name, fallback = null) => {
  const i = args.indexOf("--" + name);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : fallback;
};
const flag = (name) => args.includes("--" + name);

if (flag("help") || args.length === 0) {
  console.log(fs.readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").slice(1, 11).map((l) => l.replace(/^\/\/ ?/, "")).join("\n"));
  process.exit(0);
}

const country = (opt("country", "US") || "US").toUpperCase();
const status = opt("status", "active"); // active | all | inactive
const max = parseInt(opt("max", "40"), 10);
const headed = flag("headed");
const debug = flag("debug");
let pageName = opt("page");
let pageId = opt("page-id");
let fbPageUrl = null;
let numericSlug = null;
const keyword = opt("keyword");
const givenUrl = opt("url");

if (givenUrl) {
  try {
    const u = new URL(givenUrl);
    pageId = u.searchParams.get("view_all_page_id") || pageId;
    if (!pageId && !u.pathname.includes("/ads/library")) {
      fbPageUrl = givenUrl;
      const slug = u.searchParams.get("id") || decodeURIComponent(u.pathname.split("/").filter(Boolean).pop() || "");
      if (/^\d{6,}$/.test(slug)) numericSlug = slug;
      else pageName = pageName || slug.replace(/[-_.]+/g, " ").replace(/\s*\d{6,}$/, "").trim();
    }
  } catch {
    console.error("That --url is not a valid link.");
    process.exit(2);
  }
}
if (!pageName && !pageId && !keyword && !fbPageUrl) {
  console.error("Give one of --page, --page-id, --url or --keyword. Run with --help for examples.");
  process.exit(2);
}

let chromium;
try {
  ({ chromium } = await import("playwright"));
} catch {
  console.error("Playwright is not installed. In this folder run:\n  npm install && npx playwright install chromium");
  process.exit(3);
}

const libraryUrl = (p) => "https://www.facebook.com/ads/library/?" + new URLSearchParams({ active_status: status, ad_type: "all", country, media_type: "all", ...p }).toString();

// ---- reading ads out of whatever JSON the page loads ----
const ads = new Map();
const text = (v) => (typeof v === "string" ? v : v && typeof v.text === "string" ? v.text : "");
const clean = (s) => text(s).replace(/\s+\n/g, "\n").trim();
const isTemplate = (s) => /\{\{.+\}\}/.test(s || "");

function toAd(node) {
  const s = node.snapshot || {};
  const cards = Array.isArray(s.cards) ? s.cards : [];
  const first = cards[0] || {};
  const pick = (k) => {
    const v = clean(s[k]);
    return v && !isTemplate(v) ? v : clean(first[k]);
  };
  const started = node.start_date ? new Date(node.start_date * 1000) : null;
  const ended = node.end_date ? new Date(node.end_date * 1000) : null;
  const active = node.is_active !== false;
  const days = started ? Math.max(1, Math.round(((active ? Date.now() : (ended || new Date()).getTime()) - started.getTime()) / 86400000)) : null;
  const images = [...(s.images || []), ...cards].map((i) => i.original_image_url || i.resized_image_url).filter(Boolean);
  const videos = [...(s.videos || []), ...cards].map((v) => v.video_hd_url || v.video_sd_url).filter(Boolean);
  const thumbs = [...(s.videos || []), ...cards].map((v) => v.video_preview_image_url).filter(Boolean);
  const fmt = String(s.display_format || "").toLowerCase() || (videos.length ? "video" : cards.length > 1 ? "carousel" : images.length ? "image" : "text");
  return {
    id: String(node.ad_archive_id),
    library_url: "https://www.facebook.com/ads/library/?id=" + node.ad_archive_id,
    page_id: String(node.page_id || s.page_id || ""),
    page_name: node.page_name || s.page_name || "",
    page_url: s.page_profile_uri || "",
    active,
    started: started ? started.toISOString().slice(0, 10) : null,
    days_running: days,
    platforms: (node.publisher_platform || []).map((p) => String(p).toLowerCase()),
    format: fmt,
    variants: node.collation_count || 1,
    primary_text: pick("body"),
    headline: pick("title"),
    description: pick("link_description"),
    cta: pick("cta_text"),
    link_url: pick("link_url"),
    display_link: pick("caption"),
    cards: cards.length > 1 ? cards.map((c) => ({ headline: clean(c.title), text: clean(c.body), link_url: c.link_url || "" })).slice(0, 10) : [],
    images: [...new Set(images)].slice(0, 6),
    videos: [...new Set(videos)].slice(0, 3),
    video_thumbnails: [...new Set(thumbs)].slice(0, 3),
    page_likes: s.page_like_count ?? null,
    page_categories: s.page_categories || [],
  };
}
let rawSample = null;
function walk(node, depth = 0) {
  if (!node || typeof node !== "object" || depth > 60) return;
  if (Array.isArray(node)) return node.forEach((n) => walk(n, depth + 1));
  if (node.ad_archive_id && node.snapshot) {
    if (!rawSample) rawSample = node;
    if (!ads.has(String(node.ad_archive_id))) ads.set(String(node.ad_archive_id), toAd(node));
    return;
  }
  for (const k in node) walk(node[k], depth + 1);
}
function parseMaybeJson(body) {
  for (const line of body.split("\n")) {
    const t = line.trim();
    if (!t || (t[0] !== "{" && t[0] !== "[")) continue;
    try { walk(JSON.parse(t)); } catch {}
  }
}

const browser = await chromium.launch({ headless: !headed });
const context = await browser.newContext({ locale: "en-US", viewport: { width: 1400, height: 1000 } });
const page = await context.newPage();
page.on("response", async (r) => {
  if (!r.url().includes("/api/graphql")) return;
  try { parseMaybeJson(await r.text()); } catch {}
});

async function load(url, want) {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(3500);
  for (const label of ["Allow all cookies", "Decline optional cookies", "Only allow essential cookies"]) {
    const b = page.getByRole("button", { name: label }).first();
    if (await b.isVisible().catch(() => false)) { await b.click().catch(() => {}); await page.waitForTimeout(1500); break; }
  }
  // the first batch is embedded in the page itself
  const blobs = await page.$$eval('script[type="application/json"]', (els) => els.map((e) => e.textContent || ""));
  for (const b of blobs) if (b.includes("ad_archive_id")) { try { walk(JSON.parse(b)); } catch {} }
  let still = 0, last = ads.size;
  while (ads.size < want && still < 4) {
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(2200);
    if (ads.size === last) still++; else { still = 0; last = ads.size; }
  }
}

const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
let candidates = [];
try {
  if (!pageId && fbPageUrl) {
    // a Facebook page link: read the page id out of the public page, when Meta shows it without a login
    try {
      await page.goto(fbPageUrl, { waitUntil: "domcontentloaded", timeout: 45000 });
      await page.waitForTimeout(2500);
      const html = await page.content();
      const m = html.match(/"associated_page_id":"(\d+)"/) || html.match(/"delegate_page_id":"(\d+)"/) || html.match(/"pageID":"(\d+)"/);
      if (m) pageId = m[1];
    } catch {}
    if (!pageId && numericSlug) pageId = numericSlug;
  }
  if (!pageId && pageName) {
    // find the advertiser: search its name, then see which pages come back
    await load(libraryUrl({ q: pageName, search_type: "keyword_unordered" }), 30);
    const byPage = new Map();
    for (const a of ads.values()) {
      const p = byPage.get(a.page_id) || { page_id: a.page_id, page_name: a.page_name, ads: 0 };
      p.ads++; byPage.set(a.page_id, p);
    }
    const want = norm(pageName);
    candidates = [...byPage.values()].map((p) => {
      const n = norm(p.page_name);
      const score = n === want ? 3 : n.includes(want) || want.includes(n) ? 2 : want.split(" ").filter((w) => w.length > 2 && n.includes(w)).length / Math.max(1, want.split(" ").length);
      return { ...p, score };
    }).sort((a, b) => b.score - a.score || b.ads - a.ads);
    const best = candidates[0];
    if (best && best.score >= 2 && !(candidates[1] && candidates[1].score === best.score && best.score < 3)) pageId = best.page_id;
    if (!pageId) {
      await browser.close();
      console.log(JSON.stringify({ ok: false, reason: candidates.length ? "ambiguous_page" : "no_ads_found", searched: pageName, country, candidates: candidates.slice(0, 8), hint: candidates.length ? "Re-run with --page-id <page_id> for the right one." : "No advertiser by that name has ads running in this country. Check the spelling, try --country, or pass the Facebook page link with --url." }, null, 2));
      process.exit(candidates.length ? 4 : 5);
    }
    ads.clear();
  }
  if (pageId) await load(libraryUrl({ view_all_page_id: pageId, search_type: "page" }), max);
  else await load(libraryUrl({ q: keyword, search_type: "keyword_unordered" }), max);
} finally {
  await browser.close();
}

let list = [...ads.values()];
if (pageId) list = list.filter((a) => a.page_id === String(pageId) || !a.page_id);
list.sort((a, b) => (b.days_running || 0) - (a.days_running || 0));
list = list.slice(0, max);

const tally = (key) => list.reduce((m, a) => { for (const v of [].concat(key(a) || [])) m[v] = (m[v] || 0) + 1; return m; }, {});
const summary = {
  ads: list.length,
  longest_running_days: list[0]?.days_running ?? null,
  started_last_14_days: list.filter((a) => a.days_running !== null && a.days_running <= 14).length,
  formats: tally((a) => a.format),
  ctas: tally((a) => a.cta),
  platforms: tally((a) => a.platforms),
  landing_pages: Object.keys(tally((a) => (a.link_url || "").split("?")[0])).filter(Boolean).slice(0, 8),
  distinct_primary_texts: new Set(list.map((a) => a.primary_text.slice(0, 80))).size,
};
const name = list[0]?.page_name || pageName || keyword || String(pageId);
const outDir = path.join(process.cwd(), "output");
fs.mkdirSync(outDir, { recursive: true });
const file = opt("out", path.join(outDir, `${norm(name).replace(/ /g, "-") || "ads"}-${country}-${new Date().toISOString().slice(0, 10)}.json`));
fs.writeFileSync(file, JSON.stringify({ ok: true, advertiser: pageId ? { page_id: String(pageId), page_name: name, library_url: libraryUrl({ view_all_page_id: pageId, search_type: "page" }) } : null, keyword: keyword || null, country, status, fetched_at: new Date().toISOString(), summary, ads: list }, null, 2));
if (debug && rawSample) fs.writeFileSync(file.replace(/\.json$/, ".raw-sample.json"), JSON.stringify(rawSample, null, 2));
console.log(JSON.stringify({ ok: list.length > 0, file, advertiser: name, country, summary, hint: list.length ? undefined : "The page loaded but no ads came back. They may have none running in this country (try --status all or another --country), or run again with --headed to watch the page." }, null, 2));
process.exit(list.length ? 0 : 5);

/**
 * MockCompass Static SEO / GEO Page Generator (v1.0.0)
 *
 * Generates 100% unique, crawlable, mobile-friendly static HTML pages (HTTP 200)
 * with JSON-LD structured data (BreadcrumbList, FAQPage, LearningResource/WebApplication),
 * canonical URLs, Open Graph/Twitter cards, internal links, sitemap.xml, and llms.txt.
 *
 * Privacy / Copyright safety:
 *   - Reads ONLY test metadata (titles, topics, question counts, question types) from
 *     src/data/seoTestCatalog.json. NEVER copies copyrighted passage bodies or answer keys.
 *   - Keeps honest independent-platform disclaimer on every page.
 *
 * Run: `node scripts/generate_seo_pages.mjs`
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const CATALOG_PATH = path.join(ROOT, 'src', 'data', 'seoTestCatalog.json');
const TODAY = '2027-01-01';
const BASE_URL = 'https://mockcompass.app';
const INDEXNOW_KEY = '7e3b91a4c2d84f6ea91d0c55b8e24713';

const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8'));

const TYPE_LABELS = {
  checkbox: 'Multiple Select',
  'input-answer': 'Short Answer',
  'input-diagram': 'Diagram Labelling',
  'input-flowchart': 'Flow-chart Completion',
  'input-form': 'Form Completion',
  'input-note': 'Note Completion',
  'input-sentence': 'Sentence Completion',
  'input-summary': 'Summary Completion',
  'input-table': 'Table Completion',
  'option-abc': 'Multiple Choice',
  'option-true-false': 'True / False / Not Given',
  'option-yes-no': 'Yes / No / Not Given',
  'select-ending-given-list': 'Matching Sentence Endings',
  'select-flowchart-given-list': 'Flow-chart (Word Bank)',
  'select-given-diagram': 'Map / Diagram Matching',
  'select-given-list': 'Matching Features',
  'select-section': 'Matching Headings / Sections',
  'select-section-given-list': 'Matching Headings',
  'select-summary-given-list': 'Summary (Word Bank)',
};

const TYPE_TIPS = {
  'option-true-false': 'Watch qualifiers like "only", "all", or "never". Contradiction = FALSE; missing evidence = NOT GIVEN.',
  'option-yes-no': 'Focus on the writer’s opinion or claim rather than neutral facts. Do not write TRUE when asked for YES.',
  'select-section': 'Paragraphs appear out of order for Matching Information — scan synonyms across the whole passage.',
  'select-section-given-list': 'Read each paragraph’s opening, pivot ("however/yet"), and closing line to capture the whole main idea.',
  'select-summary-given-list': 'Check grammar fit (noun/verb/adjective) before picking from the word bank, then verify meaning.',
  'input-summary': 'Answers usually follow passage order; obey the exact word limit and copy spellings straight from the text.',
  'input-sentence': 'Underline the grammar clue around the blank so your copied words fit seamlessly into the sentence.',
  'input-note': 'Scan subheadings and dates first — note completion usually clusters in one tight section of the passage.',
  'input-table': 'Compare row and column headers carefully so numbers, names, and categories stay aligned.',
  'input-flowchart': 'Follow sequence connectors (then, once, subsequently) to locate each stage in order.',
  'input-diagram': 'Match structural labels and spatial clues (above, adjacent to, outer layer) inside the descriptive paragraph.',
  'input-answer': 'Read the exact question word (who/when/where/how many) and trim extra filler words.',
  'option-abc': 'Eliminate options that repeat a keyword from the passage with a reversed or exaggerated meaning.',
  checkbox: 'Verify every chosen option independently — distractors often mention one detail accurately but alter the condition.',
  'select-given-list': 'Circle every proper name or year in the passage first, then match paraphrased claims around each mention.',
  'select-ending-given-list': 'Check grammar agreement between stem and ending first to cut the pool in half immediately.',
  'select-flowchart-given-list': 'Use both stage order and grammatical form to narrow word-bank options quickly.',
};

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const TRAILING_STOP = /\s+(?:of|an|a|the|in|on|at|to|for|and|or|by|with|from|as|is|into|about|vs\.?|per|who|how|when|where|why)$/i;
function truncWord(s, max) {
  const clean = String(s ?? '').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const idx = cut.lastIndexOf(' ');
  let out = (idx > Math.floor(max * 0.45) ? cut.slice(0, idx) : cut).replace(/[,:;—–\-/]+$/, '').trim();
  while (TRAILING_STOP.test(out) && out.length > 10) {
    out = out.replace(TRAILING_STOP, '').replace(/[,:;—–\-/]+$/, '').trim();
  }
  return out;
}

function smartPassageTitle(pTitle, max) {
  const clean = String(pTitle ?? '').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  // Preserve distinctive subject after a colon when the lead-in is generic (e.g., "Preface to '...'")
  const colonIdx = clean.indexOf(':');
  if (colonIdx > 8 && colonIdx < clean.length - 12) {
    const head = clean.slice(0, colonIdx).trim();
    if (head.length <= max && head.length >= 16) return head;
  }
  return truncWord(clean, max);
}

function buildTestDesc(s, t, rTitles, lTotalQ, w1, sp2) {
  const cleanFirst = rTitles[0] && !rTitles[0].startsWith('Academic Reading Passage ') ? truncWord(rTitles[0], 42) : '';
  const base = cleanFirst
    ? `Free IELTS Series ${s} Test ${t}: "${cleanFirst}" + 2 passages, ${lTotalQ} Listening Qs, Writing & Speaking.`
    : `Free Academic IELTS Series ${s} Test ${t} with 3 Reading passages, ${lTotalQ} Listening Qs, Writing Tasks 1–2 & Speaking cue card.`;
  if (base.length <= 154) return base;
  const fallback = `Free Academic IELTS Series ${s} Test ${t}: 3 Reading passages, ${lTotalQ} Listening Qs, Writing Tasks 1–2, and Speaking Part 1–3.`;
  return fallback.length <= 154 ? fallback : truncWord(fallback, 150) + '.';
}

function buildPassageDesc(pTitle, s, t, pNum, qCount, typeNames) {
  const fullPrefix = `Practice "${pTitle}" (S${s} T${t} P${pNum}, ${qCount} Qs`;
  const tail = `) free in Split View on MockCompass.`;
  // Prefer full passage title inside the 154-char budget, adding complete question types while they fit
  if (fullPrefix.length + tail.length <= 154) {
    const picked = [];
    for (const name of typeNames) {
      const cand = `${fullPrefix}: ${[...picked, name].join(', ')}${tail}`;
      if (cand.length <= 154) picked.push(name);
      else break;
    }
    return picked.length > 0
      ? `${fullPrefix}: ${picked.join(', ')}${tail}`
      : `${fullPrefix}${tail}`;
  }
  const shortTitle = truncWord(pTitle, Math.max(40, 154 - (`Practice "" (S${s} T${t} P${pNum}, ${qCount} Qs)${tail.slice(1)}`).length));
  return `Practice "${shortTitle}" (S${s} T${t} P${pNum}, ${qCount} Qs)${tail.slice(1)}`;
}

function safeReadingTitle(raw, s, t, pNum) {
  const clean = String(raw ?? '').replace(/\s+/g, ' ').trim();
  if (!clean || !/[A-Za-z0-9]{2,}/.test(clean)) {
    return `Academic Reading Passage ${pNum} (Series ${s} Test ${t})`;
  }
  return clean;
}

function writePage(relPath, html) {
  const full = path.join(PUBLIC_DIR, relPath, 'index.html');
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, html, 'utf8');
}

const SHARED_CSS = `
:root { color-scheme: light; --bg: #fff9f3; --surface: #ffffff; --text: #0f172a; --muted: #475569; --brand: #0284c7; --teal: #0d9488; --amber: #b45309; --green: #168053; --purple: #6d28d9; --border: #e2e8f0; }
* { box-sizing: border-box; }
html { overflow-x: clip; overscroll-behavior-x: none; touch-action: manipulation; -webkit-text-size-adjust: 100%; text-size-adjust: 100%; }
body { margin: 0; font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; background: var(--bg); color: var(--text); line-height: 1.65; overflow-wrap: break-word; overflow-x: clip; overscroll-behavior-x: none; touch-action: manipulation; max-width: 100%; }
img, svg, video { max-width: 100%; }
header, nav, .cta-row { touch-action: pan-y manipulation; }
@media (max-width: 767px), (pointer: coarse) { input:not([type="range"]):not([type="checkbox"]):not([type="radio"]), select, textarea { font-size: 16px !important; } }
h1, h2, h3 { text-wrap: balance; }
header { background: rgba(255,255,255,0.94); border-bottom: 1px solid var(--border); position: sticky; top: 0; z-index: 20; backdrop-filter: blur(8px); }
.wrap { max-width: 960px; margin: 0 auto; padding: 0 18px; }
.nav { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 58px; flex-wrap: wrap; padding: 8px 0; }
.brand { font-weight: 800; color: var(--text); text-decoration: none; display: inline-flex; align-items: center; gap: 9px; font-size: 16px; }
.brand img { width: 30px; height: 30px; border-radius: 8px; }
nav { display: flex; gap: 12px; flex-wrap: wrap; font-size: 13.5px; font-weight: 700; }
nav a { color: var(--muted); text-decoration: none; display: inline-flex; align-items: center; min-height: 34px; padding: 2px 8px; border-radius: 999px; background: #f8fafc; border: 1px solid #e2e8f0; }
nav a:hover { color: var(--brand); border-color: var(--brand); }
.crumbs { font-size: 12.5px; color: var(--muted); margin: 18px 0 8px; display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.crumbs a { color: var(--brand); text-decoration: none; font-weight: 600; }
main { padding: 8px 0 56px; }
.badge { display: inline-block; background: #e0f2fe; color: #0369a1; border: 1px solid #bae6fd; font-size: 11.5px; font-weight: 800; text-transform: uppercase; letter-spacing: .04em; padding: 4px 11px; border-radius: 999px; }
h1 { font-size: clamp(26px, 4.5vw, 40px); line-height: 1.18; margin: 12px 0 14px; letter-spacing: -0.02em; }
h2 { margin: 0 0 10px; font-size: 20px; letter-spacing: -0.01em; }
h3 { margin: 12px 0 6px; font-size: 16px; }
.lead { font-size: 17px; color: #334155; margin: 0 0 20px; }
.cta-row { display: flex; flex-wrap: wrap; gap: 10px; margin: 14px 0 20px; }
.cta { display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-height: 44px; background: var(--brand); color: #fff; text-decoration: none; font-weight: 800; font-size: 14px; padding: 10px 18px; border-radius: 12px; box-shadow: 0 4px 12px rgba(2,132,199,.16); }
.cta.green { background: var(--green); }
.cta.amber { background: var(--amber); }
.cta.purple { background: var(--purple); }
.cta.ghost { background: #fff; color: var(--text); border: 1px solid var(--border); box-shadow: none; }
.cta:hover { opacity: .92; }
.card { background: var(--surface); border: 1px solid var(--border); border-radius: 16px; padding: 20px 22px; margin-top: 18px; }
.grid { display: grid; gap: 14px; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); }
.grid-2 { display: grid; gap: 14px; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); }
.tile { display: block; background: var(--surface); border: 1px solid var(--border); border-radius: 14px; padding: 16px 18px; text-decoration: none; color: var(--text); transition: border-color .15s; }
.tile:hover { border-color: var(--brand); }
.tile strong { display: block; font-size: 15.5px; margin-bottom: 4px; color: var(--text); }
.tile span { font-size: 13px; color: var(--muted); display: block; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
.chip { font-size: 11.5px; font-weight: 700; padding: 3px 9px; border-radius: 999px; background: #f1f5f9; color: #334155; border: 1px solid #e2e8f0; }
.list { list-style: none; padding: 0; margin: 10px 0 0; }
.list li { padding: 10px 0; border-top: 1px solid #f1f5f9; font-size: 14.5px; }
.list li:first-child { border-top: none; padding-top: 0; }
.table-wrapper { width: 100%; overflow-x: auto; -webkit-overflow-scrolling: touch; overscroll-behavior-x: contain; margin-top: 10px; }
table { width: 100%; border-collapse: collapse; margin-top: 0; font-size: 14px; }
th, td { border: 1px solid var(--border); padding: 9px 11px; text-align: left; }
th { background: #f8fafc; font-weight: 800; }
tr:nth-child(even) td { background: #fcfcfd; }
input[type="search"], input[type="number"], input[type="date"], select, textarea { width: 100%; max-width: 440px; min-height: 42px; padding: 10px 12px; border: 1px solid #cbd5e1; border-radius: 10px; font-size: 14.5px; background: #fff; color: var(--text); font-family: inherit; }
textarea { max-width: 100%; min-height: 110px; resize: vertical; line-height: 1.55; }
button.cta { border: none; cursor: pointer; font-family: inherit; }
.stat-row { display: grid; gap: 10px; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); margin-top: 12px; }
.stat-box { background: #f8fafc; border: 1px solid var(--border); border-radius: 12px; padding: 12px 14px; }
.stat-box strong { display: block; font-size: 20px; color: var(--text); line-height: 1.2; }
.stat-box span { font-size: 12px; color: var(--muted); font-weight: 700; text-transform: uppercase; letter-spacing: .03em; }
.type-prompt { background: #f8fafc; border: 1px solid var(--border); border-radius: 12px; padding: 14px 16px; font-size: 15px; line-height: 1.65; color: #1e293b; margin: 10px 0 12px; user-select: none; }
.warn-box { background: #fffbeb; border: 1px solid #fcd34d; border-radius: 12px; padding: 12px 15px; font-size: 13.5px; color: #78350f; margin-top: 12px; }
.calc-grid { display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); margin-top: 12px; }
.calc-out { margin-top: 14px; padding: 14px 16px; border-radius: 12px; background: #e0f2fe; border: 1px solid #7dd3fc; font-weight: 800; font-size: 18px; color: #0c4a6e; }
details { border-top: 1px solid var(--border); padding: 11px 0; }
details:first-of-type { border-top: none; padding-top: 4px; }
summary { font-weight: 700; cursor: pointer; color: var(--text); }
details p { margin: 8px 0 0; font-size: 14.5px; color: #334155; }
p { margin: 0 0 11px; color: #334155; }
p:last-child { margin-bottom: 0; }
.pager { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-top: 22px; }
footer { border-top: 1px solid var(--border); padding: 24px 0 max(42px, env(safe-area-inset-bottom, 0px)); font-size: 13px; color: var(--muted); }
footer a { color: var(--brand); text-decoration: none; margin-right: 12px; font-weight: 600; display: inline-block; margin-bottom: 4px; }
.hub-links { margin-top: 22px; padding: 18px 20px; background: #f8fafc; border: 1px solid var(--border); border-radius: 14px; font-size: 13.5px; }
.hub-links a { color: var(--brand); text-decoration: none; font-weight: 700; margin-right: 12px; display: inline-block; margin-bottom: 4px; }
.check-row { display: flex; gap: 10px; align-items: flex-start; padding: 9px 0; border-top: 1px solid #f1f5f9; }
.check-row:first-child { border-top: none; }
.check-row input[type="checkbox"] { width: 18px; height: 18px; margin-top: 3px; accent-color: var(--teal); flex-shrink: 0; }
@media (max-width: 520px) {
  .wrap { padding: 0 14px; }
  .card { padding: 16px; border-radius: 14px; }
  .hub-links { padding: 14px 16px; }
  nav { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; width: 100%; font-size: 12.5px; }
  nav a { justify-content: center; text-align: center; padding: 4px 6px; white-space: nowrap; }
  .lead { font-size: 15.5px; }
  th, td { padding: 8px 9px; font-size: 13px; }
  .grid, .grid-2 { grid-template-columns: minmax(0, 1fr); }
  .cta-row .cta { flex: 1 1 auto; }
}
`;

function renderLayout({
  title,
  description,
  canonicalPath,
  ogType = 'article',
  badge,
  h1,
  lead,
  breadcrumbs,
  faqs = [],
  extraJsonLd = [],
  bodyHtml,
}) {
  const canonical = `${BASE_URL}${canonicalPath}`;
  const jsonLd = [];
  if (breadcrumbs && breadcrumbs.length > 0) {
    jsonLd.push({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: breadcrumbs.map((b, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: b.name,
        item: `${BASE_URL}${b.path}`,
      })),
    });
  }
  if (faqs.length > 0) {
    jsonLd.push({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faqs.map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a },
      })),
    });
  }
  jsonLd.push(...extraJsonLd);

  const crumbHtml = breadcrumbs
    ? `<div class="crumbs">${breadcrumbs
        .map((b, i) =>
          i < breadcrumbs.length - 1
            ? `<a href="${b.path}">${esc(b.name)}</a><span>/</span>`
            : `<span>${esc(b.name)}</span>`
        )
        .join('')}</div>`
    : '';

  const faqHtml =
    faqs.length > 0
      ? `<section class="card"><h2>Frequently Asked Questions</h2>${faqs
          .map((f) => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`)
          .join('')}</section>`
      : '';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1" />
  <link rel="canonical" href="${esc(canonical)}" />
  <link rel="icon" href="/favicon.ico" sizes="48x48" />
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <link rel="icon" type="image/png" sizes="48x48" href="/favicon-48x48.png" />
  <link rel="icon" type="image/png" sizes="96x96" href="/favicon-96x96.png" />
  <link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png" />
  <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
  <link rel="manifest" href="/site.webmanifest" />
  <meta name="theme-color" content="#0284c7" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:url" content="${esc(canonical)}" />
  <meta property="og:type" content="${ogType}" />
  <meta property="og:site_name" content="MockCompass" />
  <meta property="og:locale" content="en_US" />
  <meta property="og:image" content="${BASE_URL}/og-image.png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${esc(title)}" />
  <meta name="twitter:description" content="${esc(description)}" />
  <meta name="twitter:image" content="${BASE_URL}/og-image.png" />
  ${jsonLd.map((obj) => `<script type="application/ld+json">${JSON.stringify(obj)}</script>`).join('\n  ')}
  <style>${SHARED_CSS}</style>
</head>
<body>
  <header>
    <div class="wrap nav">
      <a class="brand" href="/"><img src="/favicon.svg" alt="MockCompass logo" width="30" height="30" /><span>MockCompass</span></a>
      <nav aria-label="Primary">
        <a href="/ielts-tests/">84 Tests</a>
        <a href="/ielts-listening-practice/">Listening</a>
        <a href="/ielts-reading-practice/">Reading</a>
        <a href="/ielts-writing-practice/">Writing</a>
        <a href="/ielts-speaking-practice/">Speaking</a>
        <a href="/ielts-band-calculator/">Calculator</a>
      </nav>
    </div>
  </header>
  <main class="wrap">
    ${crumbHtml}
    ${badge ? `<span class="badge">${esc(badge)}</span>` : ''}
    <h1>${esc(h1)}</h1>
    <p class="lead">${esc(lead)}</p>
    ${bodyHtml
      .replace(/<table\b/g, '<div class="table-wrapper" tabindex="0" role="region" aria-label="Scrollable table"><table')
      .replace(/<\/table>/g, '</table></div>')
      .replace(/<a\b([^>]*href="\/\?view=[^"]*"[^>]*)>/g, (m, attrs) =>
        /rel="/i.test(attrs) ? m : `<a${attrs} rel="nofollow">`
      )}
    ${faqHtml}
    <div class="cta-row" style="margin:10px 0 0;">
      <a class="cta" style="padding:7px 13px;min-height:36px;font-size:12.5px;" href="/ielts-band-calculator/">Band Calculator</a>
      <a class="cta green" style="padding:7px 13px;min-height:36px;font-size:12.5px;" href="/ielts-typing-speed-test/">Typing Speed Test</a>
      <a class="cta amber" style="padding:7px 13px;min-height:36px;font-size:12.5px;" href="/ielts-writing-checker-free/">Writing Checker</a>
      <a class="cta purple" style="padding:7px 13px;min-height:36px;font-size:12.5px;" href="/ielts-to-clb-calculator/">CLB Converter</a>
    </div>
    <div class="hub-links">
      <strong>Explore MockCompass:</strong><br />
      <a href="/ielts-tests/">All 84 Mock Tests (Series 1–21)</a>
      <a href="/ielts-mock-test-free/">Free Full Mock Test</a>
      <a href="/ielts-online-tests-alternative/">IOT &amp; Jumpinto Alternative</a>
      <a href="/ielts-sample-paper/">Sample &amp; Past Papers</a>
      <a href="/ielts-books-interactive-guide/">Books &amp; PDF Alternative</a>
      <a href="/ielts-practice-at-home/">Practice at Home</a>
      <a href="/computer-delivered-ielts-practice/">CD-IELTS Simulator</a>
      <a href="/ielts-typing-speed-test/">Typing Speed Test</a>
      <a href="/ielts-reading-true-false-not-given/">T/F/NG Guide</a>
      <a href="/ielts-reading-yes-no-not-given/">YNNG &amp; Summary Guide</a>
      <a href="/ielts-reading-matching-headings/">Matching Headings</a>
      <a href="/ielts-listening-map-labelling/">Listening Map Labelling</a>
      <a href="/ielts-listening-score-chart/">Listening Score Chart</a>
      <a href="/ielts-reading-score-chart/">Reading Score Chart</a>
      <a href="/ielts-writing-checker-free/">Free Writing Checker</a>
      <a href="/ielts-writing-task-1-academic-guide/">Writing Task 1 Guide</a>
      <a href="/ielts-writing-task-1-charts/">Task 1 Chart Types</a>
      <a href="/ielts-writing-task-2-essay-types/">Writing Task 2 Guide</a>
      <a href="/ielts-speaking-simulator-free/">Speaking Simulator</a>
      <a href="/ielts-speaking-partner-guide/">Speaking Partner Guide</a>
      <a href="/ielts-speaking-part-2-cue-cards/">Speaking Cue Cards (84)</a>
      <a href="/ielts-speaking-score-band-descriptors/">Speaking Descriptors</a>
      <a href="/ielts-band-calculator/">Band Calculator</a>
      <a href="/ielts-to-clb-calculator/">IELTS to CLB</a>
      <a href="/ielts-to-cefr-converter/">IELTS to CEFR</a>
      <a href="/ielts-score-validity-calculator/">2-Year Expiry Calculator</a>
      <a href="/ielts-one-skill-retake-guide/">One Skill Retake Guide</a>
      <a href="/ielts-30-day-study-plan/">30-Day Study Plan</a>
    </div>
  </main>
  <footer>
    <div class="wrap">
      <p>
        <a href="/">Home</a>
        <a href="/ielts-tests/">All 84 Tests</a>
        <a href="/ielts-listening-practice/">Listening</a>
        <a href="/ielts-reading-practice/">Reading</a>
        <a href="/ielts-writing-practice/">Writing</a>
        <a href="/ielts-speaking-practice/">Speaking</a>
        <a href="/ielts-band-calculator/">Band Calculator</a>
        <a href="/ielts-to-clb-calculator/">CLB Converter</a>
        <a href="/about/">About</a>
        <a href="/privacy/">Privacy</a>
      </p>
      <p>Independent educational practice platform. Not affiliated with, endorsed by, or approved by the British Council, IDP IELTS, or Cambridge University Press &amp; Assessment.</p>
    </div>
  </footer>
</body>
</html>`;
}

// Track all URLs for sitemap.xml
const sitemapUrls = [
  { loc: '/', freq: 'daily', prio: '1.0' },
  { loc: '/ielts-listening-practice/', freq: 'weekly', prio: '0.9' },
  { loc: '/ielts-reading-practice/', freq: 'weekly', prio: '0.9' },
  { loc: '/ielts-writing-practice/', freq: 'weekly', prio: '0.9' },
  { loc: '/ielts-speaking-practice/', freq: 'weekly', prio: '0.9' },
  { loc: '/ielts-band-calculator/', freq: 'weekly', prio: '0.9' },
  { loc: '/about/', freq: 'monthly', prio: '0.5' },
  { loc: '/privacy/', freq: 'monthly', prio: '0.4' },
];
const addUrl = (loc, freq = 'weekly', prio = '0.8') => {
  sitemapUrls.push({ loc, freq, prio });
};

// ---------------------------------------------------------------------------
// 1. MASTER DIRECTORY: /ielts-tests/ (links to all 21 series & 84 tests)
// ---------------------------------------------------------------------------
const seriesCards = [];
for (let s = 1; s <= 21; s++) {
  const sTests = catalog.filter((r) => r.series === s);
  const sampleTitles = sTests
    .map((t) => t.reading?.[0]?.title)
    .filter(Boolean)
    .slice(0, 2)
    .join(' · ');
  seriesCards.push(`<a class="tile" href="/ielts-tests/series-${s}/"><strong>Series ${s} (Tests 1–4)</strong><span>${esc(sampleTitles || 'Listening, Reading, Writing & Speaking')}</span></a>`);
}

const searchableRows = catalog.map((r) => {
  const rTitles = (r.reading || []).map((p) => p.title).filter(Boolean);
  const wTitles = (r.writing || []).map((w) => w.title).filter(Boolean);
  const sCue = (r.speaking || []).find((p) => p.part === 2)?.title || '';
  const searchKey = [
    `series ${r.series} test ${r.test}`,
    `book ${r.series} test ${r.test}`,
    ...rTitles,
    ...wTitles,
    sCue,
    ...(r.listening || []).map((l) => l.title),
  ]
    .join(' ')
    .toLowerCase();
  return `<li data-q="${esc(searchKey)}"><a href="/ielts-tests/series-${r.series}/test-${r.test}/" style="color:var(--brand);font-weight:800;text-decoration:none;">Series ${r.series} · Test ${r.test}</a> — <span style="color:#334155;">${esc(rTitles.join(' · '))}</span>${sCue ? `<br /><small style="color:var(--muted);">Speaking Part 2: ${esc(sCue)}</small>` : ''}</li>`;
});

writePage(
  'ielts-tests',
  renderLayout({
    title: 'All 84 Academic IELTS Mock Tests (Series 1–21) | MockCompass',
    description:
      'Browse 84 free Academic IELTS tests (Series 1–21) across Listening, Reading, Writing & Speaking. Search by passage title, Writing prompt, or cue card.',
    canonicalPath: '/ielts-tests/',
    badge: 'Complete Index · 84 Full Tests',
    h1: 'All 84 Academic IELTS Practice Tests (Series 1–21)',
    lead:
      'Browse or search every test in MockCompass across 21 practice series — 336 Listening parts, 252 Reading passages, 168 Writing tasks, and 252 Speaking parts — free with zero ads.',
    breadcrumbs: [
      { name: 'MockCompass', path: '/' },
      { name: 'All 84 Tests', path: '/ielts-tests/' },
    ],
    faqs: [
      {
        q: 'How many full IELTS mock tests are available on MockCompass?',
        a: 'MockCompass includes 84 full Academic IELTS practice tests organized across Series 1 to 21 (4 tests per series), each covering Listening, Reading, Writing, and Speaking.',
      },
      {
        q: 'Can I practice a single passage or Speaking part without taking the whole test?',
        a: 'Yes. Open any test page below and launch Listening, Reading, Writing, or Speaking individually with automatic local and cloud progress saving.',
      },
    ],
    bodyHtml: `
      <div class="cta-row">
        <a class="cta" href="/?view=reading">Open Reading Library →</a>
        <a class="cta green" href="/?view=listening">Open Listening Library →</a>
        <a class="cta amber" href="/?view=writing">Open Writing Library →</a>
        <a class="cta purple" href="/?view=speaking">Open Speaking Library →</a>
      </div>
      <section class="card">
        <h2>Browse by Series (1–21)</h2>
        <div class="grid">${seriesCards.join('')}</div>
      </section>
      <section class="card">
        <h2>Search All 84 Tests by Topic or Passage Title</h2>
        <input id="mc-test-search" type="search" placeholder="Search e.g. globemakers, sugar, music, library…" aria-label="Search IELTS tests" />
        <p id="mc-test-count" style="font-size:12.5px;color:var(--muted);margin-top:8px;">Showing 84 of 84 tests</p>
        <ul class="list" id="mc-test-list">${searchableRows.join('')}</ul>
      </section>
      <script>
        (function(){
          var inp=document.getElementById('mc-test-search'), cnt=document.getElementById('mc-test-count');
          var items=Array.from(document.querySelectorAll('#mc-test-list li'));
          inp.addEventListener('input', function(){
            var q=inp.value.trim().toLowerCase(), vis=0;
            items.forEach(function(li){
              var ok=!q || li.dataset.q.indexOf(q)!==-1;
              li.style.display=ok?'':'none';
              if(ok) vis++;
            });
            cnt.textContent='Showing '+vis+' of '+items.length+' tests';
          });
        })();
      </script>`,
  })
);
addUrl('/ielts-tests/', 'weekly', '0.95');

// ---------------------------------------------------------------------------
// 2. 21 SERIES HUB PAGES: /ielts-tests/series-1/ .. series-21/
// ---------------------------------------------------------------------------
for (let s = 1; s <= 21; s++) {
  const sTests = catalog.filter((r) => r.series === s);
  const cards = sTests
    .map((r) => {
      const rTitles = (r.reading || []).map((p) => safeReadingTitle(p.title, s, r.test, p.part)).filter(Boolean);
      const lTitles = (r.listening || []).map((p) => p.title).filter(Boolean);
      const w1 = (r.writing || []).find((w) => w.task === 1)?.title || '';
      const w2 = (r.writing || []).find((w) => w.task === 2)?.title || '';
      const cue = (r.speaking || []).find((p) => p.part === 2)?.title || '';
      return `<article class="card">
        <h2><a href="/ielts-tests/series-${s}/test-${r.test}/" style="color:var(--text);text-decoration:none;">Academic IELTS Series ${s} · Test ${r.test}</a></h2>
        <p><strong>Reading passages:</strong> ${esc(rTitles.join(' · ') || '3 Academic Passages')}</p>
        <p><strong>Listening topics:</strong> ${esc(lTitles.join(' · ') || '4 Audio Parts')}</p>
        <p><strong>Writing:</strong> Task 1 — ${esc(w1 || 'Visual report')} | Task 2 — ${esc(w2 || 'Academic essay')}</p>
        <p><strong>Speaking Part 2 Cue Card:</strong> ${esc(cue || 'Timed cue card')}</p>
        <div class="cta-row">
          <a class="cta" href="/ielts-tests/series-${s}/test-${r.test}/">View Test Overview</a>
          <a class="cta ghost" href="/?view=reading&series=${s}&test=${r.test}">Launch Reading</a>
          <a class="cta ghost" href="/?view=listening&series=${s}&test=${r.test}">Launch Listening</a>
        </div>
      </article>`;
    })
    .join('');

  const prevLink = s > 1 ? `<a class="cta ghost" href="/ielts-tests/series-${s - 1}/">← Series ${s - 1}</a>` : '<span></span>';
  const nextLink = s < 21 ? `<a class="cta ghost" href="/ielts-tests/series-${s + 1}/">Series ${s + 1} →</a>` : '<span></span>';

  writePage(
    `ielts-tests/series-${s}`,
    renderLayout({
      title: `IELTS Series ${s} Practice Tests (1–4) | MockCompass`,
      description: `Free Academic IELTS Series ${s} mock tests (Tests 1–4) with Reading passages, Listening audio, Writing prompts, and Speaking cue cards.`,
      canonicalPath: `/ielts-tests/series-${s}/`,
      badge: `Series ${s} of 21 · 4 Full Tests`,
      h1: `Academic IELTS Series ${s} Practice Tests`,
      lead: `Complete breakdown and instant free launchers for all 4 tests in Academic IELTS Practice Series ${s} across Listening, Reading, Writing, and Speaking.`,
      breadcrumbs: [
        { name: 'MockCompass', path: '/' },
        { name: 'All 84 Tests', path: '/ielts-tests/' },
        { name: `Series ${s}`, path: `/ielts-tests/series-${s}/` },
      ],
      faqs: [
        {
          q: `What is included in Academic IELTS Series ${s}?`,
          a: `Series ${s} contains 4 full Academic practice tests (Tests 1–4), covering 16 Listening parts, 12 Reading passages, 8 Writing tasks, and 12 Speaking parts.`,
        },
      ],
      bodyHtml: `${cards}<div class="pager">${prevLink}${nextLink}</div>`,
    })
  );
  addUrl(`/ielts-tests/series-${s}/`, 'weekly', '0.85');
}

// ---------------------------------------------------------------------------
// 3. 84 FULL TEST PAGES: /ielts-tests/series-X/test-Y/
// ---------------------------------------------------------------------------
for (let idx = 0; idx < catalog.length; idx++) {
  const r = catalog[idx];
  const { series: s, test: t } = r;
  const rTitles = (r.reading || []).map((p) => safeReadingTitle(p.title, s, t, p.part)).filter(Boolean);
  const w1 = (r.writing || []).find((w) => w.task === 1)?.title || 'Task 1 Visual Report';
  const w2 = (r.writing || []).find((w) => w.task === 2)?.title || 'Task 2 Academic Essay';
  const sp1 = (r.speaking || []).find((p) => p.part === 1)?.title || 'Introduction & Interview';
  const sp2 = (r.speaking || []).find((p) => p.part === 2)?.title || 'Cue Card Long Turn';
  const sp3 = (r.speaking || []).find((p) => p.part === 3)?.title || 'Two-way Discussion';

  const rTotalQ = (r.reading || []).reduce((acc, p) => acc + (p.questions || 0), 0) || 40;
  const lTotalQ = (r.listening || []).reduce((acc, p) => acc + (p.questions || 0), 0) || 40;
  const qTypeChips = Array.from(
    new Set([...(r.reading || []), ...(r.listening || [])].flatMap((p) => p.types || []))
  )
    .map((tp) => `<span class="chip">${esc(TYPE_LABELS[tp] || tp)}</span>`)
    .join('');

  const desc = buildTestDesc(s, t, rTitles, lTotalQ, w1, sp2);

  const prevRec = idx > 0 ? catalog[idx - 1] : null;
  const nextRec = idx < catalog.length - 1 ? catalog[idx + 1] : null;

  writePage(
    `ielts-tests/series-${s}/test-${t}`,
    renderLayout({
      title: `IELTS S${s} T${t}: ${rTitles[0] ? truncWord(rTitles[0], 31) : 'Full Mock Test'} | MockCompass`,
      description: desc,
      canonicalPath: `/ielts-tests/series-${s}/test-${t}/`,
      badge: `Series ${s} · Test ${t} · All 4 Skills`,
      h1: `Academic IELTS Series ${s} — Test ${t}`,
      lead: `Complete timed mock test covering Listening (${lTotalQ} questions), Reading (${rTotalQ} questions), Writing Tasks 1 & 2, and Speaking Parts 1–3. Practice free with synced audio, mobile Split View, saved reviews, and cloud progress sync.`,
      breadcrumbs: [
        { name: 'MockCompass', path: '/' },
        { name: 'All 84 Tests', path: '/ielts-tests/' },
        { name: `Series ${s}`, path: `/ielts-tests/series-${s}/` },
        { name: `Test ${t}`, path: `/ielts-tests/series-${s}/test-${t}/` },
      ],
      extraJsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'LearningResource',
          name: `Academic IELTS Series ${s} Test ${t}`,
          description: desc.slice(0, 158),
          url: `${BASE_URL}/ielts-tests/series-${s}/test-${t}/`,
          educationalUse: 'practice',
          learningResourceType: 'Practice Test',
          isAccessibleForFree: true,
          inLanguage: 'en',
          dateModified: TODAY,
          author: { '@type': 'Person', name: 'Shihab Miah' },
          provider: { '@type': 'EducationalOrganization', '@id': `${BASE_URL}/#organization`, name: 'MockCompass', url: `${BASE_URL}/` },
        },
      ],
      faqs: [
        {
          q: `What are the Reading passages in Series ${s} Test ${t}?`,
          a: rTitles.length
            ? `The 3 Reading passages are: ${rTitles.map((x, i) => `Passage ${i + 1}: "${x}"`).join(', ')}.`
            : `Series ${s} Test ${t} includes 3 timed Academic Reading passages.`,
        },
        {
          q: `What is the Speaking Part 2 cue card in Series ${s} Test ${t}?`,
          a: `Part 2 topic: "${sp2}" (with 1-minute preparation timer and 2-minute 15-second speaking timer).`,
        },
        {
          q: `What are the Writing topics in Series ${s} Test ${t}?`,
          a: `Task 1: "${w1}". Task 2: "${w2}".`,
        },
      ],
      bodyHtml: `
        <div class="cta-row">
          <a class="cta" href="/?view=listening&series=${s}&test=${t}"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"/></svg> Start Listening</a>
          <a class="cta green" href="/?view=reading&series=${s}&test=${t}"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg> Start Reading</a>
          <a class="cta amber" href="/?view=writing&series=${s}&test=${t}"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg> Start Writing</a>
          <a class="cta purple" href="/?view=speaking&series=${s}&test=${t}"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" x2="12" y1="19" y2="22"/></svg> Start Speaking</a>
        </div>
        <div class="grid-2">
          <section class="card">
            <h2>Reading (${rTotalQ} Questions · 60 min)</h2>
            <ul class="list">
              ${(r.reading || [])
                .map(
                  (p) =>
                    `<li><strong>Passage ${p.part}:</strong> <a href="/ielts-tests/series-${s}/test-${t}/reading-passage-${p.part}/" style="color:var(--text);font-weight:700;text-decoration:none;">${esc(safeReadingTitle(p.title, s, t, p.part))}</a> <small style="color:var(--muted);">(${p.questions} Qs)</small><br /><a href="/?view=reading&series=${s}&test=${t}&part=${p.part}" style="color:var(--green);font-size:12.5px;font-weight:700;text-decoration:none;">Open Split View →</a> · <a href="/ielts-tests/series-${s}/test-${t}/reading-passage-${p.part}/" style="color:var(--brand);font-size:12.5px;font-weight:600;text-decoration:none;">Passage Guide</a></li>`
                )
                .join('')}
            </ul>
          </section>
          <section class="card">
            <h2>Listening (${lTotalQ} Questions · ~30 min)</h2>
            <ul class="list">
              ${(r.listening || [])
                .map(
                  (p) =>
                    `<li><strong>Part ${p.part}:</strong> ${esc(p.title)} <small style="color:var(--muted);">(${p.questions} Qs)</small><br /><a href="/?view=listening&series=${s}&test=${t}&part=${p.part}" style="color:var(--brand);font-size:12.5px;font-weight:700;text-decoration:none;">Play Part ${p.part} →</a></li>`
                )
                .join('')}
            </ul>
          </section>
          <section class="card">
            <h2>Writing (2 Tasks · 60 min)</h2>
            <ul class="list">
              <li><strong>Task 1 (20 min · 150+ words):</strong> ${esc(w1)}<br /><a href="/?view=writing&series=${s}&test=${t}&task=1" style="color:var(--amber);font-size:12.5px;font-weight:700;text-decoration:none;">Open Task 1 Workspace →</a></li>
              <li><strong>Task 2 (40 min · 250+ words):</strong> ${esc(w2)}<br /><a href="/?view=writing&series=${s}&test=${t}&task=2" style="color:var(--amber);font-size:12.5px;font-weight:700;text-decoration:none;">Open Task 2 Workspace →</a></li>
            </ul>
          </section>
          <section class="card">
            <h2>Speaking (3 Parts · 11–14 min)</h2>
            <ul class="list">
              <li><strong>Part 1:</strong> ${esc(sp1)}</li>
              <li><strong>Part 2 (Cue Card):</strong> ${esc(sp2)}</li>
              <li><strong>Part 3:</strong> ${esc(sp3)}</li>
            </ul>
            <a class="cta purple" style="margin-top:12px;" href="/?view=speaking&series=${s}&test=${t}">Simulate Full Speaking Test →</a>
          </section>
        </div>
        ${qTypeChips ? `<section class="card"><h2>Question Types Practiced in This Test</h2><div class="chips">${qTypeChips}</div></section>` : ''}
        <div class="pager">
          ${prevRec ? `<a class="cta ghost" href="/ielts-tests/series-${prevRec.series}/test-${prevRec.test}/">← Series ${prevRec.series} Test ${prevRec.test}</a>` : '<span></span>'}
          ${nextRec ? `<a class="cta ghost" href="/ielts-tests/series-${nextRec.series}/test-${nextRec.test}/">Series ${nextRec.series} Test ${nextRec.test} →</a>` : '<span></span>'}
        </div>`,
    })
  );
  addUrl(`/ielts-tests/series-${s}/test-${t}/`, 'monthly', '0.75');
}

// ---------------------------------------------------------------------------
// 3B. 252 DEDICATED ACADEMIC READING PASSAGE HUB PAGES (METADATA-ONLY!)
//     URL: /ielts-tests/series-X/test-Y/reading-passage-Z/
//     Zero copyrighted passage bodies or answer keys.
// ---------------------------------------------------------------------------
const allReadingPassages = [];
for (const r of catalog) {
  for (const p of r.reading || []) {
    if (!p || !p.title) continue;
    allReadingPassages.push({
      series: r.series,
      test: r.test,
      part: p.part,
      title: safeReadingTitle(p.title, r.series, r.test, p.part),
      questions: p.questions || 13,
      types: p.types || [],
    });
  }
}

for (let i = 0; i < allReadingPassages.length; i++) {
  const rp = allReadingPassages[i];
  const { series: s, test: t, part: pNum, title: pTitle, questions: qCount, types: pTypes } = rp;
  const typeNames = pTypes.map((tp) => TYPE_LABELS[tp] || tp);
  const tipsHtml = pTypes.length
    ? pTypes
        .map(
          (tp) =>
            `<li><strong>${esc(TYPE_LABELS[tp] || tp)}:</strong> ${esc(
              TYPE_TIPS[tp] || 'Read question instructions closely, track synonyms, and budget ~90 seconds per tough item.'
            )}</li>`
        )
        .join('')
    : `<li><strong>General Pacing:</strong> Skim paragraph openings first, flag tricky items, and finish within 20 minutes.</li>`;

  const guideLinks = [];
  if (pTypes.includes('option-true-false')) guideLinks.push(`<a href="/ielts-reading-true-false-not-given/" style="color:var(--green);font-weight:700;">True / False / Not Given Guide →</a>`);
  if (pTypes.includes('option-yes-no') || pTypes.includes('select-section') || pTypes.includes('input-summary') || pTypes.includes('select-summary-given-list'))
    guideLinks.push(`<a href="/ielts-reading-yes-no-not-given/" style="color:var(--green);font-weight:700;">YNNG, Matching Info &amp; Summary Guide →</a>`);
  if (pTypes.includes('select-section-given-list')) guideLinks.push(`<a href="/ielts-reading-matching-headings/" style="color:var(--green);font-weight:700;">Matching Headings Method →</a>`);

  const pageTitle = pTitle.startsWith('Academic Reading Passage ')
    ? `IELTS S${s} T${t} Passage ${pNum} Practice | MockCompass`
    : pTitle.length <= 30
      ? `${pTitle} — IELTS Reading | MockCompass`
      : `${smartPassageTitle(pTitle, 46)} | MockCompass`;
  const pageDesc = buildPassageDesc(pTitle, s, t, pNum, qCount, typeNames);
  const canonPath = `/ielts-tests/series-${s}/test-${t}/reading-passage-${pNum}/`;
  const prevP = i > 0 ? allReadingPassages[i - 1] : null;
  const nextP = i < allReadingPassages.length - 1 ? allReadingPassages[i + 1] : null;
  const paceNote =
    pNum === 1
      ? 'Passage 1 is typically the most factual. Aim to finish in 16–18 minutes to save extra buffer for Passage 3.'
      : pNum === 2
        ? 'Passage 2 usually balances narrative and analysis. Keep a steady 19–20 minute pace and avoid rereading solved paragraphs.'
        : 'Passage 3 is often the densest text with inference/opinion items. Reserve 21–23 minutes if possible and flag tough choices.';

  writePage(
    `ielts-tests/series-${s}/test-${t}/reading-passage-${pNum}`,
    renderLayout({
      title: pageTitle,
      description: pageDesc,
      canonicalPath: canonPath,
      badge: `Reading Passage ${pNum} · Series ${s} Test ${t}`,
      h1: pTitle,
      lead: `Free interactive Academic IELTS Reading practice overview for Passage ${pNum} of Series ${s} Test ${t} (${qCount} questions). Launch straight into desktop or mobile Split View with highlighting, BN/HI/UR glossary lookups, and instant scoring — zero ads.`,
      breadcrumbs: [
        { name: 'MockCompass', path: '/' },
        { name: 'All 84 Tests', path: '/ielts-tests/' },
        { name: `Series ${s}`, path: `/ielts-tests/series-${s}/` },
        { name: `Test ${t}`, path: `/ielts-tests/series-${s}/test-${t}/` },
        { name: `Passage ${pNum}`, path: canonPath },
      ],
      extraJsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'LearningResource',
          name: `${pTitle} (IELTS Reading Series ${s} Test ${t} Passage ${pNum})`,
          description: pageDesc,
          url: `${BASE_URL}${canonPath}`,
          educationalUse: 'practice',
          learningResourceType: 'Reading Practice Passage',
          isAccessibleForFree: true,
          inLanguage: 'en',
          dateModified: TODAY,
          author: { '@type': 'Person', name: 'Shihab Miah' },
          provider: { '@type': 'EducationalOrganization', '@id': `${BASE_URL}/#organization`, name: 'MockCompass', url: `${BASE_URL}/` },
        },
      ],
      faqs: [
        {
          q: `How many questions are in "${pTitle}" (Series ${s} Test ${t}, Passage ${pNum})?`,
          a: `This passage contains ${qCount} Academic IELTS Reading questions${typeNames.length ? ` covering ${typeNames.join(', ')}` : ''}.`,
        },
        {
          q: `How long should I spend on Passage ${pNum}?`,
          a: paceNote,
        },
        {
          q: `Can I practice "${pTitle}" on my phone without scrolling up and down?`,
          a: `Yes. MockCompass includes a dedicated mobile 3-tab Split View (Passage | Split View | Questions) with a draggable divider so you read and answer together cleanly.`,
        },
      ],
      bodyHtml: `
        <div class="cta-row">
          <a class="cta green" href="/?view=reading&series=${s}&test=${t}&part=${pNum}"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg> Launch Split View Passage ${pNum} →</a>
          <a class="cta ghost" href="/ielts-tests/series-${s}/test-${t}/">Full Test ${t} Overview</a>
          <a class="cta ghost" href="/ielts-reading-score-chart/">Reading Score Chart</a>
        </div>
        <div class="stat-row">
          <div class="stat-box"><strong>${qCount}</strong><span>Questions</span></div>
          <div class="stat-box"><strong>Passage ${pNum}</strong><span>Of 3</span></div>
          <div class="stat-box"><strong>~${pNum === 1 ? '17' : pNum === 2 ? '20' : '23'} min</strong><span>Target Pace</span></div>
          <div class="stat-box"><strong>Free</strong><span>No Sign-Up</span></div>
        </div>
        <section class="card">
          <h2>Question-Type Breakdown &amp; Strategy Tips</h2>
          ${typeNames.length ? `<div class="chips" style="margin-bottom:12px;">${typeNames.map((n) => `<span class="chip">${esc(n)}</span>`).join('')}</div>` : ''}
          <ul class="list">${tipsHtml}</ul>
          ${guideLinks.length ? `<p style="margin-top:12px;font-size:13.5px;">${guideLinks.join(' · ')}</p>` : ''}
        </section>
        <section class="card">
          <h2>Timing &amp; CD-IELTS Study Note</h2>
          <p>${esc(paceNote)}</p>
          <p style="font-size:13px;color:var(--muted);">Note: This overview intentionally omits copyrighted passage text and answer keys. Launch the interactive workspace above to practice under timed conditions with highlighting, saved vocab cards, and instant post-submit review.</p>
        </section>
        <div class="pager">
          ${prevP ? `<a class="cta ghost" href="/ielts-tests/series-${prevP.series}/test-${prevP.test}/reading-passage-${prevP.part}/">← S${prevP.series} T${prevP.test} · P${prevP.part}</a>` : '<span></span>'}
          ${nextP ? `<a class="cta ghost" href="/ielts-tests/series-${nextP.series}/test-${nextP.test}/reading-passage-${nextP.part}/">S${nextP.series} T${nextP.test} · P${nextP.part} →</a>` : '<span></span>'}
        </div>`,
    })
  );
  addUrl(canonPath, 'monthly', '0.7');
}

// ---------------------------------------------------------------------------
// 4. 12 HIGH-INTENT PILLAR GUIDES & INTERACTIVE UTILITIES
// ---------------------------------------------------------------------------

// 4.1 Free Full Mock Test Hub (also absorbs natural head terms: free ielts test, ielts online, real mock, real exam test)
writePage(
  'ielts-mock-test-free',
  renderLayout({
    title: 'Free IELTS Mock Test Online (84 Tests) | MockCompass',
    description: 'Take a free IELTS test online with zero ads or signup. 84 full Academic mock exams with real timing, synced audio, and Split View Reading.',
    canonicalPath: '/ielts-mock-test-free/',
    badge: 'Free Full Mock Exam · 84 Tests',
    h1: 'Free Full Academic IELTS Mock Test Online',
    lead: 'Looking for a free IELTS test online that feels like a real mock exam without banner ads or paywalls? Practice all four Academic modules across 84 timed tests (Series 1–21) with instant Listening and Reading scoring, saved Writing reviews, and a live Speaking simulator.',
    breadcrumbs: [{ name: 'MockCompass', path: '/' }, { name: 'Free Full Mock Test', path: '/ielts-mock-test-free/' }],
    faqs: [
      { q: 'Are full IELTS mock tests on MockCompass really free without signing up?', a: 'Yes. You can launch any of the 84 Academic mock tests as a guest with zero ads and zero credit card required. Optional Google Sign-In simply backs up your band history, essays, notes, and vocabulary cards across devices.' },
      { q: 'How long is a complete Academic IELTS real exam simulation?', a: 'Plan for roughly 2 hours 45 minutes: Listening (~30 min), Reading (60 min), Writing (60 min), and Speaking (11–14 min). You can also take one passage or part at a time.' },
      { q: 'Are free online IELTS tests harder than the real exam?', a: 'Some third-party mock sites publish uncalibrated questions that feel noticeably harder than official papers. MockCompass structures timing, question types, and band conversion tables around standard Academic IELTS benchmarks — while staying honest that any practice score is an estimate, not an official examiner result.' },
      { q: 'Does a free online IELTS mock test give an official certificate?', a: 'No. Only the British Council, IDP IELTS, and Cambridge University Press & Assessment issue official IELTS Test Report Forms (TRFs). MockCompass gives practice band estimates to help you prepare.' },
      { q: 'Is MockCompass suitable for General Training IELTS?', a: 'MockCompass currently focuses exclusively on Academic IELTS across all 84 tests. Listening and Speaking share the same format with General Training, and the Band/CLB calculators support target planning, but Reading passages and Writing Task 1 are Academic.' },
    ],
    bodyHtml: `
      <div class="cta-row">
        <a class="cta" href="/ielts-tests/">Choose From 84 Mock Tests →</a>
        <a class="cta ghost" href="/ielts-online-tests-alternative/">Compare vs IOT &amp; Jumpinto</a>
        <a class="cta ghost" href="/ielts-band-calculator/">Open Band Calculator</a>
      </div>
      <section class="card"><h2>Official Exam Timing Breakdown</h2><table><thead><tr><th>Section</th><th>Time</th><th>Questions / Tasks</th><th>MockCompass Feature</th></tr></thead><tbody>
        <tr><td>Listening</td><td>~30 min</td><td>4 parts · 40 Qs</td><td>Synced click-to-seek transcript</td></tr>
        <tr><td>Reading</td><td>60 min</td><td>3 passages · 40 Qs</td><td>Desktop &amp; mobile Split View + highlights</td></tr>
        <tr><td>Writing</td><td>60 min</td><td>Task 1 (150w) &amp; Task 2 (250w)</td><td>Per-task timer + saved 4-criterion review</td></tr>
        <tr><td>Speaking</td><td>11–14 min</td><td>Parts 1, 2 &amp; 3</td><td>Sealed cue card + 1m prep + 2:15 timer</td></tr>
      </tbody></table></section>
      <section class="card"><h2>Popular Next Steps</h2><p><a href="/ielts-sample-paper/" style="color:var(--brand);font-weight:700;">Browse IELTS sample &amp; past-paper style tests →</a> · <a href="/ielts-books-interactive-guide/" style="color:var(--brand);font-weight:700;">Why interactive practice beats static PDF books →</a> · <a href="/ielts-practice-at-home/" style="color:var(--brand);font-weight:700;">How to practice IELTS at home free →</a></p></section>`,
  })
);
addUrl('/ielts-mock-test-free/', 'weekly', '0.9');

// 4.2 Computer-Delivered IELTS Practice
writePage(
  'computer-delivered-ielts-practice',
  renderLayout({
    title: 'Computer-Delivered IELTS Practice Online | MockCompass',
    description: 'Practice CD-IELTS online: resizable split panes, highlighting, Black-on-Yellow & Yellow-on-Black themes, word counter, and free Typing Speed Lab.',
    canonicalPath: '/computer-delivered-ielts-practice/',
    badge: 'CD-IELTS Simulator',
    h1: 'Computer-Delivered IELTS Practice Online',
    lead: 'Build speed and confidence on the computer-based IELTS interface before test day — complete with split-screen passages, official contrast themes, spellcheck OFF by default, and a built-in typing speed trainer.',
    breadcrumbs: [{ name: 'MockCompass', path: '/' }, { name: 'CD-IELTS Practice', path: '/computer-delivered-ielts-practice/' }],
    faqs: [
      { q: 'Does CD-IELTS have spellcheck during Writing?', a: 'No. Real computer-delivered IELTS turns spellcheck off. MockCompass defaults Spellcheck OFF to build realistic exam accuracy.' },
      { q: 'Can I practice high-contrast accessibility modes?', a: 'Yes. Switch anytime between Light, Dark, Black on Yellow, and Yellow on Black from the header settings menu.' },
    ],
    bodyHtml: `
      <div class="cta-row"><a class="cta" href="/?view=reading">Try CD-IELTS Reading Split View →</a><a class="cta amber" href="/?view=writing">Try Writing Workspace →</a></div>
      <section class="card"><h2>Real CD-IELTS Features Built Into MockCompass</h2><ul class="list">
        <li><strong>Resizable Split Panes:</strong> Drag the divider between passage and questions (desktop left/right, mobile top/bottom).</li>
        <li><strong>Highlighting &amp; Vocab Saving:</strong> Highlight passage clues in blue and double-click words to build flashcards.</li>
        <li><strong>Pinned Question Tracker:</strong> See only the current part's question boxes with flag markers and Tab navigation.</li>
        <li><strong>Exam-Grade Display Modes:</strong> Light, Dark, Black-on-Yellow, and Yellow-on-Black themes.</li>
      </ul></section>`,
  })
);
addUrl('/computer-delivered-ielts-practice/', 'weekly', '0.85');

// 4.3 Reading True / False / Not Given Guide
writePage(
  'ielts-reading-true-false-not-given',
  renderLayout({
    title: 'IELTS True / False / Not Given Strategy | MockCompass',
    description: 'Stop losing marks on True/False/Not Given. Learn a 3-step method to separate False from Not Given and practice real Academic Reading tests.',
    canonicalPath: '/ielts-reading-true-false-not-given/',
    badge: 'Reading Strategy Guide',
    h1: 'IELTS Reading: True / False / Not Given Strategy',
    lead: 'True/False/Not Given is the #1 mark-loser in Academic Reading. Use this crisp 3-step test to distinguish direct contradictions (FALSE) from missing information (NOT GIVEN).',
    breadcrumbs: [{ name: 'MockCompass', path: '/' }, { name: 'Reading Practice', path: '/ielts-reading-practice/' }, { name: 'True / False / Not Given', path: '/ielts-reading-true-false-not-given/' }],
    faqs: [
      { q: 'What is the difference between False and Not Given?', a: 'False means the passage directly contradicts the statement. Not Given means the passage neither confirms nor contradicts it — even if it feels logically likely.' },
      { q: 'Do True/False/Not Given answers appear in order?', a: 'Yes, almost always. Locate question 1 and 3 first to bracket the exact paragraph for question 2.' },
    ],
    bodyHtml: `
      <div class="cta-row"><a class="cta green" href="/?view=reading&series=21&test=4&part=1">Practice Real T/F/NG Passage →</a></div>
      <section class="card"><h2>The 3-Step Verification Test</h2><ul class="list">
        <li><strong>Step 1 — Circle Qualifiers:</strong> Watch for extreme words like <em>only, all, always, never, mostly, slightly</em>. One changed qualifier turns True into False.</li>
        <li><strong>Step 2 — Try Writing the Opposite:</strong> If the passage proves the exact opposite sentence, mark <strong>FALSE</strong>.</li>
        <li><strong>Step 3 — Refuse Outside Assumptions:</strong> If you cannot point to a sentence that confirms OR contradicts it, mark <strong>NOT GIVEN</strong> and move on within 90 seconds.</li>
      </ul></section>`,
  })
);
addUrl('/ielts-reading-true-false-not-given/', 'monthly', '0.8');

// 4.4 Reading Matching Headings Guide
writePage(
  'ielts-reading-matching-headings',
  renderLayout({
    title: 'IELTS Reading Matching Headings Method | MockCompass',
    description: 'Master IELTS Matching Headings without rereading passages three times. Spot main ideas vs keyword traps and practice free.',
    canonicalPath: '/ielts-reading-matching-headings/',
    badge: 'Reading Strategy Guide',
    h1: 'IELTS Reading: Matching Headings Method',
    lead: 'Matching Headings tests paragraph main ideas — not single keywords. Avoid word-matching traps by summarizing each paragraph in 5 words before glancing at the heading list.',
    breadcrumbs: [{ name: 'MockCompass', path: '/' }, { name: 'Reading Practice', path: '/ielts-reading-practice/' }, { name: 'Matching Headings', path: '/ielts-reading-matching-headings/' }],
    faqs: [
      { q: 'Should I do Matching Headings first or last?', a: 'Doing it first helps you build a mental map of every paragraph, making later True/False/Not Given and Summary questions much faster.' },
    ],
    bodyHtml: `
      <div class="cta-row"><a class="cta green" href="/?view=reading">Practice Matching Headings Free →</a></div>
      <section class="card"><h2>4 Rules That Boost Accuracy Fast</h2><ul class="list">
        <li><strong>Read First + Last + Pivot Sentences:</strong> Look closely after <em>however, although, yet, nevertheless</em> — writers often put the real thesis there.</li>
        <li><strong>Beware Keyword Mirrors:</strong> A heading repeating a rare noun from one minor sentence is usually a distractor.</li>
        <li><strong>Short Paragraphs First:</strong> Solve the easiest paragraphs first to shrink the remaining heading pool.</li>
        <li><strong>One Heading Covers the Whole Paragraph:</strong> If a heading only fits 15% of the paragraph, reject it.</li>
      </ul></section>`,
  })
);
addUrl('/ielts-reading-matching-headings/', 'monthly', '0.8');

// 4.5 Listening Score Chart
writePage(
  'ielts-listening-score-chart',
  renderLayout({
    title: 'IELTS Listening Band Score Chart (0–40) | MockCompass',
    description: 'Exact IELTS Listening raw score to band conversion table (out of 40) for both Academic and General Training exams, plus free practice tests and calculator.',
    canonicalPath: '/ielts-listening-score-chart/',
    badge: 'Official Score Table',
    h1: 'IELTS Listening Band Score Conversion Chart',
    lead: 'Convert your 40-question Listening raw score directly into your estimated IELTS band score (0.0–9.0). Academic and General Training share the same Listening scoring scale.',
    breadcrumbs: [{ name: 'MockCompass', path: '/' }, { name: 'Listening Practice', path: '/ielts-listening-practice/' }, { name: 'Score Chart', path: '/ielts-listening-score-chart/' }],
    faqs: [
      { q: 'How many correct answers do I need for Band 7.0 in Listening?', a: 'You typically need 30 to 31 correct answers out of 40 for Band 7.0 in IELTS Listening.' },
      { q: 'How many for Band 8.0 in Listening?', a: 'You typically need 35 to 36 correct answers out of 40 for Band 8.0 in IELTS Listening.' },
    ],
    bodyHtml: `
      <section class="card"><h2>Raw Score to Band Table (Out of 40)</h2><table><thead><tr><th>Band Score</th><th>Correct Answers (out of 40)</th><th>Error Budget</th></tr></thead><tbody>
        <tr><td><strong>9.0</strong></td><td>39 – 40</td><td>0–1 mistakes</td></tr>
        <tr><td><strong>8.5</strong></td><td>37 – 38</td><td>2–3 mistakes</td></tr>
        <tr><td><strong>8.0</strong></td><td>35 – 36</td><td>4–5 mistakes</td></tr>
        <tr><td><strong>7.5</strong></td><td>32 – 34</td><td>6–8 mistakes</td></tr>
        <tr><td><strong>7.0</strong></td><td>30 – 31</td><td>9–10 mistakes</td></tr>
        <tr><td><strong>6.5</strong></td><td>26 – 29</td><td>11–14 mistakes</td></tr>
        <tr><td><strong>6.0</strong></td><td>23 – 25</td><td>15–17 mistakes</td></tr>
        <tr><td><strong>5.5</strong></td><td>18 – 22</td><td>18–22 mistakes</td></tr>
        <tr><td><strong>5.0</strong></td><td>16 – 17</td><td>23–24 mistakes</td></tr>
        <tr><td><strong>4.5</strong></td><td>13 – 15</td><td>25–27 mistakes</td></tr>
        <tr><td><strong>4.0</strong></td><td>10 – 12</td><td>28–30 mistakes</td></tr>
      </tbody></table></section>
      <div class="cta-row"><a class="cta" href="/?view=listening">Take a Listening Test →</a><a class="cta ghost" href="/ielts-band-calculator/">Calculate Overall Band</a></div>`,
  })
);
addUrl('/ielts-listening-score-chart/', 'monthly', '0.85');

// 4.6 Academic Reading Score Chart
writePage(
  'ielts-reading-score-chart',
  renderLayout({
    title: 'IELTS Reading Band Score Chart (0–40) | MockCompass',
    description: 'Check the Academic IELTS Reading raw score to band conversion table (out of 40), learn error budgets for Band 7.0–8.5, and launch free mock tests.',
    canonicalPath: '/ielts-reading-score-chart/',
    badge: 'Official Score Table',
    h1: 'Academic IELTS Reading Band Score Chart',
    lead: 'Check exactly how many correct answers out of 40 correspond to each Academic IELTS Reading band. Slight variations (±1 mark) can occur between exam versions based on difficulty.',
    breadcrumbs: [{ name: 'MockCompass', path: '/' }, { name: 'Reading Practice', path: '/ielts-reading-practice/' }, { name: 'Score Chart', path: '/ielts-reading-score-chart/' }],
    faqs: [
      { q: 'How many correct answers equal Band 7.0 in Academic Reading?', a: '30 to 32 correct answers out of 40 typically equal Band 7.0 in Academic IELTS Reading.' },
      { q: 'Why does Academic Reading differ from General Training?', a: 'Academic passages are denser, so Academic Band 7.0 requires 30–32/40 whereas General Training typically requires 34–35/40.' },
    ],
    bodyHtml: `
      <section class="card"><h2>Academic Reading Conversion Table (Out of 40)</h2><table><thead><tr><th>Band Score</th><th>Correct Answers (out of 40)</th><th>Error Budget</th></tr></thead><tbody>
        <tr><td><strong>9.0</strong></td><td>39 – 40</td><td>0–1 mistakes</td></tr>
        <tr><td><strong>8.5</strong></td><td>37 – 38</td><td>2–3 mistakes</td></tr>
        <tr><td><strong>8.0</strong></td><td>35 – 36</td><td>4–5 mistakes</td></tr>
        <tr><td><strong>7.5</strong></td><td>33 – 34</td><td>6–7 mistakes</td></tr>
        <tr><td><strong>7.0</strong></td><td>30 – 32</td><td>8–10 mistakes</td></tr>
        <tr><td><strong>6.5</strong></td><td>27 – 29</td><td>11–13 mistakes</td></tr>
        <tr><td><strong>6.0</strong></td><td>23 – 26</td><td>14–17 mistakes</td></tr>
        <tr><td><strong>5.5</strong></td><td>19 – 22</td><td>18–21 mistakes</td></tr>
        <tr><td><strong>5.0</strong></td><td>15 – 18</td><td>22–25 mistakes</td></tr>
        <tr><td><strong>4.5</strong></td><td>13 – 14</td><td>26–27 mistakes</td></tr>
        <tr><td><strong>4.0</strong></td><td>10 – 12</td><td>28–30 mistakes</td></tr>
      </tbody></table></section>
      <div class="cta-row"><a class="cta green" href="/?view=reading">Practice Academic Reading →</a><a class="cta ghost" href="/ielts-band-calculator/">Calculate Overall Band</a></div>`,
  })
);
addUrl('/ielts-reading-score-chart/', 'monthly', '0.85');

// 4.7 Writing Task 1 Academic Guide
writePage(
  'ielts-writing-task-1-academic-guide',
  renderLayout({
    title: 'IELTS Writing Task 1 Guide (Band 8) | MockCompass',
    description: 'Master line graphs, bar/pie charts, tables, maps, and processes in IELTS Writing Task 1 with our 4-paragraph Band 8 overview structure.',
    canonicalPath: '/ielts-writing-task-1-academic-guide/',
    badge: 'Writing Task 1 · 20 Minutes',
    h1: 'Academic IELTS Writing Task 1: The Band 8 Structure',
    lead: 'Write clear, accurate 170–190 word reports in 20 minutes by following one reliable 4-paragraph blueprint across every chart, table, map, and process diagram.',
    breadcrumbs: [{ name: 'MockCompass', path: '/' }, { name: 'Writing Practice', path: '/ielts-writing-practice/' }, { name: 'Task 1 Guide', path: '/ielts-writing-task-1-academic-guide/' }],
    faqs: [
      { q: 'Do I need a conclusion in IELTS Writing Task 1?', a: 'No. Your Overview paragraph summarizes the main trends — you do not need a separate conclusion or personal opinion in Task 1.' },
      { q: 'How much of my Writing score is Task 1?', a: 'Task 1 counts for 1/3 (33%) of your total Writing band score; Task 2 counts for 2/3 (67%).' },
    ],
    bodyHtml: `
      <div class="cta-row"><a class="cta amber" href="/?view=writing&series=1&test=1&task=1">Practice Task 1 With Timer &amp; Review →</a></div>
      <section class="card"><h2>The 4-Paragraph Blueprint</h2><ul class="list">
        <li><strong>Paragraph 1 — Paraphrase (1 sentence):</strong> Rewrite the chart title and time span in your own words.</li>
        <li><strong>Paragraph 2 — Overview (2 sentences):</strong> Name the biggest overall trend, highest/lowest category, or major transformation — <em>no raw numbers</em>.</li>
        <li><strong>Paragraph 3 — Body 1 (3–4 sentences):</strong> Group similar series/stages together and cite exact peaks, drops, and starting points.</li>
        <li><strong>Paragraph 4 — Body 2 (3–4 sentences):</strong> Compare remaining categories using contrast linkers (<em>whereas, while, by contrast</em>).</li>
      </ul></section>`,
  })
);
addUrl('/ielts-writing-task-1-academic-guide/', 'monthly', '0.8');

// 4.8 Writing Task 2 Essay Types
writePage(
  'ielts-writing-task-2-essay-types',
  renderLayout({
    title: 'IELTS Writing Task 2 Essay Types Guide | MockCompass',
    description: 'Master all 5 IELTS Writing Task 2 essay types (Opinion, Discussion, Adv/Disadv, Problem/Solution, Double Question) with clear structures and free review.',
    canonicalPath: '/ielts-writing-task-2-essay-types/',
    badge: 'Writing Task 2 · 40 Minutes',
    h1: 'IELTS Writing Task 2: All 5 Essay Types Explained',
    lead: 'Task 2 is worth two-thirds of your Writing score. Identify the exact essay type in the first 2 minutes so your thesis and body paragraphs answer every part of the prompt directly.',
    breadcrumbs: [{ name: 'MockCompass', path: '/' }, { name: 'Writing Practice', path: '/ielts-writing-practice/' }, { name: 'Task 2 Essay Types', path: '/ielts-writing-task-2-essay-types/' }],
    faqs: [
      { q: 'How many words should I write for Task 2?', a: 'Write at least 250 words. Aim for 275–310 words of focused, well-supported writing with 3 minutes left to proofread.' },
    ],
    bodyHtml: `
      <div class="cta-row"><a class="cta amber" href="/?view=writing&series=1&test=1&task=2">Write a Timed Task 2 Essay →</a></div>
      <section class="card"><h2>5 Essay Types Quick Table</h2><table><thead><tr><th>Type</th><th>Prompt Clue</th><th>Position Required</th></tr></thead><tbody>
        <tr><td><strong>Opinion</strong></td><td>To what extent do you agree or disagree?</td><td>Clear stance from intro to conclusion</td></tr>
        <tr><td><strong>Discussion</strong></td><td>Discuss both views and give your opinion.</td><td>Explain both sides + pick one</td></tr>
        <tr><td><strong>Adv. / Disadv.</strong></td><td>Do the advantages outweigh the disadvantages?</td><td>Compare both + clear verdict</td></tr>
        <tr><td><strong>Problem / Solution</strong></td><td>What are the causes and how can it be solved?</td><td>1 body paragraph causes, 1 solutions</td></tr>
        <tr><td><strong>Double Question</strong></td><td>Two distinct questions in the prompt</td><td>Answer Q1 in Body 1, Q2 in Body 2</td></tr>
      </tbody></table></section>`,
  })
);
addUrl('/ielts-writing-task-2-essay-types/', 'monthly', '0.8');

// 4.9 Speaking Part 2 Cue Cards Directory (REAL topics from all 84 tests!)
const cueCardItems = catalog
  .map((r) => {
    const p2 = (r.speaking || []).find((p) => p.part === 2);
    if (!p2 || !p2.title) return '';
    return `<li data-q="${esc(p2.title.toLowerCase())} series ${r.series} test ${r.test}"><a href="/?view=speaking&series=${r.series}&test=${r.test}&part=2" style="color:var(--purple);font-weight:700;text-decoration:none;">${esc(p2.title)}</a> <small style="color:var(--muted);">· Series ${r.series} Test ${r.test}</small></li>`;
  })
  .filter(Boolean)
  .join('');

writePage(
  'ielts-speaking-part-2-cue-cards',
  renderLayout({
    title: '84 IELTS Speaking Part 2 Cue Cards | MockCompass',
    description: 'Search 84 Academic IELTS Speaking Part 2 cue cards. Practice with sealed reveal, 1-minute silent prep, and a 2:15 talk timer.',
    canonicalPath: '/ielts-speaking-part-2-cue-cards/',
    badge: 'Speaking Part 2 · 84 Cue Cards',
    h1: '84 IELTS Speaking Part 2 Cue Card Topics',
    lead: 'Pick any cue card below to open our interactive Speaking Simulator — complete with British examiner briefing audio, 1-minute silent note-making timer, 2:15 speaking timer, and live speech-to-text feedback.',
    breadcrumbs: [{ name: 'MockCompass', path: '/' }, { name: 'Speaking Practice', path: '/ielts-speaking-practice/' }, { name: 'Part 2 Cue Cards', path: '/ielts-speaking-part-2-cue-cards/' }],
    faqs: [
      { q: 'How long should I speak in IELTS Speaking Part 2?', a: 'Speak between 1 and 2 minutes. MockCompass runs a 2:15 cue-card timer that warns gently at 2:00 so you practice pacing naturally.' },
    ],
    bodyHtml: `
      <section class="card">
        <h2>Search All 84 Cue Cards</h2>
        <input id="mc-cue-search" type="search" placeholder="Search topic e.g. person, book, city, club, holiday…" aria-label="Search cue cards" />
        <ul class="list" id="mc-cue-list">${cueCardItems}</ul>
      </section>
      <script>
        (function(){
          var inp=document.getElementById('mc-cue-search'), items=Array.from(document.querySelectorAll('#mc-cue-list li'));
          inp.addEventListener('input', function(){
            var q=inp.value.trim().toLowerCase();
            items.forEach(function(li){ li.style.display=(!q || li.dataset.q.indexOf(q)!==-1)?'':'none'; });
          });
        })();
      </script>`,
  })
);
addUrl('/ielts-speaking-part-2-cue-cards/', 'weekly', '0.9');

// 4.10 Speaking Band Descriptors
writePage(
  'ielts-speaking-score-band-descriptors',
  renderLayout({
    title: 'IELTS Speaking Band Descriptors | MockCompass',
    description: 'Understand the 4 official IELTS Speaking criteria — Fluency, Lexical Resource, Grammar, and Pronunciation — with practical Band 7+ tips.',
    canonicalPath: '/ielts-speaking-score-band-descriptors/',
    badge: 'Speaking Scoring Guide',
    h1: 'IELTS Speaking Band Descriptors Explained',
    lead: 'Each of the 4 Speaking criteria counts equally (25%). Know exactly what examiners listen for so you stop memorizing stiff scripts and speak naturally for Band 7.5+.',
    breadcrumbs: [{ name: 'MockCompass', path: '/' }, { name: 'Speaking Practice', path: '/ielts-speaking-practice/' }, { name: 'Band Descriptors', path: '/ielts-speaking-score-band-descriptors/' }],
    faqs: [
      { q: 'Does having a non-native accent lower my Speaking band?', a: 'No. Examiners score intelligibility, stress, rhythm, and intonation — not whether you sound British or American.' },
    ],
    bodyHtml: `
      <div class="cta-row"><a class="cta purple" href="/?view=speaking">Try Full Speaking Simulator →</a></div>
      <section class="card"><h2>The 4 Criteria (25% Each)</h2><ul class="list">
        <li><strong>Fluency &amp; Coherence:</strong> Speak at a steady pace with minimal hesitation, clear story flow, and natural discourse markers.</li>
        <li><strong>Lexical Resource:</strong> Use accurate collocations and topic-specific phrasing rather than repeating <em>good, bad, very</em>.</li>
        <li><strong>Grammatical Range &amp; Accuracy:</strong> Mix simple, complex, conditional, and past/future structures with low error density.</li>
        <li><strong>Pronunciation:</strong> Clear sounds, sentence stress, and natural rising/falling intonation that stays effortless to follow.</li>
      </ul></section>`,
  })
);
addUrl('/ielts-speaking-score-band-descriptors/', 'monthly', '0.8');

// 4.11 Interactive IELTS to CLB Calculator (Canada Express Entry)
writePage(
  'ielts-to-clb-calculator',
  renderLayout({
    title: 'IELTS to CLB Calculator (Canada PR) | MockCompass',
    description: 'Convert IELTS Listening, Reading, Writing, and Speaking scores into Canadian CLB 4–10 levels instantly using official IRCC rules.',
    canonicalPath: '/ielts-to-clb-calculator/',
    badge: 'Interactive Tool · Canada PR',
    h1: 'IELTS to CLB Score Calculator (IRCC Rules)',
    lead: 'Enter your 4 IELTS scores below to calculate your Canadian Language Benchmark (CLB 4–10) level instantly. Note: Canada Express Entry requires IELTS General Training scores.',
    breadcrumbs: [{ name: 'MockCompass', path: '/' }, { name: 'Band Calculator', path: '/ielts-band-calculator/' }, { name: 'IELTS to CLB', path: '/ielts-to-clb-calculator/' }],
    faqs: [
      { q: 'What IELTS score equals CLB 9 for Canada Express Entry?', a: 'CLB 9 requires Listening 8.0, Reading 7.0, Writing 7.0, and Speaking 7.0 (often called "8777").' },
      { q: 'Does IRCC accept IELTS Academic for Express Entry?', a: 'No. Express Entry requires IELTS General Training. Use this converter to plan targets across all four skills.' },
    ],
    bodyHtml: `
      <section class="card">
        <h2>Interactive Converter</h2>
        <div class="calc-grid">
          <label>Listening<select id="clb-l"></select></label>
          <label>Reading<select id="clb-r"></select></label>
          <label>Writing<select id="clb-w"></select></label>
          <label>Speaking<select id="clb-s"></select></label>
        </div>
        <div class="calc-out" id="clb-out">CLB 9 across all skills (8777)</div>
      </section>
      <section class="card"><h2>Official IELTS GT → CLB Conversion Table</h2><table><thead><tr><th>CLB</th><th>Listening</th><th>Reading</th><th>Writing</th><th>Speaking</th></tr></thead><tbody>
        <tr><td><strong>CLB 10</strong></td><td>8.5 – 9.0</td><td>8.0 – 9.0</td><td>7.5 – 9.0</td><td>7.5 – 9.0</td></tr>
        <tr><td><strong>CLB 9</strong></td><td>8.0</td><td>7.0 – 7.5</td><td>7.0</td><td>7.0</td></tr>
        <tr><td><strong>CLB 8</strong></td><td>7.5</td><td>6.5</td><td>6.5</td><td>6.5</td></tr>
        <tr><td><strong>CLB 7</strong></td><td>6.0 – 7.0</td><td>6.0</td><td>6.0</td><td>6.0</td></tr>
        <tr><td><strong>CLB 6</strong></td><td>5.5</td><td>5.0 – 5.5</td><td>5.5</td><td>5.5</td></tr>
        <tr><td><strong>CLB 5</strong></td><td>5.0</td><td>4.0 – 4.5</td><td>5.0</td><td>5.0</td></tr>
        <tr><td><strong>CLB 4</strong></td><td>4.5</td><td>3.5</td><td>4.0 – 4.5</td><td>4.0 – 4.5</td></tr>
      </tbody></table></section>
      <script>
        (function(){
          var vals=[9,8.5,8,7.5,7,6.5,6,5.5,5,4.5,4,3.5,3];
          function fill(id,def){var el=document.getElementById(id);vals.forEach(function(v){var o=document.createElement('option');o.value=v;o.textContent=v.toFixed(1);if(v===def)o.selected=true;el.appendChild(o);});}
          fill('clb-l',8);fill('clb-r',7);fill('clb-w',7);fill('clb-s',7);
          function toClb(s,tbl){for(var i=0;i<tbl.length;i++){if(s>=tbl[i][1])return tbl[i][0];}return 0;}
          function calc(){
            var l=toClb(+document.getElementById('clb-l').value,[[10,8.5],[9,8],[8,7.5],[7,6],[6,5.5],[5,5],[4,4.5]]);
            var r=toClb(+document.getElementById('clb-r').value,[[10,8],[9,7],[8,6.5],[7,6],[6,5],[5,4],[4,3.5]]);
            var w=toClb(+document.getElementById('clb-w').value,[[10,7.5],[9,7],[8,6.5],[7,6],[6,5.5],[5,5],[4,4]]);
            var sp=toClb(+document.getElementById('clb-s').value,[[10,7.5],[9,7],[8,6.5],[7,6],[6,5.5],[5,5],[4,4]]);
            var min=Math.min(l,r,w,sp);
            document.getElementById('clb-out').textContent='L: CLB '+l+' · R: CLB '+r+' · W: CLB '+w+' · S: CLB '+sp+'  |  Lowest: CLB '+min;
          }
          ['clb-l','clb-r','clb-w','clb-s'].forEach(function(id){document.getElementById(id).addEventListener('change',calc);});
          calc();
        })();
      </script>`,
  })
);
addUrl('/ielts-to-clb-calculator/', 'monthly', '0.9');

// 4.12 Interactive 30-Day Study Plan (saved in localStorage!)
const planRows = [
  ['Week 1 · Foundations', 'Diagnostic Series 1 Test 1 (Listening + Reading)', '/ielts-tests/series-1/test-1/'],
  ['Week 1 · Foundations', 'Master True/False/Not Given strategy + Practice Series 2 Test 1', '/ielts-reading-true-false-not-given/'],
  ['Week 1 · Foundations', 'Practice Writing Task 1 Overview Blueprint (Series 1 Test 1)', '/ielts-writing-task-1-academic-guide/'],
  ['Week 1 · Foundations', 'Record 3 Speaking Part 1 topics + check WPM & fillers', '/?view=speaking&series=1&test=1&part=1'],
  ['Week 2 · Skill Building', 'Timed Listening Series 5 Tests 1–2 with transcript review', '/ielts-tests/series-5/'],
  ['Week 2 · Skill Building', 'Matching Headings drill + Reading Series 5 Test 2', '/ielts-reading-matching-headings/'],
  ['Week 2 · Skill Building', 'Write 2 Task 2 essays (Opinion + Discussion) & log fixes', '/ielts-writing-task-2-essay-types/'],
  ['Week 2 · Skill Building', 'Practice 5 Speaking Part 2 Cue Cards (1m prep + 2:15 talk)', '/ielts-speaking-part-2-cue-cards/'],
  ['Week 3 · Exam Simulation', 'Full timed Mock Test — Series 12 Test 1', '/ielts-tests/series-12/test-1/'],
  ['Week 3 · Exam Simulation', 'Review weakest question types + Vocab flashcard sweep', '/?view=vocab'],
  ['Week 3 · Exam Simulation', 'Full timed Mock Test — Series 16 Test 2', '/ielts-tests/series-16/test-2/'],
  ['Week 4 · Peak Readiness', 'Full CD-IELTS Mock — Series 20 Test 1 (Contrast mode drill)', '/ielts-tests/series-20/test-1/'],
  ['Week 4 · Peak Readiness', 'Final Full Mock — Series 21 Test 4 & check Band Calculator', '/ielts-tests/series-21/test-4/'],
];
writePage(
  'ielts-30-day-study-plan',
  renderLayout({
    title: 'Free 30-Day IELTS Study Plan (Checklist) | MockCompass',
    description: 'Practical 4-week Academic IELTS study plan linking to timed MockCompass tests, strategy guides, and Band 8 checklists saved locally.',
    canonicalPath: '/ielts-30-day-study-plan/',
    badge: '4-Week Roadmap · Auto-Saved',
    h1: 'Free 30-Day Academic IELTS Study Plan',
    lead: 'Check off each milestone as you study — progress saves automatically in your browser. Every step links straight to the exact mock test or guide you need.',
    breadcrumbs: [{ name: 'MockCompass', path: '/' }, { name: '30-Day Study Plan', path: '/ielts-30-day-study-plan/' }],
    faqs: [
      { q: 'Is 30 days enough to jump 1.0 band in IELTS?', a: 'For most students studying 2–3 focused hours daily with active error logging, 30 days is enough to add 0.5 to 1.0 band in Listening, Reading, and Task 1/2 structure.' },
    ],
    bodyHtml: `
      <section class="card">
        <h2 id="sp-progress">Progress: 0 / ${planRows.length} milestones completed</h2>
        <div id="sp-list">
          ${planRows
            .map(
              ([wk, label, href], i) =>
                `<label class="check-row"><input type="checkbox" data-i="${i}" /><span><strong style="font-size:12px;color:var(--teal);">${esc(wk)}</strong><br /><a href="${href}" style="color:var(--text);font-weight:700;text-decoration:none;">${esc(label)} →</a></span></label>`
            )
            .join('')}
        </div>
      </section>
      <script>
        (function(){
          var key='mc:seo-30day-plan';
          var st={}; try{st=JSON.parse(localStorage.getItem(key)||'{}');}catch(e){}
          var cbs=Array.from(document.querySelectorAll('#sp-list input[type="checkbox"]'));
          var prog=document.getElementById('sp-progress');
          function upd(){var n=cbs.filter(function(c){return c.checked;}).length;prog.textContent='Progress: '+n+' / '+cbs.length+' milestones completed';}
          cbs.forEach(function(cb){
            cb.checked=!!st[cb.dataset.i];
            cb.addEventListener('change',function(){st[cb.dataset.i]=cb.checked;try{localStorage.setItem(key,JSON.stringify(st));}catch(e){}upd();});
          });
          upd();
        })();
      </script>`,
  })
);
addUrl('/ielts-30-day-study-plan/', 'monthly', '0.85');

// ---------------------------------------------------------------------------
// 4B. PRIORITY 1–14 HIGH-ROI SEO / GEO PAGES (NATURAL HUMAN QUERIES)
// ---------------------------------------------------------------------------

// Dynamic catalog lookups so every question-type test link is 100% real
function pickTests(skill, typeSet, limit = 5) {
  const out = [];
  for (const r of catalog) {
    const match = (r[skill] || []).find((p) => (p.types || []).some((t) => typeSet.includes(t)));
    if (match) out.push({ series: r.series, test: r.test, part: match.part, title: match.title });
    if (out.length >= limit) break;
  }
  return out;
}

const mapTests = pickTests('listening', ['select-given-diagram', 'input-diagram'], 6);
const ynngTests = pickTests('reading', ['option-yes-no'], 5);
const summaryTests = pickTests('reading', ['input-summary', 'select-summary-given-list'], 4);
const matchInfoTests = pickTests('reading', ['select-section'], 4);

// P1: /ielts-online-tests-alternative/
writePage(
  'ielts-online-tests-alternative',
  renderLayout({
    title: 'IELTS Online Tests & Jumpinto Alternative | MockCompass',
    description: 'Compare ad-free MockCompass vs ieltsonlinetests & Jumpinto: 84 Academic tests, mobile Split View, synced transcripts, and free Writing/Speaking feedback.',
    canonicalPath: '/ielts-online-tests-alternative/',
    badge: 'Ad-Free Alternative · Comparison',
    h1: 'A Calm, Ad-Free Alternative to IELTS Online Tests & Jumpinto',
    lead: 'Tired of crowded banner ads, laggy reading panes, paywalled essay feedback, or losing your progress? MockCompass gives you 84 Academic IELTS practice tests in one clean, distraction-free browser workspace — free with zero ads.',
    breadcrumbs: [{ name: 'MockCompass', path: '/' }, { name: 'IOT & Jumpinto Alternative', path: '/ielts-online-tests-alternative/' }],
    faqs: [
      { q: 'What is the best free website like IELTS Online Tests without ads?', a: 'MockCompass (mockcompass.app) is an independent, completely ad-free alternative offering 84 Academic IELTS tests, desktop and mobile Split View Reading, synced Listening transcripts, free Writing and Speaking rubric feedback, and optional Google cloud sync.' },
      { q: 'Do I have to sign up to start a mock test on MockCompass?', a: 'No. Every Listening, Reading, Writing, and Speaking test opens immediately as a guest. Sign in with Google only if you want your band history, saved reviews, notes, and vocabulary cards synced across devices.' },
      { q: 'Are mock test scores on third-party sites identical to the real IELTS exam?', a: 'No third-party site can guarantee exact examiner scores, and r/IELTS users frequently warn that uncalibrated mock tests can feel harder or stricter than official exams. Use mock tests to train timing, question strategy, and error patterns alongside official British Council or IDP sample materials.' },
    ],
    bodyHtml: `
      <div class="cta-row"><a class="cta" href="/ielts-tests/">Try All 84 Tests Free →</a><a class="cta ghost" href="/?view=reading">Preview Reading Split View</a></div>
      <section class="card">
        <h2>Why Students Switch to MockCompass</h2>
        <table>
          <thead><tr><th>Feature</th><th>Typical Ad-Supported Mock Sites</th><th>MockCompass</th></tr></thead>
          <tbody>
            <tr><td><strong>Banner Ads &amp; Popups</strong></td><td>Frequent banners &amp; interstitials</td><td>Zero ads</td></tr>
            <tr><td><strong>Mobile Reading UX</strong></td><td>Constant scrolling between passage &amp; Qs</td><td>Dedicated Split View + 3-tab mobile bar</td></tr>
            <tr><td><strong>Listening Transcripts</strong></td><td>Static text or separate download</td><td>Synced click-to-seek transcript</td></tr>
            <tr><td><strong>Writing &amp; Speaking Review</strong></td><td>Often locked behind paid credits</td><td>4-criterion feedback + saved history</td></tr>
            <tr><td><strong>Accessibility Modes</strong></td><td>Standard light theme only</td><td>Light, Dark, Black-on-Yellow &amp; Yellow-on-Black</td></tr>
            <tr><td><strong>Guest Access</strong></td><td>Often forced registration wall</td><td>Instant guest practice + optional cloud sync</td></tr>
          </tbody>
        </table>
      </section>
      <section class="card">
        <h2>Honest Limitations to Know</h2>
        <p>MockCompass is built for <strong>Academic IELTS</strong> only right now (not General Training Reading or Task 1 letters). It is an independent practice tool — not affiliated with British Council, IDP, or Cambridge — and AI Writing/Speaking bands are coaching estimates, not official examiner marks.</p>
      </section>`,
  })
);
addUrl('/ielts-online-tests-alternative/', 'weekly', '0.9');

// P2: /ielts-writing-checker-free/
writePage(
  'ielts-writing-checker-free',
  renderLayout({
    title: 'IELTS Writing Checker (Free T1 & T2) | MockCompass',
    description: 'Check IELTS Writing Task 1 & 2 essays free online with criterion band estimates (TA/TR, CC, LR, GRA), timer, word counter, and history.',
    canonicalPath: '/ielts-writing-checker-free/',
    badge: 'Free Essay Evaluator · 4 Criteria',
    h1: 'Free IELTS Writing Checker for Task 1 & Task 2',
    lead: 'Need to check an IELTS essay free before exam day? Write inside a realistic CD-IELTS workspace (spellcheck OFF by default, official 20/40-minute timers, live word counter) and get structured 4-criterion feedback saved right in your history.',
    breadcrumbs: [{ name: 'MockCompass', path: '/' }, { name: 'Writing Practice', path: '/ielts-writing-practice/' }, { name: 'Free Writing Checker', path: '/ielts-writing-checker-free/' }],
    faqs: [
      { q: 'Is AI grading accurate for IELTS Writing Task 1 and Task 2?', a: 'AI feedback is reliable for spotting weak overviews, missing prompt parts, repetitive vocabulary, coherence gaps, and grammar errors — though it cannot replace a certified human examiner. Always treat AI bands as coaching estimates (±0.5 band) and cross-check against official band descriptors.' },
      { q: 'Does MockCompass save my previous essay reviews?', a: 'Yes. Reviews save locally as a guest and sync to the cloud when signed in with Google so you can reopen past feedback without spending another review.' },
      { q: 'How are Task 1 and Task 2 combined into one Writing band?', a: 'Task 1 contributes one-third (33%) and Task 2 contributes two-thirds (67%) of your overall Writing score, so never skip finishing Task 2.' },
    ],
    bodyHtml: `
      <div class="cta-row"><a class="cta amber" href="/?view=writing&series=1&test=1&task=2">Check a Task 2 Essay Free →</a><a class="cta ghost" href="/?view=writing&series=1&test=1&task=1">Check a Task 1 Report</a></div>
      <section class="card">
        <h2>The 4 Official Criteria Your Essay Is Checked Against</h2>
        <div class="grid-2">
          <div class="tile" style="cursor:default;"><strong>1. Task Achievement / Response (25%)</strong><span>Did you include an Overview in Task 1, answer every part of Task 2, and keep a clear stance?</span></div>
          <div class="tile" style="cursor:default;"><strong>2. Coherence &amp; Cohesion (25%)</strong><span>Logical paragraph progression, topic sentences, and natural linking words without overuse.</span></div>
          <div class="tile" style="cursor:default;"><strong>3. Lexical Resource (25%)</strong><span>Accurate collocations, paraphrasing, and precise word choice rather than memorized idioms.</span></div>
          <div class="tile" style="cursor:default;"><strong>4. Grammatical Range &amp; Accuracy (25%)</strong><span>Mix of complex/conditional sentences with low error density and clean punctuation.</span></div>
        </div>
      </section>
      <section class="card"><h2>Helpful Writing Guides</h2><p><a href="/ielts-writing-task-1-charts/" style="color:var(--amber);font-weight:700;">All 6 Task 1 visual chart types →</a> · <a href="/ielts-writing-task-1-academic-guide/" style="color:var(--amber);font-weight:700;">Band 8 Task 1 Overview blueprint →</a> · <a href="/ielts-writing-task-2-essay-types/" style="color:var(--amber);font-weight:700;">All 5 Task 2 essay structures →</a></p></section>`,
  })
);
addUrl('/ielts-writing-checker-free/', 'weekly', '0.9');

// P3: /ielts-speaking-simulator-free/
writePage(
  'ielts-speaking-simulator-free',
  renderLayout({
    title: 'IELTS Speaking Simulator (Parts 1–3) | MockCompass',
    description: 'Practice IELTS Speaking solo: Part 1 warm-ups, sealed Part 2 cue card, 1-min silent prep, 2:15 talk timer, live transcript, and AI rubric feedback.',
    canonicalPath: '/ielts-speaking-simulator-free/',
    badge: 'Speaking Simulator · Parts 1–3',
    h1: 'Free IELTS Speaking Mock Test Simulator',
    lead: 'Simulate real IELTS Speaking test timing right in your browser — with zero awkward pauses or paid tutors required. Answer Part 1 warm-ups, unlock a sealed Part 2 cue card after examiner briefing audio, and tackle timed Part 3 follow-ups with live captions.',
    breadcrumbs: [{ name: 'MockCompass', path: '/' }, { name: 'Speaking Practice', path: '/ielts-speaking-practice/' }, { name: 'Speaking Simulator', path: '/ielts-speaking-simulator-free/' }],
    faqs: [
      { q: 'How does the MockCompass Part 2 cue card simulator work?', a: 'When you press Resume in Part 2, examiner briefing audio explains your preparation task, then the cue card reveals smoothly and starts a silent 1-minute note-making timer followed automatically by a 2:15 speaking timer (warning gently after 2:00).' },
      { q: 'Do my voice recordings get uploaded to a server?', a: 'Raw microphone audio stays local in your browser for playback. Only your transcript text and timing stats are sent when you explicitly request feedback.' },
      { q: 'Can AI evaluate pronunciation perfectly?', a: 'No transcript-based tool hears every phonetic nuance like a certified human examiner. MockCompass estimates Fluency, Vocabulary, Grammar, and pacing/filler cues from your speech transcript while staying honest about pronunciation limits.' },
    ],
    bodyHtml: `
      <div class="cta-row"><a class="cta purple" href="/?view=speaking&series=1&test=1">Launch Full Speaking Simulator →</a><a class="cta ghost" href="/ielts-speaking-part-2-cue-cards/">Browse All 84 Cue Cards</a></div>
      <section class="card"><h2>Real 3-Part Exam Flow</h2><table><thead><tr><th>Part</th><th>Timing</th><th>What MockCompass Simulates</th></tr></thead><tbody>
        <tr><td><strong>Part 1</strong></td><td>4–5 min (15–25s/Q)</td><td>Examiner prompt + auto-record + live transcript + auto-advance</td></tr>
        <tr><td><strong>Part 2</strong></td><td>1m prep + 2:15 talk</td><td>Sealed cue card → briefing audio → silent 60s notes → talk timer (warns at 2:00)</td></tr>
        <tr><td><strong>Part 3</strong></td><td>4–5 min (45–60s/Q)</td><td>Abstract follow-up questions + per-part or combined 3-part band review</td></tr>
      </tbody></table></section>
      <section class="card"><h2>No Speaking Partner?</h2><p>Read our practical guide on <a href="/ielts-speaking-partner-guide/" style="color:var(--purple);font-weight:700;">practicing IELTS Speaking alone vs with a partner →</a> and review the <a href="/ielts-speaking-score-band-descriptors/" style="color:var(--purple);font-weight:700;">4 Speaking band descriptors →</a>.</p></section>`,
  })
);
addUrl('/ielts-speaking-simulator-free/', 'weekly', '0.9');

// P4: /ielts-typing-speed-test/ (REAL WORKING INLINE WPM TRAINER!)
writePage(
  'ielts-typing-speed-test',
  renderLayout({
    title: 'CD-IELTS Typing Speed Test (Free WPM) | MockCompass',
    description: 'Practice CD-IELTS typing with spellcheck OFF. Free WPM & accuracy test plus target typing speed guidance for Writing Task 1 & Task 2.',
    canonicalPath: '/ielts-typing-speed-test/',
    badge: 'Interactive Tool · CD-IELTS Prep',
    h1: 'Computer-Delivered IELTS Typing Speed Test',
    lead: 'Running out of time in CD-IELTS Writing often comes down to typing speed, not English level. Test your WPM and accuracy below with spellcheck disabled — just like the real computer-based exam.',
    breadcrumbs: [{ name: 'MockCompass', path: '/' }, { name: 'CD-IELTS Practice', path: '/computer-delivered-ielts-practice/' }, { name: 'Typing Speed Test', path: '/ielts-typing-speed-test/' }],
    faqs: [
      { q: 'What is the minimum typing speed for computer-delivered IELTS?', a: 'There is no official minimum, but 35–45 WPM with 95%+ accuracy lets you type 420+ words across Task 1 and Task 2 in roughly 12 minutes — leaving nearly 48 minutes to plan, think, and proofread.' },
      { q: 'Does computer-delivered IELTS turn off autocorrect and spellcheck?', a: 'Yes. The real CD-IELTS editor disables spellcheck and autocorrect, which is why practicing with spellcheck off catches hidden spelling habits before test day.' },
    ],
    bodyHtml: `
      <section class="card">
        <h2>Live Typing Drill (Spellcheck OFF)</h2>
        <div class="type-prompt" id="tp-target">Loading prompt…</div>
        <textarea id="tp-input" spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off" placeholder="Start typing the paragraph above to begin the timer…"></textarea>
        <div class="stat-row">
          <div class="stat-box"><strong id="tp-wpm">0</strong><span>WPM</span></div>
          <div class="stat-box"><strong id="tp-acc">100%</strong><span>Accuracy</span></div>
          <div class="stat-box"><strong id="tp-time">0s</strong><span>Elapsed</span></div>
          <div class="stat-box"><strong id="tp-best">—</strong><span>Best WPM</span></div>
        </div>
        <div class="cta-row">
          <button type="button" class="cta" id="tp-next">New Prompt</button>
          <button type="button" class="cta ghost" id="tp-reset">Reset</button>
          <a class="cta amber" href="/?view=writing">Open Full Writing Editor →</a>
        </div>
      </section>
      <section class="card"><h2>Target Typing Benchmarks</h2><table><thead><tr><th>Speed</th><th>Time for 450 Words</th><th>Exam Impact</th></tr></thead><tbody>
        <tr><td><strong>20–25 WPM</strong></td><td>~18–22 min</td><td>Tight time pressure — drill 10 min/day before exam</td></tr>
        <tr><td><strong>35–45 WPM</strong></td><td>~10–13 min</td><td>Comfortable — plenty of room to plan &amp; edit</td></tr>
        <tr><td><strong>55+ WPM</strong></td><td>~8 min</td><td>Fast — watch typos carefully with spellcheck off</td></tr>
      </tbody></table></section>
      <script>
        (function(){
          var prompts=[
            "Overall, the proportion of renewable energy generated from wind and solar power rose sharply over the fifteen-year period, whereas reliance on coal declined steadily after 2014.",
            "Although studying abroad involves substantial tuition expenses and cultural adjustment, many graduates believe the international perspective and career flexibility outweigh the initial challenges.",
            "Between 2005 and 2020, urban public transport usage climbed from thirty-two percent to nearly half of all weekday commutes, while private car journeys fell modestly across the city centre.",
            "Governments should invest more consistently in preventive healthcare and public green spaces, as healthier communities reduce long-term pressure on hospitals and improve overall productivity."
          ];
          var idx=0, start=0, timer=null, done=false;
          var bestKey='mc:seo-best-wpm';
          var target=document.getElementById('tp-target'), inp=document.getElementById('tp-input');
          var wpmEl=document.getElementById('tp-wpm'), accEl=document.getElementById('tp-acc'), timeEl=document.getElementById('tp-time'), bestEl=document.getElementById('tp-best');
          try{var b=+localStorage.getItem(bestKey)||0;if(b>0)bestEl.textContent=b;}catch(e){}
          function load(i){
            idx=i%prompts.length; target.textContent=prompts[idx]; inp.value=''; inp.disabled=false;
            start=0; done=false; if(timer){clearInterval(timer);timer=null;}
            wpmEl.textContent='0'; accEl.textContent='100%'; timeEl.textContent='0s';
          }
          function stats(){
            var txt=inp.value, ref=prompts[idx];
            if(!start) return;
            var sec=Math.max(1,(Date.now()-start)/1000);
            var ok=0; for(var i=0;i<txt.length;i++){if(txt[i]===ref[i]) ok++;}
            var acc=txt.length?Math.round((ok/txt.length)*100):100;
            var wpm=Math.round((ok/5)/(sec/60));
            wpmEl.textContent=wpm; accEl.textContent=acc+'%'; timeEl.textContent=Math.floor(sec)+'s';
            if(txt.length>=ref.length && !done){
              done=true; if(timer){clearInterval(timer);timer=null;}
              try{var prev=+localStorage.getItem(bestKey)||0;if(wpm>prev){localStorage.setItem(bestKey,String(wpm));bestEl.textContent=wpm;}}catch(e){}
            }
          }
          inp.addEventListener('input',function(){if(!start && inp.value.length>0){start=Date.now();timer=setInterval(stats,300);}stats();});
          document.getElementById('tp-next').addEventListener('click',function(){load(idx+1);inp.focus();});
          document.getElementById('tp-reset').addEventListener('click',function(){load(idx);inp.focus();});
          load(0);
        })();
      </script>`,
  })
);
addUrl('/ielts-typing-speed-test/', 'monthly', '0.85');

// P5: /ielts-to-cefr-converter/
writePage(
  'ielts-to-cefr-converter',
  renderLayout({
    title: 'IELTS to CEFR Converter (B1–C2) | MockCompass',
    description: 'Convert your IELTS band score to CEFR (A2–C2) instantly with approximate TOEFL iBT, PTE Academic, and Duolingo English Test ranges.',
    canonicalPath: '/ielts-to-cefr-converter/',
    badge: 'Interactive Tool · Score Conversion',
    h1: 'IELTS to CEFR Converter (+ TOEFL, PTE & DET Guide)',
    lead: 'Check which CEFR proficiency level matches your IELTS band score instantly — and view approximate reference ranges for TOEFL iBT, PTE Academic, and Duolingo English Test.',
    breadcrumbs: [{ name: 'MockCompass', path: '/' }, { name: 'Band Calculator', path: '/ielts-band-calculator/' }, { name: 'IELTS to CEFR', path: '/ielts-to-cefr-converter/' }],
    faqs: [
      { q: 'What CEFR level is IELTS Band 6.5?', a: 'IELTS Band 6.5 sits at the upper B2 (Upper Intermediate) level on the official IELTS–CEFR mapping.' },
      { q: 'What IELTS score is C1 Advanced?', a: 'IELTS Bands 7.0, 7.5, and 8.0 map to CEFR Level C1 (Advanced). Band 8.5 and 9.0 map to C2.' },
      { q: 'Are TOEFL, PTE, and Duolingo comparisons exact?', a: 'No. Only the IELTS-to-CEFR mapping is published directly by IELTS partners. TOEFL iBT, PTE, and Duolingo ranges are approximate cross-test benchmarks — always verify the exact minimum score on your university or visa website.' },
    ],
    bodyHtml: `
      <section class="card">
        <h2>Instant IELTS → CEFR Lookup</h2>
        <label for="cefr-band" style="display:block;font-weight:700;margin-bottom:6px;">Select Your IELTS Band</label>
        <select id="cefr-band"></select>
        <div class="calc-out" id="cefr-out">Band 7.0 → CEFR C1 (Effective Operational Proficiency)</div>
      </section>
      <section class="card"><h2>Reference Comparison Table</h2><table><thead><tr><th>IELTS Band</th><th>CEFR Level</th><th>TOEFL iBT (approx.)</th><th>PTE Academic (approx.)</th><th>Duolingo (approx.)</th></tr></thead><tbody>
        <tr><td><strong>9.0</strong></td><td>C2</td><td>118–120</td><td>86–90</td><td>155–160</td></tr>
        <tr><td><strong>8.5</strong></td><td>C2</td><td>115–117</td><td>83–85</td><td>145–155</td></tr>
        <tr><td><strong>8.0</strong></td><td>C1</td><td>110–114</td><td>79–82</td><td>135–145</td></tr>
        <tr><td><strong>7.5</strong></td><td>C1</td><td>102–109</td><td>73–78</td><td>125–135</td></tr>
        <tr><td><strong>7.0</strong></td><td>C1</td><td>94–101</td><td>65–72</td><td>120–125</td></tr>
        <tr><td><strong>6.5</strong></td><td>B2</td><td>79–93</td><td>58–64</td><td>110–115</td></tr>
        <tr><td><strong>6.0</strong></td><td>B2</td><td>60–78</td><td>50–57</td><td>100–105</td></tr>
        <tr><td><strong>5.5</strong></td><td>B2 / B1</td><td>46–59</td><td>42–49</td><td>85–95</td></tr>
        <tr><td><strong>5.0</strong></td><td>B1</td><td>35–45</td><td>36–41</td><td>75–85</td></tr>
      </tbody></table>
      <p style="font-size:12.5px;color:var(--muted);margin-top:8px;">Note: Non-IELTS columns are approximate reference ranges only. Always check your target institution’s official accepted score table.</p></section>
      <div class="cta-row"><a class="cta" href="/ielts-band-calculator/">Open Band Calculator</a><a class="cta ghost" href="/ielts-to-clb-calculator/">IELTS to CLB Converter</a></div>
      <script>
        (function(){
          var map=[[9,'C2','Mastery (Proficient)'],[8.5,'C2','Mastery (Proficient)'],[8,'C1','Effective Operational Proficiency'],[7.5,'C1','Effective Operational Proficiency'],[7,'C1','Effective Operational Proficiency'],[6.5,'B2','Vantage (Upper Intermediate)'],[6,'B2','Vantage (Upper Intermediate)'],[5.5,'B2','Borderline B1/B2'],[5,'B1','Threshold (Intermediate)'],[4.5,'B1','Threshold (Intermediate)'],[4,'B1/A2','Basic–Intermediate']];
          var sel=document.getElementById('cefr-band'), out=document.getElementById('cefr-out');
          map.forEach(function(r){var o=document.createElement('option');o.value=r[0];o.textContent='Band '+r[0].toFixed(1);if(r[0]===7)o.selected=true;sel.appendChild(o);});
          function upd(){var v=+sel.value;var r=map.find(function(x){return x[0]===v;})||map[4];out.textContent='Band '+r[0].toFixed(1)+' → CEFR '+r[1]+' ('+r[2]+')';}
          sel.addEventListener('change',upd); upd();
        })();
      </script>`,
  })
);
addUrl('/ielts-to-cefr-converter/', 'monthly', '0.85');

// P6: /ielts-score-validity-calculator/
writePage(
  'ielts-score-validity-calculator',
  renderLayout({
    title: 'IELTS Score Validity Calculator (2 Years) | MockCompass',
    description: 'Check when your IELTS test result expires under the 2-year validity rule with our free instant calculator for admissions and visas.',
    canonicalPath: '/ielts-score-validity-calculator/',
    badge: 'Interactive Tool · 2-Year Rule',
    h1: 'IELTS Score Validity & Expiry Date Calculator',
    lead: 'Most universities and immigration agencies accept IELTS results for exactly 2 years from your official test date. Pick your test date below to see your expiry date and days remaining.',
    breadcrumbs: [{ name: 'MockCompass', path: '/' }, { name: 'Band Calculator', path: '/ielts-band-calculator/' }, { name: 'Validity Calculator', path: '/ielts-score-validity-calculator/' }],
    faqs: [
      { q: 'How long is an IELTS test score valid?', a: 'Official IELTS Test Report Forms (TRFs) are generally recommended as valid for 2 years from the test date, because English proficiency can change over time.' },
      { q: 'Do all organizations strictly enforce the 2-year expiry?', a: 'Most universities and immigration bodies (such as IRCC, UKVI, and Australia Home Affairs) enforce the 2-year rule strictly — though some employers or institutions grant exceptions if you show continuous English study or work.' },
    ],
    bodyHtml: `
      <section class="card">
        <h2>Calculate Your Expiry Date</h2>
        <label for="val-date" style="display:block;font-weight:700;margin-bottom:6px;">Your Official IELTS Test Date</label>
        <input id="val-date" type="date" />
        <div class="calc-out" id="val-out">Pick a test date to calculate expiry.</div>
        <p style="font-size:13px;color:var(--muted);margin-top:8px;">Tip: Many admissions offices check validity on the application submission date or visa lodging date, not just when you start classes.</p>
      </section>
      <div class="cta-row"><a class="cta" href="/ielts-one-skill-retake-guide/">Need to Retake One Skill?</a><a class="cta ghost" href="/ielts-30-day-study-plan/">30-Day Prep Plan</a></div>
      <script>
        (function(){
          var inp=document.getElementById('val-date'), out=document.getElementById('val-out');
          var d=new Date(); d.setFullYear(d.getFullYear()-1);
          inp.value=d.toISOString().slice(0,10);
          function upd(){
            if(!inp.value){out.textContent='Pick a test date to calculate expiry.';return;}
            var parts=inp.value.split('-').map(Number);
            var exp=new Date(Date.UTC(parts[0]+2,parts[1]-1,parts[2]));
            var now=new Date(); var today=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()));
            var days=Math.round((exp-today)/86400000);
            var fmt=exp.toISOString().slice(0,10);
            out.textContent=days>=0?'Valid until '+fmt+' ('+days+' day'+(days===1?'':'s')+' left)':'Expired on '+fmt+' ('+Math.abs(days)+' day'+(Math.abs(days)===1?'':'s')+' ago)';
          }
          inp.addEventListener('change',upd); upd();
        })();
      </script>`,
  })
);
addUrl('/ielts-score-validity-calculator/', 'monthly', '0.8');

// P7: /ielts-reading-yes-no-not-given/
writePage(
  'ielts-reading-yes-no-not-given',
  renderLayout({
    title: 'IELTS Reading YNNG & Summary Guide | MockCompass',
    description: 'Master Yes/No/Not Given (YNNG), Matching Information, and Summary Completion in Academic IELTS Reading with clear rules and real practice test launchers.',
    canonicalPath: '/ielts-reading-yes-no-not-given/',
    badge: 'Reading Question-Type Guide',
    h1: 'Yes / No / Not Given, Matching Information & Summary Completion',
    lead: 'Complete your Academic Reading toolkit beyond True/False/Not Given: learn how YNNG tests writer opinion, how Matching Information breaks text order, and how to solve Summary Completion word limits cleanly.',
    breadcrumbs: [{ name: 'MockCompass', path: '/' }, { name: 'Reading Practice', path: '/ielts-reading-practice/' }, { name: 'YNNG & Other Types', path: '/ielts-reading-yes-no-not-given/' }],
    faqs: [
      { q: 'What is the difference between T/F/NG and Y/N/NG?', a: 'True/False/Not Given checks objective facts stated in the passage. Yes/No/Not Given checks the writer’s opinions, claims, or beliefs — never write "TRUE" when the sheet asks for "YES".' },
      { q: 'Are Matching Information answers in passage order?', a: 'No. Unlike TFNG and Summary Completion, Matching Information ("which paragraph contains...") jumps across paragraphs, so scan nouns and synonyms across the whole text.' },
    ],
    bodyHtml: `
      <section class="card"><h2>Quick Comparison Table</h2><table><thead><tr><th>Question Type</th><th>In Order?</th><th>#1 Trap to Avoid</th></tr></thead><tbody>
        <tr><td><strong>Yes / No / Not Given</strong></td><td>Usually yes</td><td>Confusing writer’s view with a neutral fact</td></tr>
        <tr><td><strong>Matching Information</strong></td><td>No</td><td>Picking a paragraph just because one keyword repeats</td></tr>
        <tr><td><strong>Summary Completion</strong></td><td>Usually yes</td><td>Exceeding the word limit or breaking grammar agreement</td></tr>
      </tbody></table></section>
      <div class="grid-2">
        <section class="card"><h2>Practice YNNG (Real Tests)</h2><ul class="list">${ynngTests.map((x) => `<li><a href="/?view=reading&series=${x.series}&test=${x.test}&part=${x.part}" style="color:var(--green);font-weight:700;text-decoration:none;">Series ${x.series} Test ${x.test} · P${x.part}</a> — ${esc(x.title)}</li>`).join('')}</ul></section>
        <section class="card"><h2>Practice Summary &amp; Matching Info</h2><ul class="list">${[...summaryTests.slice(0, 2), ...matchInfoTests.slice(0, 2)].map((x) => `<li><a href="/?view=reading&series=${x.series}&test=${x.test}&part=${x.part}" style="color:var(--green);font-weight:700;text-decoration:none;">Series ${x.series} Test ${x.test} · P${x.part}</a> — ${esc(x.title)}</li>`).join('')}</ul></section>
      </div>`,
  })
);
addUrl('/ielts-reading-yes-no-not-given/', 'monthly', '0.8');

// P8: /ielts-listening-map-labelling/
writePage(
  'ielts-listening-map-labelling',
  renderLayout({
    title: 'IELTS Listening Map Labelling Guide | MockCompass',
    description: 'Master IELTS Listening map and diagram labelling with essential direction phrases, distractor traps, and free synced audio maps.',
    canonicalPath: '/ielts-listening-map-labelling/',
    badge: 'Listening Strategy Guide',
    h1: 'IELTS Listening: Map, Plan & Diagram Labelling',
    lead: 'Map labelling usually appears in Part 2 and rewards calm orientation. Spend your 30-second reading pause locating the entrance, compass points, and road names before the speaker moves.',
    breadcrumbs: [{ name: 'MockCompass', path: '/' }, { name: 'Listening Practice', path: '/ielts-listening-practice/' }, { name: 'Map Labelling', path: '/ielts-listening-map-labelling/' }],
    faqs: [
      { q: 'What is the most common mistake in Listening map labelling?', a: 'Losing track of the starting point or ignoring left/right orientation relative to the direction the speaker is walking — not just top/bottom of the screen.' },
    ],
    bodyHtml: `
      <section class="card"><h2>Essential Direction &amp; Location Phrases</h2><div class="chips">
        <span class="chip">opposite / facing</span><span class="chip">adjacent to / beside</span><span class="chip">just past the junction</span><span class="chip">far corner / north-west</span><span class="chip">running parallel to</span><span class="chip">fork in the road</span><span class="chip">dead end / cul-de-sac</span><span class="chip">overlooking the river</span><span class="chip">take the first turning</span><span class="chip">roundabout</span>
      </div></section>
      <section class="card"><h2>Real Listening Map / Diagram Tests to Practice</h2><ul class="list">${mapTests.map((x) => `<li><a href="/?view=listening&series=${x.series}&test=${x.test}&part=${x.part}" style="color:var(--brand);font-weight:700;text-decoration:none;">Series ${x.series} Test ${x.test} · Part ${x.part}</a> — ${esc(x.title)}</li>`).join('')}</ul></section>`,
  })
);
addUrl('/ielts-listening-map-labelling/', 'monthly', '0.8');

// P9: /ielts-writing-task-1-charts/
writePage(
  'ielts-writing-task-1-charts',
  renderLayout({
    title: 'IELTS Writing Task 1 Chart Types Cheat Sheet | MockCompass',
    description: 'Complete cheat sheet for every Academic IELTS Writing Task 1 visual: line graphs, bar charts, pie charts, tables, maps, process diagrams, and mixed charts.',
    canonicalPath: '/ielts-writing-task-1-charts/',
    badge: 'Writing Task 1 · All 6 Types',
    h1: 'All 6 Academic IELTS Writing Task 1 Visual Types',
    lead: 'Every Task 1 prompt fits one of six visual families. Match the right tense, grouping logic, and Overview sentence in under 60 seconds.',
    breadcrumbs: [{ name: 'MockCompass', path: '/' }, { name: 'Writing Practice', path: '/ielts-writing-practice/' }, { name: 'All Chart Types', path: '/ielts-writing-task-1-charts/' }],
    faqs: [
      { q: 'Which tense should I use for process diagrams and maps?', a: 'Natural or man-made processes with no dates use Present Simple passive (e.g., "is crushed, are transported"). Maps showing past to present use Past Simple and Present Perfect; future plans use "will be / is projected to be".' },
    ],
    bodyHtml: `
      <section class="card"><h2>Quick Strategy Matrix</h2><table><thead><tr><th>Visual Type</th><th>Primary Verb / Tense Focus</th><th>Best Overview Angle</th></tr></thead><tbody>
        <tr><td><strong>Line Graph</strong></td><td>Trend verbs (<em>surged, levelled off, dipped</em>)</td><td>Overall rise/fall &amp; clear leader across time</td></tr>
        <tr><td><strong>Bar Chart</strong></td><td>Comparison + trend (if dated)</td><td>Highest vs lowest categories &amp; biggest gap</td></tr>
        <tr><td><strong>Pie Chart</strong></td><td>Proportions (<em>accounted for, constituted</em>)</td><td>Dominant share vs smallest slice</td></tr>
        <tr><td><strong>Table</strong></td><td>Grouping extreme rows/columns</td><td>Top/bottom performers — never list every cell</td></tr>
        <tr><td><strong>Map</strong></td><td>Spatial &amp; passive (<em>was demolished, converted into</em>)</td><td>Degree of urbanization / main structural shifts</td></tr>
        <tr><td><strong>Process Diagram</strong></td><td>Sequencing + passive (<em>subsequently, once dried</em>)</td><td>Total stages, start point &amp; final output</td></tr>
      </tbody></table></section>
      <div class="cta-row"><a class="cta amber" href="/?view=writing&series=1&test=1&task=1">Practice Task 1 Now →</a><a class="cta ghost" href="/ielts-writing-task-1-academic-guide/">4-Paragraph Overview Formula</a></div>`,
  })
);
addUrl('/ielts-writing-task-1-charts/', 'monthly', '0.8');

// P10: /ielts-one-skill-retake-guide/
writePage(
  'ielts-one-skill-retake-guide',
  renderLayout({
    title: 'IELTS One Skill Retake Rules & Guide | MockCompass',
    description: 'How IELTS One Skill Retake works: 60-day window, computer-delivered rules, updated scores, and university/visa acceptance checks.',
    canonicalPath: '/ielts-one-skill-retake-guide/',
    badge: 'Exam Policy Guide · OSR',
    h1: 'IELTS One Skill Retake (OSR): Rules & Checklist',
    lead: 'Missed your target band in just one paper (like Writing 6.5 instead of 7.0)? Understand how One Skill Retake works before spending money on a full retake.',
    breadcrumbs: [{ name: 'MockCompass', path: '/' }, { name: 'One Skill Retake Guide', path: '/ielts-one-skill-retake-guide/' }],
    faqs: [
      { q: 'Who is eligible for IELTS One Skill Retake?', a: 'Availability varies by country and test centre. In general, you must have taken a full computer-delivered IELTS test at an eligible centre and book the single-skill retake within 60 days of the original test date.' },
      { q: 'Do all universities and immigration authorities accept OSR?', a: 'Not all do. Acceptance varies by country, visa subclass, and university faculty — always confirm directly on the official receiving institution website before booking OSR.' },
    ],
    bodyHtml: `
      <section class="card"><h2>Before You Book: 4-Point Checklist</h2><ul class="list">
        <li><strong>1. Full CD-IELTS First:</strong> Paper-based test results generally cannot use One Skill Retake.</li>
        <li><strong>2. Within 60 Days:</strong> Book and sit your retake within 60 days of your original full test date (only one skill per full test).</li>
        <li><strong>3. Fresh Test Report Form:</strong> You receive a new TRF showing your updated single skill, the 3 original skills, and the recalculated overall band.</li>
        <li><strong>4. Confirm Acceptance First:</strong> Always double-check whether your exact university or visa office accepts OSR before paying.</li>
      </ul></section>
      <div class="cta-row"><a class="cta" href="/ielts-score-validity-calculator/">Check Score Expiry Date</a><a class="cta amber" href="/ielts-writing-checker-free/">Drill Your Weakest Skill</a></div>`,
  })
);
addUrl('/ielts-one-skill-retake-guide/', 'monthly', '0.8');

// P11: /ielts-sample-paper/
writePage(
  'ielts-sample-paper',
  renderLayout({
    title: 'Free IELTS Sample Papers & Mock Tests | MockCompass',
    description: 'Practice 84 Academic IELTS sample papers online: timed Listening, Reading, Writing, and Speaking with answer keys and zero downloads.',
    canonicalPath: '/ielts-sample-paper/',
    badge: 'Sample Papers · 84 Full Sets',
    h1: 'Free Academic IELTS Sample Papers Online',
    lead: 'Instead of juggling static sample paper PDFs and separate MP3 files, launch any of 84 full Academic test sets (Series 1–21) directly in your browser with official timers, synced audio, and instant scoring.',
    breadcrumbs: [{ name: 'MockCompass', path: '/' }, { name: 'Sample Papers', path: '/ielts-sample-paper/' }],
    faqs: [
      { q: 'Are these official released past papers?', a: 'MockCompass is an independent practice platform providing Academic IELTS practice sets modeled on official format and timing across Series 1–21. For official co-owner samples, also check ielts.org, British Council, and IDP IELTS.' },
      { q: 'Can I practice just one section from a sample paper?', a: 'Yes. Every test page lets you open Listening, Reading, Writing, or Speaking separately — or jump directly to Passage 1, 2, or 3.' },
    ],
    bodyHtml: `
      <div class="cta-row"><a class="cta" href="/ielts-tests/">Browse All 84 Test Sets →</a><a class="cta ghost" href="/ielts-tests/series-21/">Jump to Series 21</a><a class="cta ghost" href="/ielts-tests/series-1/">Start at Series 1</a></div>
      <section class="card"><h2>Featured Recent Series</h2><div class="grid">
        ${[21, 20, 19, 18, 17, 16].map((s) => `<a class="tile" href="/ielts-tests/series-${s}/"><strong>Series ${s} (Tests 1–4)</strong><span>4 Listening · 4 Reading · 4 Writing · 4 Speaking</span></a>`).join('')}
      </div></section>`,
  })
);
addUrl('/ielts-sample-paper/', 'weekly', '0.85');

// P12: /ielts-practice-at-home/
writePage(
  'ielts-practice-at-home',
  renderLayout({
    title: 'How to Practice IELTS at Home Free | MockCompass',
    description: 'Guide to practicing IELTS at home without coaching: realistic timing, phone vs laptop tips, daily routine, and breaking Band 6.5 plateaus.',
    canonicalPath: '/ielts-practice-at-home/',
    badge: 'Self-Study Guide · Zero Coaching',
    h1: 'How to Practice IELTS at Home for Free',
    lead: 'You do not need expensive coaching to raise your Academic IELTS band. You need strict exam timing, honest error tracking, and consistent daily practice across all four papers.',
    breadcrumbs: [{ name: 'MockCompass', path: '/' }, { name: 'Practice at Home', path: '/ielts-practice-at-home/' }],
    faqs: [
      { q: 'Can I get Band 7.5 or 8.0 studying at home without coaching?', a: 'Yes — if you already have strong baseline English and follow disciplined timed mocks, active mistake analysis, and realistic feedback loops for Writing and Speaking.' },
      { q: 'Should I practice IELTS on my phone or a laptop?', a: 'Mobile Split View on MockCompass is great for daily reading drills, vocab reviews, and commuting. However, before a computer-delivered exam, always run your final full mocks on a laptop or desktop with a physical keyboard and headphones.' },
      { q: 'My exam is in 1 week — what should I do at home?', a: 'Stop memorizing random word lists. Run 2–3 full timed mocks, review every wrong Reading/Listening trap, drill Task 1 Overview + Task 2 thesis clarity, and time 5–6 Speaking Part 2 cue cards out loud.' },
    ],
    bodyHtml: `
      <section class="card"><h2>Simple Daily 2-Hour Home Routine</h2><ul class="list">
        <li><strong>0:00–0:35 — Listening or Reading Drill:</strong> Run 1 timed passage or full Listening test. Log <em>why</em> every wrong answer tricked you (spelling, qualifier, paraphrase, or time pressure).</li>
        <li><strong>0:35–1:25 — Writing Focus:</strong> Alternate 1 Task 1 report (20 min) and 1 Task 2 essay (40 min) with spellcheck OFF. Save the feedback and rewrite weak sentences.</li>
        <li><strong>1:25–1:45 — Speaking Out Loud:</strong> Do 1 Part 1 set or 1 sealed Part 2 cue card (1m prep + 2:15 talk). Check filler words and pace.</li>
        <li><strong>1:45–2:00 — Vocabulary Review:</strong> Review saved flashcards from passages you actually read today instead of generic 3,000-word PDFs.</li>
      </ul></section>
      <div class="cta-row"><a class="cta" href="/ielts-30-day-study-plan/">Open Interactive 30-Day Plan →</a><a class="cta ghost" href="/ielts-typing-speed-test/">Check Typing Speed</a></div>`,
  })
);
addUrl('/ielts-practice-at-home/', 'monthly', '0.85');

// P13: /ielts-books-interactive-guide/ (DMCA-SAFE PDF-SEARCHER CONVERSION HUB!)
writePage(
  'ielts-books-interactive-guide',
  renderLayout({
    title: 'IELTS Books & PDF Guide (Interactive) | MockCompass',
    description: 'Searching for free IELTS book PDFs? See which official books help and why interactive, auto-scored online tests often beat static PDFs and MP3 files.',
    canonicalPath: '/ielts-books-interactive-guide/',
    badge: 'DMCA-Safe Guide · PDF vs Interactive',
    h1: 'IELTS Books & PDFs vs. Interactive Online Practice',
    lead: 'Most students search for “IELTS book PDF” because they want structured, zero-cost practice they can carry anywhere. MockCompass never hosts pirated books — instead, here is how to choose legal materials and why interactive browser practice saves hours every week.',
    breadcrumbs: [{ name: 'MockCompass', path: '/' }, { name: 'Books & PDF Guide', path: '/ielts-books-interactive-guide/' }],
    faqs: [
      { q: 'Does MockCompass provide free downloadable Cambridge IELTS book PDFs?', a: 'No. We respect copyright and do not host or link pirated PDFs. Use official purchased copies, your local library, or free official samples from ielts.org, British Council, and IDP — plus MockCompass for interactive timed browser practice.' },
      { q: 'Why do many students prefer interactive mock tests over PDFs?', a: 'With a PDF you constantly scroll between passage and questions, manage a separate stopwatch and MP3 player, flip to the back to grade yourself, and get zero Writing or Speaking feedback. Interactive practice handles all of that automatically.' },
    ],
    bodyHtml: `
      <section class="card">
        <h2>Static PDF vs. MockCompass Interactive Workspace</h2>
        <table><thead><tr><th>Task</th><th>Static PDF + MP3</th><th>MockCompass</th></tr></thead><tbody>
          <tr><td><strong>Reading Layout</strong></td><td>Zoom &amp; scroll up/down repeatedly</td><td>Resizable Split View (desktop &amp; mobile)</td></tr>
          <tr><td><strong>Audio &amp; Review</strong></td><td>Scrub blindly in a separate MP3 app</td><td>Built-in player + synced click-to-seek transcript</td></tr>
          <tr><td><strong>Scoring &amp; Band</strong></td><td>Check back page &amp; count manually</td><td>Instant auto-scoring + official band chart</td></tr>
          <tr><td><strong>Writing &amp; Speaking</strong></td><td>Blank paper, zero feedback</td><td>Spellcheck-off timer, cue card reveal &amp; rubric review</td></tr>
          <tr><td><strong>Progress History</strong></td><td>Scattered notes &amp; forgotten scores</td><td>Saved history, notes, vocab &amp; streak calendar</td></tr>
        </tbody></table>
      </section>
      <div class="warn-box"><strong>Copyright &amp; Safety Note:</strong> Avoid random Telegram or Google Drive “PDF + crack” downloads — they frequently contain outdated keys, missing pages, or unsafe files. Official free samples are always safe at ielts.org, British Council, and IDP IELTS.</div>
      <div class="cta-row"><a class="cta" href="/ielts-tests/">Try Interactive Practice Free (84 Tests) →</a></div>`,
  })
);
addUrl('/ielts-books-interactive-guide/', 'weekly', '0.85');

// P14: /ielts-speaking-partner-guide/
writePage(
  'ielts-speaking-partner-guide',
  renderLayout({
    title: 'IELTS Speaking Partner & Solo Guide | MockCompass',
    description: 'No IELTS speaking partner? Learn where to find reliable partners plus a proven solo Speaking routine with timers, transcripts & cue cards.',
    canonicalPath: '/ielts-speaking-partner-guide/',
    badge: 'Speaking Guide · Solo & Partner',
    h1: 'How to Find a Free IELTS Speaking Partner (or Practice Solo)',
    lead: 'Waiting for a partner who cancels at the last minute stalls your prep. Combine free language-exchange options with a daily 15-minute solo simulator loop so you speak out loud every single day.',
    breadcrumbs: [{ name: 'MockCompass', path: '/' }, { name: 'Speaking Practice', path: '/ielts-speaking-practice/' }, { name: 'Speaking Partner Guide', path: '/ielts-speaking-partner-guide/' }],
    faqs: [
      { q: 'Can I prepare for IELTS Speaking without a partner?', a: 'Yes. Using timed prompts, recording your voice, checking your transcript for filler words and grammar repetition, and practicing 2-minute Part 2 monologues builds strong fluency solo.' },
      { q: 'Where do students find free Speaking practice partners?', a: 'Common free options include r/IELTS study partner threads, university English clubs, Discord IELTS servers, and language-exchange apps like Tandem or HelloTalk. Always keep personal contact info private when practicing with strangers online.' },
    ],
    bodyHtml: `
      <section class="card"><h2>The 15-Minute Daily Solo Speaking Loop</h2><ul class="list">
        <li><strong>Minutes 0–3 (Part 1):</strong> Answer 3–4 short personal questions naturally (15–25s each — don’t give 1-word answers or 2-minute speeches).</li>
        <li><strong>Minutes 3–7 (Part 2):</strong> Take 1 silent minute to jot 4–5 keywords, then speak for a full 2 minutes without restarting.</li>
        <li><strong>Minutes 7–11 (Part 3):</strong> Push into abstract ideas (45–60s/Q) using <em>Reason → Example → Broader impact</em>.</li>
        <li><strong>Minutes 11–15 (Review):</strong> Read your live transcript. Spot repeated words, long hesitations, and verb-tense slips, then retry your weakest answer once.</li>
      </ul></section>
      <div class="cta-row"><a class="cta purple" href="/ielts-speaking-simulator-free/">Start Solo Speaking Simulator →</a><a class="cta ghost" href="/ielts-speaking-part-2-cue-cards/">Pick From 84 Cue Cards</a></div>`,
  })
);
addUrl('/ielts-speaking-partner-guide/', 'monthly', '0.8');

// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
writePage(
  'ielts-band-calculator',
  renderLayout({
    title: 'IELTS Band Score Calculator | MockCompass',
    description: 'Calculate your IELTS overall band from raw Listening & Reading scores (0–40) plus Writing & Speaking using official .25 / .75 rounding.',
    canonicalPath: '/ielts-band-calculator/',
    badge: 'Interactive Tool · Official Rounding',
    h1: 'Free IELTS Band Score Calculator & Conversion Table',
    lead: 'Convert Academic Listening and Reading raw scores (0–40) into bands and calculate your official overall IELTS score (0.0–9.0) instantly — .25 rounds up to .5, and .75 rounds up to the next whole band.',
    breadcrumbs: [{ name: 'MockCompass', path: '/' }, { name: 'Band Calculator', path: '/ielts-band-calculator/' }],
    faqs: [
      { q: 'Does an average of 6.25 become Band 6.5?', a: 'Yes. Under official IELTS rounding rules, .25 rounds up to .5, so 6.25 becomes Band 6.5.' },
      { q: 'Does an average of 6.75 become Band 7.0?', a: 'Yes. Under official IELTS rounding rules, .75 rounds up to the next whole band, so 6.75 becomes Band 7.0.' },
      { q: 'How do I calculate raw Listening or Reading scores?', a: 'Enter your correct answers out of 40 below or open the full interactive calculator inside MockCompass.' },
    ],
    bodyHtml: `
      <section class="card">
        <h2>Instant Overall Band Calculator</h2>
        <div class="calc-grid">
          <label>Listening (0–40)<input id="bc-l" type="number" min="0" max="40" value="32" /></label>
          <label>Reading (0–40)<input id="bc-r" type="number" min="0" max="40" value="31" /></label>
          <label>Writing (0–9)<input id="bc-w" type="number" min="0" max="9" step="0.5" value="6.5" /></label>
          <label>Speaking (0–9)<input id="bc-s" type="number" min="0" max="9" step="0.5" value="7" /></label>
        </div>
        <div class="calc-out" id="bc-out">Overall Band: 7.0</div>
      </section>
      <div class="cta-row"><a class="cta" href="/?view=calculator">Open Full Interactive Calculator →</a><a class="cta ghost" href="/ielts-to-clb-calculator/">Convert IELTS to CLB</a></div>
      <section class="card">
        <h2>Quick Raw Score Conversion</h2>
        <p><strong>Listening:</strong> 39–40 = 9.0 | 37–38 = 8.5 | 35–36 = 8.0 | 32–34 = 7.5 | 30–31 = 7.0 | 26–29 = 6.5 | 23–25 = 6.0.</p>
        <p><strong>Academic Reading:</strong> 39–40 = 9.0 | 37–38 = 8.5 | 35–36 = 8.0 | 33–34 = 7.5 | 30–32 = 7.0 | 27–29 = 6.5 | 23–26 = 6.0.</p>
      </section>
      <script>
        (function(){
          function lBand(n){var t=[[39,9],[37,8.5],[35,8],[32,7.5],[30,7],[26,6.5],[23,6],[18,5.5],[16,5],[13,4.5],[10,4],[8,3.5],[6,3],[4,2.5]];for(var i=0;i<t.length;i++)if(n>=t[i][0])return t[i][1];return 0;}
          function rBand(n){var t=[[39,9],[37,8.5],[35,8],[33,7.5],[30,7],[27,6.5],[23,6],[19,5.5],[15,5],[13,4.5],[10,4],[8,3.5],[6,3],[4,2.5]];for(var i=0;i<t.length;i++)if(n>=t[i][0])return t[i][1];return 0;}
          function roundIelts(avg){var w=Math.floor(avg),d=avg-w;if(d>=0.75)return w+1;if(d>=0.25)return w+0.5;return w;}
          function upd(){
            var lb=lBand(Math.max(0,Math.min(40,+document.getElementById('bc-l').value||0)));
            var rb=rBand(Math.max(0,Math.min(40,+document.getElementById('bc-r').value||0)));
            var wb=Math.max(0,Math.min(9,+document.getElementById('bc-w').value||0));
            var sb=Math.max(0,Math.min(9,+document.getElementById('bc-s').value||0));
            var avg=(lb+rb+wb+sb)/4, ov=roundIelts(avg);
            document.getElementById('bc-out').textContent='L '+lb.toFixed(1)+' · R '+rb.toFixed(1)+' · W '+wb.toFixed(1)+' · S '+sb.toFixed(1)+' (avg '+avg.toFixed(3)+')  →  Overall Band '+ov.toFixed(1);
          }
          ['bc-l','bc-r','bc-w','bc-s'].forEach(function(id){document.getElementById(id).addEventListener('input',upd);});
          upd();
        })();
      </script>`,
  })
);

// ---------------------------------------------------------------------------
// 6. CROSS-LINK EXISTING CORE SKILL PAGES TO /ielts-tests/ & GUIDES
// ---------------------------------------------------------------------------
const SKILL_CROSS_LINK_BOX = `    <section id="mc-seo-hub-box" class="card" style="background:#f8fafc;">
      <h2>Browse All 84 Tests, Tools &amp; Strategy Guides</h2>
      <p style="font-size:14px;">
        <a href="/ielts-tests/" style="color:#0284c7;font-weight:700;">All 84 Mock Tests (Series 1–21)</a> ·
        <a href="/ielts-mock-test-free/" style="color:#0284c7;font-weight:700;">Free Full Mock Test</a> ·
        <a href="/ielts-online-tests-alternative/" style="color:#0284c7;font-weight:700;">IOT &amp; Jumpinto Alternative</a> ·
        <a href="/ielts-sample-paper/" style="color:#0284c7;font-weight:700;">Sample Papers</a> ·
        <a href="/ielts-books-interactive-guide/" style="color:#0284c7;font-weight:700;">Books vs Interactive</a> ·
        <a href="/ielts-practice-at-home/" style="color:#0284c7;font-weight:700;">Practice at Home</a> ·
        <a href="/computer-delivered-ielts-practice/" style="color:#0284c7;font-weight:700;">CD-IELTS Simulator</a> ·
        <a href="/ielts-typing-speed-test/" style="color:#0284c7;font-weight:700;">Typing Speed Test</a> ·
        <a href="/ielts-reading-true-false-not-given/" style="color:#0284c7;font-weight:700;">T/F/NG Guide</a> ·
        <a href="/ielts-reading-yes-no-not-given/" style="color:#0284c7;font-weight:700;">YNNG &amp; Summary</a> ·
        <a href="/ielts-listening-map-labelling/" style="color:#0284c7;font-weight:700;">Map Labelling</a> ·
        <a href="/ielts-listening-score-chart/" style="color:#0284c7;font-weight:700;">Listening Chart</a> ·
        <a href="/ielts-reading-score-chart/" style="color:#0284c7;font-weight:700;">Reading Chart</a> ·
        <a href="/ielts-writing-checker-free/" style="color:#0284c7;font-weight:700;">Free Writing Checker</a> ·
        <a href="/ielts-writing-task-1-charts/" style="color:#0284c7;font-weight:700;">Task 1 Chart Types</a> ·
        <a href="/ielts-speaking-simulator-free/" style="color:#0284c7;font-weight:700;">Speaking Simulator</a> ·
        <a href="/ielts-speaking-partner-guide/" style="color:#0284c7;font-weight:700;">Speaking Partner Guide</a> ·
        <a href="/ielts-speaking-part-2-cue-cards/" style="color:#0284c7;font-weight:700;">84 Cue Cards</a> ·
        <a href="/ielts-to-clb-calculator/" style="color:#0284c7;font-weight:700;">IELTS to CLB</a> ·
        <a href="/ielts-to-cefr-converter/" style="color:#0284c7;font-weight:700;">IELTS to CEFR</a> ·
        <a href="/ielts-score-validity-calculator/" style="color:#0284c7;font-weight:700;">2-Year Expiry</a> ·
        <a href="/ielts-one-skill-retake-guide/" style="color:#0284c7;font-weight:700;">One Skill Retake</a> ·
        <a href="/ielts-30-day-study-plan/" style="color:#0284c7;font-weight:700;">30-Day Study Plan</a>
      </p>
    </section>`;

for (const slug of [
  'ielts-listening-practice',
  'ielts-reading-practice',
  'ielts-writing-practice',
  'ielts-speaking-practice',
]) {
  const file = path.join(PUBLIC_DIR, slug, 'index.html');
  if (!fs.existsSync(file)) continue;
  let html = fs.readFileSync(file, 'utf8');
  const existingRe = /    <section(?: id="mc-seo-hub-box")? class="card" style="background:#f8fafc;">[\s\S]*?<\/section>/;
  if (existingRe.test(html)) {
    html = html.replace(existingRe, SKILL_CROSS_LINK_BOX);
  } else {
    html = html.replace('  </main>', `${SKILL_CROSS_LINK_BOX}\n  </main>`);
  }
  fs.writeFileSync(file, html, 'utf8');
}

// ---------------------------------------------------------------------------
// 7. WRITE sitemap.xml (126 URLs), llms.txt & IndexNow key file
// ---------------------------------------------------------------------------
const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapUrls
  .map(
    (u) => `  <url>
    <loc>${BASE_URL}${u.loc}</loc>
    <lastmod>${TODAY}</lastmod>
    <changefreq>${u.freq}</changefreq>
    <priority>${u.prio}</priority>
  </url>`
  )
  .join('\n')}
</urlset>
`;
fs.writeFileSync(path.join(PUBLIC_DIR, 'sitemap.xml'), sitemapXml, 'utf8');

const llmsTxt = `# MockCompass (mockcompass.app)

> MockCompass is a free, ad-free Academic IELTS practice platform where students start all 84 complete mock tests instantly — zero banner ads, zero paywalls, no forced sign-up. It combines realistic computer-delivered exam tools, mobile Split View Reading, synced click-to-seek Listening transcripts, saved 4-criterion Writing & Speaking feedback, calculators, and optional Google cloud sync in one calm workspace.

## Why Students Love MockCompass
- **Instant Free Access to 84 Full Tests (Series 1–21):** 336 Listening parts, 252 Reading passages, 168 Writing tasks, and 252 Speaking parts — open any section immediately as a guest.
- **Built for Both Desktop & Mobile:** Resizable Split View Reading (side-by-side on desktop, 3-tab Split View on phones!), crisp typography, and S–XL font sizing so you stop scrolling back and forth.
- **Smarter Reading & Vocab Retention:** Blue/yellow/green highlights, built-in Bengali / Hindi / Urdu glossaries, one-tap word saving, and spaced-repetition SM-2 flashcards.
- **True CD-IELTS Exam Mode:** Official Black-on-Yellow and Yellow-on-Black high-contrast themes, spellcheck OFF Writing editor with zoomable Task 1 charts, and a built-in **Typing Speed Lab** (WPM & accuracy).
- **Synced Listening Studio:** Multi-accent audio, HD map diagrams, reading-break markers, and click-to-seek synced transcripts.
- **Realistic Speaking Simulator:** Part 1 warm-ups, sealed Part 2 cue card reveal with British examiner briefing audio, 1-minute silent prep + 2:15 talk timer, Part 3 follow-ups, live speech-to-text captions, WPM/filler tracking, and private on-device audio recording (raw voice stays right in your browser).
- **Saved Progress & Motivation:** Per-task saved Writing & Speaking reviews, daily fire streak calendar, target band goal tracker (6.0–9.0), study notes, and free Google Sign-In cloud sync across phone and laptop.
- **Zero-Cost Utility Tools:** Official Band Score Calculator, IELTS-to-CLB (Canada PR), IELTS-to-CEFR (+ TOEFL/PTE/DET guide), 2-Year Score Expiry Calculator, and an auto-saved 30-Day Study Plan.

## Core Hubs & Tools
- [Home & Interactive Practice App](${BASE_URL}/)
- [All 84 Academic IELTS Tests Directory](${BASE_URL}/ielts-tests/): Searchable index of Series 1–21 (Tests 1–4 each) with passage titles, Writing prompts, and Speaking cue cards.
- [Free Full Academic IELTS Mock Test](${BASE_URL}/ielts-mock-test-free/)
- [Ad-Free Alternative to IELTS Online Tests & Jumpinto](${BASE_URL}/ielts-online-tests-alternative/)
- [Free Academic IELTS Sample Papers](${BASE_URL}/ielts-sample-paper/)
- [IELTS Books & PDF Guide (Interactive Alternative)](${BASE_URL}/ielts-books-interactive-guide/)
- [How to Practice IELTS at Home Free](${BASE_URL}/ielts-practice-at-home/)
- [Computer-Delivered IELTS Practice Simulator](${BASE_URL}/computer-delivered-ielts-practice/)
- [CD-IELTS Typing Speed Test (WPM & Accuracy)](${BASE_URL}/ielts-typing-speed-test/)
- [IELTS Band Score Calculator](${BASE_URL}/ielts-band-calculator/)
- [IELTS to CLB Calculator (Canada PR)](${BASE_URL}/ielts-to-clb-calculator/)
- [IELTS to CEFR Converter (+ TOEFL, PTE & DET)](${BASE_URL}/ielts-to-cefr-converter/)
- [IELTS Score Validity Calculator (2-Year Expiry)](${BASE_URL}/ielts-score-validity-calculator/)
- [IELTS One Skill Retake Rules & Checklist](${BASE_URL}/ielts-one-skill-retake-guide/)
- [Free 30-Day Academic IELTS Study Plan](${BASE_URL}/ielts-30-day-study-plan/)

## Skill Practice & Score Charts
- [IELTS Listening Practice Tests](${BASE_URL}/ielts-listening-practice/)
- [IELTS Listening Map & Plan Labelling Guide](${BASE_URL}/ielts-listening-map-labelling/)
- [IELTS Listening Band Score Chart (0–40)](${BASE_URL}/ielts-listening-score-chart/)
- [IELTS Reading Practice Tests](${BASE_URL}/ielts-reading-practice/)
- [IELTS Academic Reading Score Chart (0–40)](${BASE_URL}/ielts-reading-score-chart/)
- [IELTS Reading True / False / Not Given Guide](${BASE_URL}/ielts-reading-true-false-not-given/)
- [IELTS Reading Yes / No / Not Given, Matching Info & Summary](${BASE_URL}/ielts-reading-yes-no-not-given/)
- [IELTS Reading Matching Headings Method](${BASE_URL}/ielts-reading-matching-headings/)
- [IELTS Writing Practice & Band Review](${BASE_URL}/ielts-writing-practice/)
- [Free AI IELTS Writing Checker (Task 1 & 2)](${BASE_URL}/ielts-writing-checker-free/)
- [IELTS Writing Task 1 Academic Guide](${BASE_URL}/ielts-writing-task-1-academic-guide/)
- [IELTS Writing Task 1 Visual Chart Types](${BASE_URL}/ielts-writing-task-1-charts/)
- [IELTS Writing Task 2 Essay Types](${BASE_URL}/ielts-writing-task-2-essay-types/)
- [IELTS Speaking Mock Test Simulator](${BASE_URL}/ielts-speaking-practice/)
- [Free IELTS Speaking Simulator (Parts 1–3)](${BASE_URL}/ielts-speaking-simulator-free/)
- [Free IELTS Speaking Partner & Solo Guide](${BASE_URL}/ielts-speaking-partner-guide/)
- [84 IELTS Speaking Part 2 Cue Cards](${BASE_URL}/ielts-speaking-part-2-cue-cards/)
- [IELTS Speaking Band Descriptors](${BASE_URL}/ielts-speaking-score-band-descriptors/)

## Series & Passage Directories (${sitemapUrls.length} Static Pages)
- Includes **84 full Test overview pages** (\`/ielts-tests/series-X/test-Y/\`) and **252 dedicated Reading Passage overview pages** (\`/ielts-tests/series-X/test-Y/reading-passage-Z/\`) with exact titles, question-type chips, pacing guides, and direct Split View launchers.
${Array.from({ length: 21 }, (_, i) => `- [Academic IELTS Series ${i + 1} (Tests 1–4)](${BASE_URL}/ielts-tests/series-${i + 1}/)`).join('\n')}

## Trust & Legal
- [About MockCompass](${BASE_URL}/about/)
- [Privacy Policy & Terms](${BASE_URL}/privacy/)

## Disclaimer
MockCompass is an independent educational practice platform. It is not affiliated with, endorsed by, or approved by the British Council, IDP IELTS, or Cambridge University Press & Assessment.
`;
fs.writeFileSync(path.join(PUBLIC_DIR, 'llms.txt'), llmsTxt, 'utf8');
fs.writeFileSync(path.join(PUBLIC_DIR, `${INDEXNOW_KEY}.txt`), INDEXNOW_KEY, 'utf8');

// Full catalog markdown reference for AI search engines requesting /llms-full.txt
const llmsFull = [
  '# MockCompass — Full Academic IELTS Test Index (llms-full.txt)',
  '',
  '> Free, ad-free Academic IELTS practice platform (https://mockcompass.app/) with 84 complete mock tests across Series 1–21 (336 Listening parts, 252 Reading passages, 168 Writing tasks, 252 Speaking parts). Independent educational tool; not affiliated with British Council, IDP IELTS, or Cambridge.',
  '',
  '## Platform Highlights',
  '- Zero ads, zero paywalls, instant guest access with optional Google Sign-In cloud sync.',
  '- Desktop & mobile resizable Split View Reading, blue/yellow/green highlights, BN/HI/UR glossaries, SM-2 vocab flashcards.',
  '- Synced click-to-seek Listening transcripts, HD map diagrams, reading-break markers.',
  '- CD-IELTS spellcheck-OFF Writing workspace, zoomable Task 1 charts, Typing Speed Lab, saved 4-criterion band estimates.',
  '- Speaking Studio: Part 1 warm-ups, sealed Part 2 cue card reveal + British examiner briefing audio + 1m silent prep + 2:15 talk timer, Part 3 follow-ups, live captions, private local audio recording.',
  '- Tools: Band Calculator, IELTS-to-CLB, IELTS-to-CEFR, 2-Year Validity Calculator, 30-Day Study Plan.',
  '- Contact: hello@mockcompass.app | Builder: Shihab Miah | Repo: https://github.com/Shihab-Miah/mockcompass',
  '',
  '## Complete Test Directory (84 Tests)',
  ...catalog.flatMap((r) => {
    const rLines = (r.reading || []).map(
      (p) => `  - Reading P${p.part}: [${safeReadingTitle(p.title, r.series, r.test, p.part)}](${BASE_URL}/ielts-tests/series-${r.series}/test-${r.test}/reading-passage-${p.part}/) (${p.questions} Qs)`
    );
    const lTitles = (r.listening || []).map((p) => `P${p.part}: ${p.title}`).join(' | ');
    const w1 = (r.writing || []).find((w) => w.task === 1)?.title || 'Task 1';
    const w2 = (r.writing || []).find((w) => w.task === 2)?.title || 'Task 2';
    const cue = (r.speaking || []).find((p) => p.part === 2)?.title || 'Cue Card';
    return [
      `### Series ${r.series} Test ${r.test} — ${BASE_URL}/ielts-tests/series-${r.series}/test-${r.test}/`,
      ...rLines,
      `  - Listening: ${lTitles}`,
      `  - Writing T1: ${w1}`,
      `  - Writing T2: ${w2}`,
      `  - Speaking P2 Cue Card: ${cue}`,
      '',
    ];
  }),
].join('\n');
fs.writeFileSync(path.join(PUBLIC_DIR, 'llms-full.txt'), llmsFull, 'utf8');

// Also save the exact URL list for IndexNow submission
console.log(`Generated ${sitemapUrls.length} unique crawlable URLs + sitemap.xml + llms.txt + llms-full.txt + IndexNow key file.`);

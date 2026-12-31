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
const TODAY = '2026-12-31';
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

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function truncWord(s, max) {
  const clean = String(s ?? '').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const idx = cut.lastIndexOf(' ');
  return (idx > Math.floor(max * 0.5) ? cut.slice(0, idx) : cut).replace(/[,:;—–-]+$/, '').trim();
}

function writePage(relPath, html) {
  const full = path.join(PUBLIC_DIR, relPath, 'index.html');
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, html, 'utf8');
}

const SHARED_CSS = `
:root { color-scheme: light; --bg: #fff9f3; --surface: #ffffff; --text: #0f172a; --muted: #475569; --brand: #0284c7; --teal: #0d9488; --amber: #b45309; --green: #168053; --purple: #6d28d9; --border: #e2e8f0; }
* { box-sizing: border-box; }
body { margin: 0; font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; background: var(--bg); color: var(--text); line-height: 1.65; }
header { background: rgba(255,255,255,0.94); border-bottom: 1px solid var(--border); position: sticky; top: 0; z-index: 20; backdrop-filter: blur(8px); }
.wrap { max-width: 960px; margin: 0 auto; padding: 0 18px; }
.nav { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 58px; flex-wrap: wrap; padding: 8px 0; }
.brand { font-weight: 800; color: var(--text); text-decoration: none; display: inline-flex; align-items: center; gap: 9px; font-size: 16px; }
.brand img { width: 30px; height: 30px; border-radius: 8px; }
nav { display: flex; gap: 12px; flex-wrap: wrap; font-size: 13.5px; font-weight: 700; }
nav a { color: var(--muted); text-decoration: none; }
nav a:hover { color: var(--brand); }
.crumbs { font-size: 12.5px; color: var(--muted); margin: 18px 0 8px; display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.crumbs a { color: var(--brand); text-decoration: none; font-weight: 600; }
main { padding: 8px 0 56px; }
.badge { display: inline-block; background: #e0f2fe; color: #0369a1; border: 1px solid #bae6fd; font-size: 11.5px; font-weight: 800; text-transform: uppercase; letter-spacing: .04em; padding: 4px 11px; border-radius: 999px; }
h1 { font-size: clamp(26px, 4.5vw, 40px); line-height: 1.18; margin: 12px 0 14px; letter-spacing: -0.02em; }
h2 { margin: 0 0 10px; font-size: 20px; letter-spacing: -0.01em; }
h3 { margin: 12px 0 6px; font-size: 16px; }
.lead { font-size: 17px; color: #334155; margin: 0 0 20px; }
.cta-row { display: flex; flex-wrap: wrap; gap: 10px; margin: 14px 0 20px; }
.cta { display: inline-block; background: var(--brand); color: #fff; text-decoration: none; font-weight: 800; font-size: 14px; padding: 11px 20px; border-radius: 12px; box-shadow: 0 5px 14px rgba(2,132,199,.18); }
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
table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 14px; }
th, td { border: 1px solid var(--border); padding: 9px 11px; text-align: left; }
th { background: #f8fafc; font-weight: 800; }
tr:nth-child(even) td { background: #fcfcfd; }
input[type="search"], input[type="number"], select { width: 100%; max-width: 420px; padding: 10px 12px; border: 1px solid #cbd5e1; border-radius: 10px; font-size: 14.5px; background: #fff; color: var(--text); }
.calc-grid { display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); margin-top: 12px; }
.calc-out { margin-top: 14px; padding: 14px 16px; border-radius: 12px; background: #e0f2fe; border: 1px solid #7dd3fc; font-weight: 800; font-size: 18px; color: #0c4a6e; }
details { border-top: 1px solid var(--border); padding: 11px 0; }
details:first-of-type { border-top: none; padding-top: 4px; }
summary { font-weight: 700; cursor: pointer; color: var(--text); }
details p { margin: 8px 0 0; font-size: 14.5px; color: #334155; }
p { margin: 0 0 11px; color: #334155; }
p:last-child { margin-bottom: 0; }
.pager { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-top: 22px; }
footer { border-top: 1px solid var(--border); padding: 24px 0 42px; font-size: 13px; color: var(--muted); }
footer a { color: var(--brand); text-decoration: none; margin-right: 12px; font-weight: 600; display: inline-block; margin-bottom: 4px; }
.hub-links { margin-top: 22px; padding: 18px 20px; background: #f8fafc; border: 1px solid var(--border); border-radius: 14px; font-size: 13.5px; }
.hub-links a { color: var(--brand); text-decoration: none; font-weight: 700; margin-right: 12px; display: inline-block; margin-bottom: 4px; }
.check-row { display: flex; gap: 10px; align-items: flex-start; padding: 9px 0; border-top: 1px solid #f1f5f9; }
.check-row:first-child { border-top: none; }
.check-row input[type="checkbox"] { width: 18px; height: 18px; margin-top: 3px; accent-color: var(--teal); flex-shrink: 0; }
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
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1" />
  <link rel="canonical" href="${esc(canonical)}" />
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
  <link rel="manifest" href="/site.webmanifest" />
  <meta name="theme-color" content="#0284c7" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:url" content="${esc(canonical)}" />
  <meta property="og:type" content="${ogType}" />
  <meta property="og:site_name" content="MockCompass" />
  <meta property="og:image" content="${BASE_URL}/og-image.png" />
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
      <a class="brand" href="/"><img src="/favicon.svg" alt="MockCompass logo" /><span>MockCompass</span></a>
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
    ${bodyHtml}
    ${faqHtml}
    <div class="hub-links">
      <strong>Explore MockCompass:</strong><br />
      <a href="/ielts-tests/">All 84 Mock Tests (Series 1–21)</a>
      <a href="/ielts-mock-test-free/">Free Full Mock Test</a>
      <a href="/computer-delivered-ielts-practice/">CD-IELTS Practice</a>
      <a href="/ielts-reading-true-false-not-given/">T/F/NG Guide</a>
      <a href="/ielts-reading-matching-headings/">Matching Headings</a>
      <a href="/ielts-listening-score-chart/">Listening Score Chart</a>
      <a href="/ielts-reading-score-chart/">Reading Score Chart</a>
      <a href="/ielts-writing-task-1-academic-guide/">Writing Task 1 Guide</a>
      <a href="/ielts-writing-task-2-essay-types/">Writing Task 2 Guide</a>
      <a href="/ielts-speaking-part-2-cue-cards/">Speaking Cue Cards (84)</a>
      <a href="/ielts-speaking-score-band-descriptors/">Speaking Descriptors</a>
      <a href="/ielts-to-clb-calculator/">IELTS to CLB Calculator</a>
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
    title: 'All 84 Free Academic IELTS Mock Tests (Series 1–21) | MockCompass',
    description:
      'Browse all 84 free Academic IELTS practice tests (Series 1–21, Tests 1–4) covering Listening, Reading, Writing, and Speaking. Search by passage title, Writing prompt, or Speaking cue card.',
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
      const rTitles = (r.reading || []).map((p) => p.title).filter(Boolean);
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
      title: `Academic IELTS Series ${s} Practice Tests (Tests 1–4) | MockCompass`,
      description: `Free Academic IELTS Series ${s} mock tests (Tests 1–4) with Reading passages, Listening transcripts, Writing Task 1 & 2 topics, and Speaking Part 2 cue cards.`,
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
  const rTitles = (r.reading || []).map((p) => p.title).filter(Boolean);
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

  const desc = truncWord(
    `Free Academic IELTS Series ${s} Test ${t}: Reading (${rTitles.slice(0, 2).join(', ') || '3 passages'}), Listening (${lTotalQ} Qs), Writing (${w1}), Speaking (${sp2}).`,
    158
  );

  const prevRec = idx > 0 ? catalog[idx - 1] : null;
  const nextRec = idx < catalog.length - 1 ? catalog[idx + 1] : null;

  writePage(
    `ielts-tests/series-${s}/test-${t}`,
    renderLayout({
      title: `IELTS Series ${s} Test ${t}: ${rTitles[0] ? truncWord(rTitles[0], 38) : 'Full Mock Test'} | MockCompass`,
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
          provider: { '@type': 'EducationalOrganization', name: 'MockCompass', url: `${BASE_URL}/` },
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
          <a class="cta" href="/?view=listening&series=${s}&test=${t}">▶ Start Listening</a>
          <a class="cta green" href="/?view=reading&series=${s}&test=${t}">📖 Start Reading</a>
          <a class="cta amber" href="/?view=writing&series=${s}&test=${t}">✍ Start Writing</a>
          <a class="cta purple" href="/?view=speaking&series=${s}&test=${t}">🎙 Start Speaking</a>
        </div>
        <div class="grid-2">
          <section class="card">
            <h2>Reading (${rTotalQ} Questions · 60 min)</h2>
            <ul class="list">
              ${(r.reading || [])
                .map(
                  (p) =>
                    `<li><strong>Passage ${p.part}:</strong> ${esc(p.title)} <small style="color:var(--muted);">(${p.questions} Qs)</small><br /><a href="/?view=reading&series=${s}&test=${t}&part=${p.part}" style="color:var(--green);font-size:12.5px;font-weight:700;text-decoration:none;">Practice Passage ${p.part} →</a></li>`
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
// 4. 12 HIGH-INTENT PILLAR GUIDES & INTERACTIVE UTILITIES
// ---------------------------------------------------------------------------

// 4.1 Free Full Mock Test Hub
writePage(
  'ielts-mock-test-free',
  renderLayout({
    title: 'Free Full Academic IELTS Mock Test Online (Instant Scores) | MockCompass',
    description: 'Take a complete free Academic IELTS mock test online with zero ads — Listening audio with transcripts, split-pane Reading, Writing band feedback, and Speaking simulator.',
    canonicalPath: '/ielts-mock-test-free/',
    badge: 'Free Full Mock Exam · 84 Tests',
    h1: 'Free Full Academic IELTS Mock Test Online',
    lead: 'Simulate all four IELTS Academic papers in one calm, ad-free browser workspace. Choose from 84 full tests across Series 1–21, get instant Listening/Reading scoring, and receive 4-criterion Writing and Speaking reviews.',
    breadcrumbs: [{ name: 'MockCompass', path: '/' }, { name: 'Free Full Mock Test', path: '/ielts-mock-test-free/' }],
    faqs: [
      { q: 'Are full IELTS mock tests on MockCompass really free?', a: 'Yes. All 84 tests across Listening, Reading, Writing, and Speaking are free with zero banner ads.' },
      { q: 'How long is a complete Academic IELTS mock test?', a: 'Approximately 2 hours 45 minutes: Listening (30 min), Reading (60 min), Writing (60 min), and Speaking (11–14 min).' },
    ],
    bodyHtml: `
      <div class="cta-row"><a class="cta" href="/ielts-tests/">Choose From 84 Mock Tests →</a><a class="cta ghost" href="/ielts-band-calculator/">Open Band Calculator</a></div>
      <section class="card"><h2>Official Exam Timing Breakdown</h2><table><thead><tr><th>Section</th><th>Time</th><th>Questions / Tasks</th><th>MockCompass Feature</th></tr></thead><tbody>
        <tr><td>Listening</td><td>~30 min</td><td>4 parts · 40 Qs</td><td>Synced click-to-seek transcript</td></tr>
        <tr><td>Reading</td><td>60 min</td><td>3 passages · 40 Qs</td><td>Desktop &amp; mobile Split View + highlights</td></tr>
        <tr><td>Writing</td><td>60 min</td><td>Task 1 (150w) &amp; Task 2 (250w)</td><td>Per-task timer + saved 4-criterion review</td></tr>
        <tr><td>Speaking</td><td>11–14 min</td><td>Parts 1, 2 &amp; 3</td><td>Sealed cue card + 1m prep + 2:15 timer</td></tr>
      </tbody></table></section>`,
  })
);
addUrl('/ielts-mock-test-free/', 'weekly', '0.9');

// 4.2 Computer-Delivered IELTS Practice
writePage(
  'computer-delivered-ielts-practice',
  renderLayout({
    title: 'Computer-Delivered IELTS Practice Online (CD-IELTS Simulator) | MockCompass',
    description: 'Practice the exact computer-delivered IELTS experience: resizable split panes, highlighting, high-contrast Black-on-Yellow & Yellow-on-Black modes, word counter, and typing lab.',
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
    title: 'IELTS Reading True / False / Not Given Strategy & Examples | MockCompass',
    description: 'Stop losing marks on True/False/Not Given questions. Learn the exact 3-step method to separate False from Not Given with real Academic Reading tests to practice immediately.',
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
    title: 'IELTS Reading Matching Headings: Step-by-Step Method | MockCompass',
    description: 'Master Academic IELTS Matching Headings faster without rereading paragraphs three times. Learn how to spot main ideas vs distractor details and practice free.',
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
    title: 'IELTS Listening Band Score Chart (0–40 Raw Score Table) | MockCompass',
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
    title: 'IELTS Academic Reading Band Score Chart (0–40 Table) | MockCompass',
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
    title: 'IELTS Writing Task 1 Academic Guide: Band 8 Overview Formula | MockCompass',
    description: 'Master line graphs, bar charts, pie charts, tables, maps, and process diagrams in Academic IELTS Writing Task 1. Learn the 4-paragraph Band 8 structure and practice free.',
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
    title: 'IELTS Writing Task 2 Essay Types & Band 8 Structure | MockCompass',
    description: 'Learn all 5 IELTS Writing Task 2 essay types (Opinion, Discussion, Advantages/Disadvantages, Problem/Solution, Double Question) with clear paragraph structures and free review.',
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
    title: '84 IELTS Speaking Part 2 Cue Cards with Timers (2026) | MockCompass',
    description: 'Search 84 real Academic IELTS Speaking Part 2 cue card topics and practice with our sealed cue card reveal, 1-minute silent prep timer, and 2:15 talk timer.',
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
    title: 'IELTS Speaking Band Descriptors (4 Criteria Explained) | MockCompass',
    description: 'Understand the 4 official IELTS Speaking grading criteria — Fluency & Coherence, Lexical Resource, Grammatical Range, and Pronunciation — with practical Band 7+ tips.',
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
    title: 'IELTS to CLB Calculator (Canada Express Entry 2026) | MockCompass',
    description: 'Convert IELTS Listening, Reading, Writing, and Speaking scores into Canadian Language Benchmark (CLB 4–10) levels instantly using official IRCC conversion rules.',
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
    title: 'Free 30-Day Academic IELTS Study Plan (Interactive Checklist) | MockCompass',
    description: 'Follow this practical 4-week Academic IELTS study plan linking straight into timed MockCompass tests, strategy guides, and Band 8 checklists. Saved in your browser.',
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
// 5. UPGRADE /ielts-band-calculator/ WITH LIVE INLINE CALCULATOR
// ---------------------------------------------------------------------------
writePage(
  'ielts-band-calculator',
  renderLayout({
    title: 'IELTS Band Score Calculator (Official 0.5 Rounding) | MockCompass',
    description: 'Calculate your overall Academic IELTS band score from raw Listening & Reading scores (out of 40) plus Writing & Speaking bands using official .25 / .75 rounding rules.',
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
for (const slug of [
  'ielts-listening-practice',
  'ielts-reading-practice',
  'ielts-writing-practice',
  'ielts-speaking-practice',
]) {
  const file = path.join(PUBLIC_DIR, slug, 'index.html');
  if (!fs.existsSync(file)) continue;
  let html = fs.readFileSync(file, 'utf8');
  if (!html.includes('/ielts-tests/')) {
    const inject = `    <section class="card" style="background:#f8fafc;">
      <h2>Browse All 84 Tests &amp; Strategy Guides</h2>
      <p style="font-size:14px;">
        <a href="/ielts-tests/" style="color:#0284c7;font-weight:700;">All 84 Mock Tests (Series 1–21)</a> ·
        <a href="/ielts-mock-test-free/" style="color:#0284c7;font-weight:700;">Free Full Mock Test</a> ·
        <a href="/computer-delivered-ielts-practice/" style="color:#0284c7;font-weight:700;">CD-IELTS Simulator</a> ·
        <a href="/ielts-reading-true-false-not-given/" style="color:#0284c7;font-weight:700;">T/F/NG Guide</a> ·
        <a href="/ielts-listening-score-chart/" style="color:#0284c7;font-weight:700;">Listening Chart</a> ·
        <a href="/ielts-reading-score-chart/" style="color:#0284c7;font-weight:700;">Reading Chart</a> ·
        <a href="/ielts-speaking-part-2-cue-cards/" style="color:#0284c7;font-weight:700;">84 Cue Cards</a> ·
        <a href="/ielts-to-clb-calculator/" style="color:#0284c7;font-weight:700;">IELTS to CLB</a> ·
        <a href="/ielts-30-day-study-plan/" style="color:#0284c7;font-weight:700;">30-Day Study Plan</a>
      </p>
    </section>\n  </main>`;
    html = html.replace('  </main>', inject);
    fs.writeFileSync(file, html, 'utf8');
  }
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

> MockCompass is a free, ad-free Academic IELTS practice platform covering all 4 modules — Listening, Reading, Writing, and Speaking — with 84 full practice tests (Series 1–21), synced transcripts, split-pane Reading (desktop + mobile), Writing & Speaking band reviews, Band & CLB calculators, and optional Google cloud sync.

## Core Hubs & Tools
- [Home & Interactive Practice App](${BASE_URL}/)
- [All 84 Academic IELTS Tests Directory](${BASE_URL}/ielts-tests/): Searchable index of Series 1–21 (Tests 1–4 each) with passage titles, Writing prompts, and Speaking cue cards.
- [Free Full Academic IELTS Mock Test](${BASE_URL}/ielts-mock-test-free/)
- [Computer-Delivered IELTS Practice Simulator](${BASE_URL}/computer-delivered-ielts-practice/)
- [IELTS Band Score Calculator](${BASE_URL}/ielts-band-calculator/)
- [IELTS to CLB Calculator (Canada PR)](${BASE_URL}/ielts-to-clb-calculator/)
- [Free 30-Day Academic IELTS Study Plan](${BASE_URL}/ielts-30-day-study-plan/)

## Skill Practice & Score Charts
- [IELTS Listening Practice Tests](${BASE_URL}/ielts-listening-practice/)
- [IELTS Listening Band Score Chart (0–40)](${BASE_URL}/ielts-listening-score-chart/)
- [IELTS Reading Practice Tests](${BASE_URL}/ielts-reading-practice/)
- [IELTS Academic Reading Score Chart (0–40)](${BASE_URL}/ielts-reading-score-chart/)
- [IELTS Reading True / False / Not Given Guide](${BASE_URL}/ielts-reading-true-false-not-given/)
- [IELTS Reading Matching Headings Method](${BASE_URL}/ielts-reading-matching-headings/)
- [IELTS Writing Practice & Band Review](${BASE_URL}/ielts-writing-practice/)
- [IELTS Writing Task 1 Academic Guide](${BASE_URL}/ielts-writing-task-1-academic-guide/)
- [IELTS Writing Task 2 Essay Types](${BASE_URL}/ielts-writing-task-2-essay-types/)
- [IELTS Speaking Mock Test Simulator](${BASE_URL}/ielts-speaking-practice/)
- [84 IELTS Speaking Part 2 Cue Cards](${BASE_URL}/ielts-speaking-part-2-cue-cards/)
- [IELTS Speaking Band Descriptors](${BASE_URL}/ielts-speaking-score-band-descriptors/)

## Series Directories
${Array.from({ length: 21 }, (_, i) => `- [Academic IELTS Series ${i + 1} (Tests 1–4)](${BASE_URL}/ielts-tests/series-${i + 1}/)`).join('\n')}

## Trust & Legal
- [About MockCompass](${BASE_URL}/about/)
- [Privacy Policy & Terms](${BASE_URL}/privacy/)

## Disclaimer
MockCompass is an independent educational practice platform. It is not affiliated with, endorsed by, or approved by the British Council, IDP IELTS, or Cambridge University Press & Assessment.
`;
fs.writeFileSync(path.join(PUBLIC_DIR, 'llms.txt'), llmsTxt, 'utf8');
fs.writeFileSync(path.join(PUBLIC_DIR, `${INDEXNOW_KEY}.txt`), INDEXNOW_KEY, 'utf8');

// Also save the exact URL list for IndexNow submission
console.log(`Generated ${sitemapUrls.length} unique crawlable URLs + sitemap.xml + llms.txt + IndexNow key file.`);

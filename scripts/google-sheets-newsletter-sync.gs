/**
 * MockCompass — Executive Growth, Newsletter & User CRM Sheet (Apps Script)
 * Version: 2.0.0 (2026-12-31)
 *
 * Tabs built automatically by `setupMockCompassDashboard()`:
 *   1. Dashboard   — App-like command center with KPI cards, interactive filters,
 *                    checkboxes, live user preview, and auto-generated charts
 *   2. Emails      — Auto-synced D1 users + preserved manual CRM columns
 *                    (Newsletter Opt-In, Target Band, Source, Campaign Sent, Notes)
 *   3. Newsletter  — Email campaign planner (Subject, Segment, Status, Open/CTR %)
 *   4. Growth_KPIs — Weekly growth tracker (pre-sized slots for GSC, Bing, CF, AI usage)
 *   5. Settings    — Editable dropdown options & excluded test/admin emails
 *
 * Setup (if creating fresh):
 *   1. Project Settings -> Script Properties -> Add:
 *        Key:   ADMIN_EXPORT_TOKEN
 *        Value: <same secret saved in Cloudflare Worker mockcompass-eval>
 *   2. Run `setupMockCompassDashboard()` once and grant permissions.
 *   3. Add Trigger: `syncMockCompassEmails` -> Time-driven -> Day timer.
 *
 * Note: Running `syncMockCompassEmails()` NEVER overwrites your manual CRM columns
 * (Newsletter Opt-In, Target Band, Source, Campaign Sent, Notes).
 */

var SHEET_ID = '1VUGtHuoJzX5iQnwiZttsZDz1kmfcjwyaUHhI2uowg-g';
var API_BASE = 'https://mockcompass.app';
var WELCOME_MASCOT_URL = 'https://mockcompass.app/email-welcome-mascot.png';
var GMAIL_DAILY_WELCOME_LIMIT = 100; // Option A fallback cap (after Option B Resend's 100/day = 200/day total)

// Brand Palette (MockCompass Executive Theme)
var MC_COLORS = {
  navy: '#0F172A',       // Hero header / dark card accents
  navySoft: '#1E293B',   // Section headers
  teal: '#0D9488',       // Primary brand accent
  tealSoft: '#CCFBF1',   // Active pill bg
  tealText: '#0F766E',
  sky: '#0284C7',        // Secondary accent / charts
  skySoft: '#E0F2FE',
  amber: '#D97706',      // Warm / controls accent
  amberSoft: '#FEF3C7',
  amberText: '#92400E',
  rose: '#DC2626',       // Inactive alert
  roseSoft: '#FEE2E2',
  roseText: '#991B1B',
  slate: '#64748B',      // Muted text / Test pill
  slateSoft: '#F1F5F9',
  bg: '#F8FAFC',         // Canvas background
  card: '#FFFFFF',       // Card background
  border: '#CBD5E1',     // Clean hairline borders
  white: '#FFFFFF',
  text: '#0F172A',
};

/**
 * ONE-SHOT BUILDER (default function — select & click Run once):
 * Creates & styles all 5 tabs, KPI cards, interactive controls,
 * conditional formatting badges, charts, and runs an initial user sync.
 */
function setupMockCompassDashboard() {
  var ss = getSpreadsheet_();

  var settingsSheet = getOrCreateSheet_(ss, 'Settings');
  var emailsSheet = getOrCreateSheet_(ss, 'Emails');
  var newsletterSheet = getOrCreateSheet_(ss, 'Newsletter');
  var growthSheet = getOrCreateSheet_(ss, 'Growth_KPIs');
  var dashSheet = getOrCreateSheet_(ss, 'Dashboard');

  buildSettingsTab_(settingsSheet);
  buildEmailsTabStructure_(emailsSheet);
  buildNewsletterTab_(newsletterSheet);
  buildGrowthKpisTab_(growthSheet);
  buildDashboardTab_(dashSheet, settingsSheet);

  // Sync live users from Cloudflare D1 (preserves manual CRM columns!)
  syncMockCompassEmails();

  // Order tabs nicely & remove default empty Sheet1 if still blank
  var order = ['Dashboard', 'Emails', 'Newsletter', 'Growth_KPIs', 'Settings'];
  for (var i = 0; i < order.length; i++) {
    var sh = ss.getSheetByName(order[i]);
    if (sh) {
      ss.setActiveSheet(sh);
      ss.moveActiveSheet(i + 1);
    }
  }
  var defaultSheet = ss.getSheetByName('Sheet1');
  if (defaultSheet && ss.getSheets().length > 1) {
    try {
      var vals = defaultSheet.getDataRange().getValues();
      var isEmpty = vals.length === 1 && vals[0].length === 1 && vals[0][0] === '';
      if (isEmpty) ss.deleteSheet(defaultSheet);
    } catch (e) {}
  }

  ss.setActiveSheet(dashSheet);
}

/** Adds an app-like custom menu when opened from a container-bound Sheet (safe no-op in standalone projects). */
function onOpen() {
  try {
    SpreadsheetApp.getUi()
      .createMenu('🧭 MockCompass')
      .addItem('🔄 Sync Users Now', 'syncMockCompassEmails')
      .addItem('✨ Rebuild Beautiful Dashboard', 'setupMockCompassDashboard')
      .addSeparator()
      .addItem('📅 Reset Weekly Growth Row', 'appendCurrentWeekKpiRow')
      .addToUi();
  } catch (e) {
    // Standalone Apps Script projects have no host spreadsheet UI; run setupMockCompassDashboard() directly.
  }
}

function getSpreadsheet_() {
  try {
    var active = SpreadsheetApp.getActiveSpreadsheet();
    if (active) return active;
  } catch (e) {}
  return SpreadsheetApp.openById(SHEET_ID);
}

function getOrCreateSheet_(ss, name) {
  return ss.getSheetByName(name) || ss.insertSheet(name);
}

/**
 * SAFE SYNC + OPTION A FALLBACK WELCOME EMAILER (runs every 1 min or daily):
 *   1. Acquires `LockService.getScriptLock()` so two triggers NEVER overlap or double-send.
 *   2. Pulls users from D1 (including `welcomeSentAt` set by Option B / Resend).
 *   3. Merges into `Emails` WITHOUT overwriting manual CRM columns.
 *   4. For any new user where BOTH:
 *        - `welcomeSentAt` (Resend/Option B) is empty, AND
 *        - Sheet `Welcome Sent` checkbox is NOT checked, AND
 *        - Email is NOT in persistent `SENT_WELCOME_EMAILS` PropertyService set,
 *      sends the gorgeous MockCompass HTML welcome email via `MailApp` (max 100/day),
 *      marks `Welcome Sent = TRUE`, and saves to `SENT_WELCOME_EMAILS`.
 */
function syncMockCompassEmails() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    return; // Another trigger run is already in progress -> prevents duplicates!
  }

  try {
    var props = PropertiesService.getScriptProperties();
    var token = props.getProperty('ADMIN_EXPORT_TOKEN');
    if (!token) {
      throw new Error('Set ADMIN_EXPORT_TOKEN in Project Settings -> Script Properties first.');
    }

    var url = API_BASE + '/api/admin/users-export?format=json';
    var res = UrlFetchApp.fetch(url, {
      method: 'get',
      headers: { Authorization: 'Bearer ' + token },
      muteHttpExceptions: true,
    });

    if (res.getResponseCode() !== 200) {
      throw new Error('Export failed HTTP ' + res.getResponseCode() + ': ' + res.getContentText());
    }

    var data = JSON.parse(res.getContentText());
    var users = data.users || [];

    var ss = getSpreadsheet_();
    var sheet = getOrCreateSheet_(ss, 'Emails');
    if (sheet.getLastRow() < 1 || String(sheet.getRange('A1').getValue()).trim() !== 'Email') {
      buildEmailsTabStructure_(sheet);
    }

    // Load persistent sent-set + daily Option A quota counter
    var sentSet = loadSentWelcomeSet_(props);
    var todayUtc = Utilities.formatDate(new Date(), 'UTC', 'yyyy-MM-dd');
    var quotaKey = 'WELCOME_GMAIL_COUNT_' + todayUtc;
    var sentToday = parseInt(props.getProperty(quotaKey) || '0', 10) || 0;
    var remainingGmail = Math.max(0, Math.min(GMAIL_DAILY_WELCOME_LIMIT - sentToday, MailApp.getRemainingDailyQuota()));

    // Read existing manual CRM fields keyed by lowercase email
    var existingMap = {};
    var lastRow = sheet.getLastRow();
    if (lastRow >= 2) {
      var existingRows = sheet.getRange(2, 1, lastRow - 1, 12).getValues();
      for (var r = 0; r < existingRows.length; r++) {
        var em = String(existingRows[r][0] || '').trim().toLowerCase();
        if (!em) continue;
        existingMap[em] = {
          optIn: existingRows[r][7] === '' ? true : existingRows[r][7],
          targetBand: existingRows[r][8] || '',
          source: existingRows[r][9] || 'Organic / Direct',
          campaignSent: existingRows[r][10] === true,
          notes: existingRows[r][11] || '',
        };
      }
    }

    // Excluded admin/test emails (optional guard — won't spam your own test accounts if desired)
    var sentSetDirty = false;
    var out = [];
    for (var i = 0; i < users.length; i++) {
      var u = users[i];
      var email = String(u.email || '').trim();
      var key = email.toLowerCase();
      var prev = existingMap[key] || {
        optIn: true,
        targetBand: '',
        source: 'Organic / Direct',
        campaignSent: false,
        notes: '',
      };

      var alreadyWelcomedByResend = Boolean(u.welcomeSentAt);
      var alreadyWelcomed = alreadyWelcomedByResend || prev.campaignSent || Boolean(sentSet[key]);

      // Option A fallback: send via Gmail MailApp if Resend didn't send yet & daily quota remains
      if (!alreadyWelcomed && remainingGmail > 0 && email.indexOf('@') > 0) {
        try {
          sendWelcomeEmailGmail_(email, u.name || '');
          alreadyWelcomed = true;
          sentSet[key] = todayUtc;
          sentSetDirty = true;
          sentToday += 1;
          remainingGmail -= 1;
          props.setProperty(quotaKey, String(sentToday));
          if (!prev.notes) prev.notes = 'Welcomed via Gmail (Option A)';
        } catch (mailErr) {
          // Leave unchecked so next run retries cleanly without crashing sync
        }
      } else if (alreadyWelcomedByResend && !sentSet[key]) {
        sentSet[key] = todayUtc;
        sentSetDirty = true;
        if (!prev.notes) prev.notes = 'Welcomed via Resend (Option B)';
      }

      var rowNum = i + 2;
      var daysFormula = '=IF(D' + rowNum + '="","",MAX(0,INT(NOW()-DATEVALUE(LEFT(D' + rowNum + ',10)))))';
      var statusFormula =
        '=IF(A' + rowNum + '="","",IF(COUNTIF(Settings!$A$2:$A$10,A' + rowNum + ')>0,"Test",IF(E' + rowNum + '<=7,"Active",IF(E' + rowNum + '<=30,"Warm","Inactive"))))';
      var cohortFormula = '=IF(C' + rowNum + '="","",LEFT(C' + rowNum + ',7))';

      out.push([
        email,
        u.name || '',
        u.createdAt || '',
        u.lastLoginAt || '',
        daysFormula,
        statusFormula,
        cohortFormula,
        prev.optIn,
        prev.targetBand,
        prev.source,
        alreadyWelcomed,
        prev.notes,
      ]);
    }

    if (sentSetDirty) {
      saveSentWelcomeSet_(props, sentSet);
    }

    // Clear old rows beyond row 1 cleanly and write fresh merged rows
    if (sheet.getMaxRows() < out.length + 25) {
      sheet.insertRowsAfter(sheet.getMaxRows(), out.length + 25 - sheet.getMaxRows());
    }
    if (lastRow >= 2) {
      sheet.getRange(2, 1, lastRow - 1, 12).clearContent();
    }
    if (out.length > 0) {
      sheet.getRange(2, 1, out.length, 12).setValues(out);
      sheet.getRange(2, 8, out.length, 1).insertCheckboxes();
      sheet.getRange(2, 11, out.length, 1).insertCheckboxes();
      applyEmailsValidationsAndFormats_(sheet, out.length);
    }

    // Stamp sync metadata on Settings & Dashboard
    var nowIso = Utilities.formatDate(new Date(), 'UTC', "yyyy-MM-dd HH:mm 'UTC'");
    var settings = ss.getSheetByName('Settings');
    if (settings) {
      settings.getRange('F2').setValue(nowIso);
      settings.getRange('F3').setValue(users.length);
      settings.getRange('F4').setValue('LIVE · HTTP 200 · Gmail ' + sentToday + '/' + GMAIL_DAILY_WELCOME_LIMIT);
    }
  } finally {
    lock.releaseLock();
  }
}

function loadSentWelcomeSet_(props) {
  try {
    var raw = props.getProperty('SENT_WELCOME_EMAILS');
    return raw ? JSON.parse(raw) : {};
  } catch (e) {
    return {};
  }
}

function saveSentWelcomeSet_(props, map) {
  try {
    props.setProperty('SENT_WELCOME_EMAILS', JSON.stringify(map));
  } catch (e) {}
}

function firstNameFrom_(name, email) {
  var clean = String(name || '').trim();
  if (clean) return clean.split(/\s+/)[0].slice(0, 32);
  var local = String(email || '').split('@')[0] || 'there';
  return local.replace(/[._-]+/g, ' ').trim().slice(0, 24) || 'there';
}

function escapeHtml_(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sendWelcomeEmailGmail_(email, name) {
  var first = escapeHtml_(firstNameFrom_(name, email));
  var html =
    '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width,initial-scale=1.0" /></head>' +
    '<body style="margin:0;padding:0;background-color:#F1F5F9;font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,Helvetica,Arial,sans-serif;color:#0F172A;">' +
    '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#F1F5F9;padding:28px 14px;"><tr><td align="center">' +
    '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background-color:#FFFFFF;border-radius:20px;overflow:hidden;border:1px solid #E2E8F0;">' +
    '<tr><td align="center" style="background-color:#0F172A;padding:28px 24px 20px;">' +
    '<img src="' + WELCOME_MASCOT_URL + '" width="112" height="112" alt="MockCompass Bunny Mascot" style="display:block;width:112px;height:112px;border-radius:999px;background-color:#FFFFFF;padding:4px;border:3px solid #38BDF8;" />' +
    '<p style="margin:14px 0 4px;font-size:11px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:#99F6E4;">MOCKCOMPASS &middot; ACADEMIC IELTS</p>' +
    '<h1 style="margin:0;font-size:24px;line-height:1.25;font-weight:800;color:#FFFFFF;">Welcome aboard, ' + first + '!</h1></td></tr>' +
    '<tr><td style="padding:26px 28px 12px;">' +
    '<p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#334155;">Your free <strong>MockCompass</strong> account is ready — and your progress, saved essays, vocabulary cards, and band scores now sync automatically across every device.</p>' +
    '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:18px 0;">' +
    '<tr><td style="padding:12px 14px;background-color:#F8FAFC;border:1px solid #E2E8F0;border-left:4px solid #0D9488;border-radius:10px;"><p style="margin:0;font-size:13px;font-weight:800;color:#0F172A;">Reading with Split View</p><p style="margin:3px 0 0;font-size:12px;color:#475569;">Read passages and answer questions side-by-side (even on mobile!), highlight text, and double-click words to save to Vocab.</p></td></tr>' +
    '<tr><td style="height:10px;"></td></tr>' +
    '<tr><td style="padding:12px 14px;background-color:#F8FAFC;border:1px solid #E2E8F0;border-left:4px solid #D97706;border-radius:10px;"><p style="margin:0;font-size:13px;font-weight:800;color:#0F172A;">Writing Task 1 &amp; 2 Reviews</p><p style="margin:3px 0 0;font-size:12px;color:#475569;">Instant criterion-by-criterion band estimates with line-by-line upgrades. Signed-in accounts unlock <strong>25 free reviews/day</strong>.</p></td></tr>' +
    '<tr><td style="height:10px;"></td></tr>' +
    '<tr><td style="padding:12px 14px;background-color:#F8FAFC;border:1px solid #E2E8F0;border-left:4px solid #0284C7;border-radius:10px;"><p style="margin:0;font-size:13px;font-weight:800;color:#0F172A;">Realistic Speaking Simulator</p><p style="margin:3px 0 0;font-size:12px;color:#475569;">Timed Part 1, sealed Part 2 cue card with 1-minute prep, and Part 3 follow-ups with live transcript feedback.</p></td></tr>' +
    '</table>' +
    '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:22px 0 10px;"><tr><td align="center">' +
    '<a href="https://mockcompass.app/" style="display:inline-block;background-color:#0D9488;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:800;padding:13px 28px;border-radius:12px;">Start Practicing Now &rarr;</a></td></tr></table>' +
    '<p style="margin:14px 0 4px;text-align:center;font-size:12px;color:#64748B;">' +
    '<a href="https://mockcompass.app/ielts-reading-practice/" style="color:#0284C7;text-decoration:none;font-weight:600;">Reading</a> &middot; ' +
    '<a href="https://mockcompass.app/ielts-writing-practice/" style="color:#D97706;text-decoration:none;font-weight:600;">Writing</a> &middot; ' +
    '<a href="https://mockcompass.app/ielts-listening-practice/" style="color:#0D9488;text-decoration:none;font-weight:600;">Listening</a> &middot; ' +
    '<a href="https://mockcompass.app/ielts-speaking-practice/" style="color:#7C3AED;text-decoration:none;font-weight:600;">Speaking</a></p></td></tr>' +
    '<tr><td align="center" style="background-color:#F8FAFC;border-top:1px solid #E2E8F0;padding:16px 24px;">' +
    '<p style="margin:0;font-size:11px;line-height:1.5;color:#64748B;">You received this welcome email because you signed in to <strong>mockcompass.app</strong>.<br />Wishing you a Band 8+ score — the MockCompass Team</p></td></tr>' +
    '</table></td></tr></table></body></html>';

  var plain =
    'Welcome to MockCompass, ' + firstNameFrom_(name, email) + '!\n\n' +
    'Your free MockCompass account is ready, and your progress now syncs across every device.\n' +
    'Start practicing: https://mockcompass.app/\n\n' +
    'Wishing you a Band 8+ score — the MockCompass Team';

  MailApp.sendEmail({
    to: email,
    name: 'MockCompass',
    subject: 'Welcome to MockCompass — Your IELTS Practice Hub is Ready',
    htmlBody: html,
    body: plain,
  });
}

/** Tab 5: Editable lists, excluded test/admin emails, and live sync metadata. */
function buildSettingsTab_(sheet) {
  sheet.clear();
  sheet.setHiddenGridlines(false);

  var headers = [['Excluded Test/Admin Emails', 'Status Options', 'Target Bands', 'Traffic Sources', 'System Key', 'System Value']];
  sheet.getRange(1, 1, 1, 6).setValues(headers)
    .setBackground(MC_COLORS.navy)
    .setFontColor(MC_COLORS.white)
    .setFontWeight('bold')
    .setHorizontalAlignment('center');

  var rows = [
    ['shihabmiah.me@gmail.com', 'All', '6.0', 'Organic SEO', 'Last Synced', 'Pending'],
    ['userstatus.4xx@gmail.com', 'Active', '6.5', 'Bing / Copilot', 'Total Synced Users', 0],
    ['shihabmiah6060@gmail.com', 'Warm', '7.0', 'Reddit', 'Sync Status', 'READY'],
    ['', 'Inactive', '7.5', 'YouTube / Shorts', 'Sheet Version', '2.0.0'],
    ['', 'Test', '8.0', 'Instagram / TikTok', 'Primary URL', 'https://mockcompass.app'],
    ['', '', '8.5', 'Friends / Referral', 'API Source', '/api/admin/users-export'],
    ['', '', '9.0', 'Organic / Direct', 'Future Slot', 'Add attempts/quota aggregate API'],
  ];
  // Put System Value in column F matching row alignment cleanly
  sheet.getRange(2, 1, rows.length, 4).setValues(rows.map(function (r) { return [r[0], r[1], r[2], r[3]]; }));
  var sysKeys = rows.map(function (r) { return [r[4]]; });
  var sysVals = rows.map(function (r) { return [r[5]]; });
  sheet.getRange(2, 5, rows.length, 1).setValues(sysKeys).setFontWeight('bold').setBackground(MC_COLORS.slateSoft);
  sheet.getRange(2, 6, rows.length, 1).setValues(sysVals);

  // Align sync timestamp target in E2/E3/E4 -> move cleanly to F2/F3/F4 via formula links
  sheet.getRange('E2').setValue('Last Synced');
  sheet.getRange('E3').setValue('Total Synced Users');
  sheet.getRange('E4').setValue('Sync Status');

  sheet.setFrozenRows(1);
  sheet.setColumnWidths(1, 1, 230);
  sheet.setColumnWidths(2, 2, 120);
  sheet.setColumnWidths(4, 1, 160);
  sheet.setColumnWidths(5, 1, 160);
  sheet.setColumnWidths(6, 1, 240);
  sheet.getRange(1, 1, rows.length + 1, 6).setVerticalAlignment('middle').setFontFamily('Inter');
}

/** Tab 2: Live CRM table headers & conditional status pills. */
function buildEmailsTabStructure_(sheet) {
  var headers = [[
    'Email',
    'Name',
    'Joined (UTC)',
    'Last Login (UTC)',
    'Days Since Login',
    'Status',
    'Cohort',
    'Newsletter Opt-In',
    'Target Band',
    'Source',
    'Welcome Sent',
    'Notes',
  ]];
  sheet.getRange(1, 1, 1, 12).setValues(headers)
    .setBackground(MC_COLORS.navy)
    .setFontColor(MC_COLORS.white)
    .setFontWeight('bold')
    .setFontFamily('Inter')
    .setVerticalAlignment('middle')
    .setHorizontalAlignment('left');
  sheet.setRowHeight(1, 34);
  sheet.setFrozenRows(1);

  var widths = [230, 150, 175, 175, 120, 100, 90, 120, 100, 145, 105, 220];
  for (var i = 0; i < widths.length; i++) {
    sheet.setColumnWidth(i + 1, widths[i]);
  }
}

function applyEmailsValidationsAndFormats_(sheet, rowCount) {
  var range = sheet.getRange(2, 1, rowCount, 12);
  range.setFontFamily('Inter').setFontSize(10).setVerticalAlignment('middle');
  sheet.getRange(2, 5, rowCount, 3).setHorizontalAlignment('center');
  sheet.getRange(2, 8, rowCount, 4).setHorizontalAlignment('center');
  sheet.setRowHeights(2, rowCount, 28);

  // Subtle zebra striping
  for (var r = 0; r < rowCount; r++) {
    sheet.getRange(r + 2, 1, 1, 12).setBackground(r % 2 === 0 ? MC_COLORS.white : MC_COLORS.bg);
  }

  // Dropdown validations from Settings
  var ss = sheet.getParent();
  var settings = ss.getSheetByName('Settings');
  if (settings) {
    var bandRule = SpreadsheetApp.newDataValidation()
      .requireValueInRange(settings.getRange('C2:C8'), true)
      .setAllowInvalid(true)
      .build();
    var srcRule = SpreadsheetApp.newDataValidation()
      .requireValueInRange(settings.getRange('D2:D8'), true)
      .setAllowInvalid(true)
      .build();
    sheet.getRange(2, 9, rowCount, 1).setDataValidation(bandRule);
    sheet.getRange(2, 10, rowCount, 1).setDataValidation(srcRule);
  }

  // Conditional formatting status pills (Active / Warm / Inactive / Test)
  var statusRange = sheet.getRange('F2:F500');
  var rules = [
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Active').setBackground(MC_COLORS.tealSoft).setFontColor(MC_COLORS.tealText).setBold(true).setRanges([statusRange]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Warm').setBackground(MC_COLORS.amberSoft).setFontColor(MC_COLORS.amberText).setBold(true).setRanges([statusRange]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Inactive').setBackground(MC_COLORS.roseSoft).setFontColor(MC_COLORS.roseText).setBold(true).setRanges([statusRange]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Test').setBackground(MC_COLORS.slateSoft).setFontColor(MC_COLORS.slate).setBold(true).setRanges([statusRange]).build(),
  ];
  sheet.setConditionalFormatRules(rules);
}

/** Tab 3: Newsletter campaign planner & performance tracker. */
function buildNewsletterTab_(sheet) {
  sheet.clear();
  sheet.setHiddenGridlines(false);

  // Banner
  sheet.getRange('A1:I1').merge()
    .setValue('✉️  MOCKCOMPASS NEWSLETTER CAMPAIGNS')
    .setBackground(MC_COLORS.navy)
    .setFontColor(MC_COLORS.white)
    .setFontFamily('Inter')
    .setFontSize(13)
    .setFontWeight('bold')
    .setVerticalAlignment('middle');
  sheet.setRowHeight(1, 38);

  // Summary strip
  sheet.getRange('A2:B2').merge().setValue('Total Campaigns Sent').setBackground(MC_COLORS.slateSoft).setFontWeight('bold').setFontSize(9);
  sheet.getRange('C2').setFormula('=COUNTIF(E5:E100,"Sent")').setFontWeight('bold').setFontSize(12).setHorizontalAlignment('center');
  sheet.getRange('D2:E2').merge().setValue('Avg Open Rate').setBackground(MC_COLORS.slateSoft).setFontWeight('bold').setFontSize(9);
  sheet.getRange('F2').setFormula('=IFERROR(AVERAGE(G5:G100),0)').setNumberFormat('0.0%').setFontWeight('bold').setFontSize(12).setHorizontalAlignment('center');
  sheet.getRange('G2:H2').merge().setValue('Avg Click Rate').setBackground(MC_COLORS.slateSoft).setFontWeight('bold').setFontSize(9);
  sheet.getRange('I2').setFormula('=IFERROR(AVERAGE(H5:H100),0)').setNumberFormat('0.0%').setFontWeight('bold').setFontSize(12).setHorizontalAlignment('center');
  sheet.setRowHeight(2, 30);
  sheet.setRowHeight(3, 10);

  var headers = [['Issue #', 'Subject Line', 'Send Date', 'Audience Segment', 'Status', 'Sent Count', 'Open Rate', 'Click Rate', 'Notes / CTA']];
  sheet.getRange(4, 1, 1, 9).setValues(headers)
    .setBackground(MC_COLORS.teal)
    .setFontColor(MC_COLORS.white)
    .setFontWeight('bold')
    .setFontFamily('Inter')
    .setVerticalAlignment('middle');
  sheet.setRowHeight(4, 30);

  var starter = [
    [1, 'Welcome to MockCompass — Your Free Academic IELTS Study Plan', '', 'All Opt-In', 'Idea', '', '', '', 'Link to Reading Split View & AI Writing Examiner'],
    [2, 'Band 8 Writing Secrets: Task 1 Overview Formula', '', 'Active', 'Idea', '', '', '', 'Share 3 real chart traps'],
    [3, 'Speaking Part 2 Cue Card Challenge (2m Timer)', '', 'All Opt-In', 'Idea', '', '', '', 'Link directly to /ielts-speaking-practice/'],
  ];
  sheet.getRange(5, 1, starter.length, 9).setValues(starter).setFontFamily('Inter').setFontSize(10).setVerticalAlignment('middle');
  sheet.setRowHeights(5, 3, 28);

  var statusRule = SpreadsheetApp.newDataValidation().requireValueInList(['Idea', 'Draft', 'Scheduled', 'Sent'], true).build();
  var segRule = SpreadsheetApp.newDataValidation().requireValueInList(['All Opt-In', 'Active', 'Warm', 'Inactive', 'Test'], true).build();
  sheet.getRange('E5:E100').setDataValidation(statusRule);
  sheet.getRange('D5:D100').setDataValidation(segRule);
  sheet.getRange('G5:H100').setNumberFormat('0.0%');

  var widths = [75, 290, 110, 140, 105, 95, 95, 95, 250];
  for (var i = 0; i < widths.length; i++) sheet.setColumnWidth(i + 1, widths[i]);
  sheet.setFrozenRows(4);
}

/** Tab 4: Weekly growth metrics with clean reserved slots for GSC, Bing, CF, and AI quota. */
function buildGrowthKpisTab_(sheet) {
  sheet.clear();
  sheet.setHiddenGridlines(false);

  sheet.getRange('A1:K1').merge()
    .setValue('📈  WEEKLY GROWTH & SEO TRACKER  (Room for GSC, Bing, Cloudflare & D1 Metrics)')
    .setBackground(MC_COLORS.navy)
    .setFontColor(MC_COLORS.white)
    .setFontFamily('Inter')
    .setFontSize(12)
    .setFontWeight('bold')
    .setVerticalAlignment('middle');
  sheet.setRowHeight(1, 38);

  var headers = [[
    'Week Start',
    'Total Users',
    'New Signups',
    'Active (7d)',
    'AI Reviews',
    'GSC Impressions',
    'GSC Clicks',
    'Bing Clicks',
    'CF Page Views',
    'LCP (ms)',
    'Notes',
  ]];
  sheet.getRange(2, 1, 1, 11).setValues(headers)
    .setBackground(MC_COLORS.navySoft)
    .setFontColor(MC_COLORS.white)
    .setFontWeight('bold')
    .setFontFamily('Inter')
    .setVerticalAlignment('middle');
  sheet.setRowHeight(2, 32);

  var today = Utilities.formatDate(new Date(), 'UTC', 'yyyy-MM-dd');
  sheet.getRange(3, 1, 1, 11).setValues([[
    today,
    '=COUNTA(Emails!A2:A5000)',
    '=COUNTIF(Emails!E2:E5000,"<=7")',
    '=COUNTIF(Emails!F2:F5000,"Active")',
    '', '', '', '', '', 1472,
    'Baseline launch week — mockcompass.app live + Bing/GSC sitemaps submitted',
  ]]).setFontFamily('Inter').setFontSize(10).setVerticalAlignment('middle');
  sheet.setRowHeight(3, 28);

  sheet.getRange('B3:J100').setHorizontalAlignment('center');
  sheet.getRange('E3:I3').setBackground(MC_COLORS.amberSoft); // Highlights manual/future auto-sync slots
  var widths = [110, 95, 95, 90, 95, 115, 95, 95, 105, 85, 290];
  for (var i = 0; i < widths.length; i++) sheet.setColumnWidth(i + 1, widths[i]);
  sheet.setFrozenRows(2);
}

function appendCurrentWeekKpiRow() {
  var ss = getSpreadsheet_();
  var sh = getOrCreateSheet_(ss, 'Growth_KPIs');
  var r = Math.max(3, sh.getLastRow() + 1);
  var today = Utilities.formatDate(new Date(), 'UTC', 'yyyy-MM-dd');
  sh.getRange(r, 1, 1, 11).setValues([[
    today,
    '=COUNTA(Emails!A2:A5000)',
    '', '=COUNTIF(Emails!F2:F5000,"Active")',
    '', '', '', '', '', '',
    'Weekly snapshot',
  ]]);
}

/** Tab 1: Viral-reel style app Dashboard (hidden gridlines, KPI cards, interactive controls, charts). */
function buildDashboardTab_(sheet, settingsSheet) {
  sheet.clear();
  sheet.clearContents();
  sheet.setHiddenGridlines(true);

  // Remove old charts before rebuilding cleanly
  var existingCharts = sheet.getCharts();
  for (var c = 0; c < existingCharts.length; c++) {
    sheet.removeChart(existingCharts[c]);
  }

  // Clean spacing columns (gutter = A, M) + 11 content cols (B..L)
  sheet.setColumnWidth(1, 20);   // A gutter
  var colWidths = [150, 150, 20, 150, 150, 20, 150, 150, 20, 150, 150, 20];
  for (var i = 0; i < colWidths.length; i++) {
    sheet.setColumnWidth(i + 2, colWidths[i]);
  }

  // Paint soft app background
  sheet.getRange('A1:N46').setBackground(MC_COLORS.bg).setFontFamily('Inter');

  // --- HERO HEADER BANNER ---
  sheet.getRange('B2:L3').merge()
    .setValue('  🧭  MOCKCOMPASS  ·  GROWTH & NEWSLETTER COMMAND CENTER')
    .setBackground(MC_COLORS.navy)
    .setFontColor(MC_COLORS.white)
    .setFontSize(16)
    .setFontWeight('bold')
    .setVerticalAlignment('middle');
  sheet.setRowHeight(1, 14);
  sheet.setRowHeight(2, 26);
  sheet.setRowHeight(3, 26);

  sheet.getRange('B4:L4').merge()
    .setFormula('="   Live D1 Sync  ·  Last updated: " & IF(Settings!F2="","Not synced yet",Settings!F2) & "  ·  mockcompass.app"')
    .setBackground(MC_COLORS.teal)
    .setFontColor(MC_COLORS.white)
    .setFontSize(9)
    .setFontWeight('bold')
    .setVerticalAlignment('middle');
  sheet.setRowHeight(4, 24);
  sheet.setRowHeight(5, 14);

  // --- KPI CARDS ROW (4 cards across B..L) ---
  makeKpiCard_(sheet, 'B6:C6', 'B7:C7', 'B8:C8', 'TOTAL USERS', '=COUNTA(Emails!A2:A5000)', '="Synced from D1"', MC_COLORS.navy);
  makeKpiCard_(sheet, 'E6:F6', 'E7:F7', 'E8:F8', 'ACTIVE (≤7 DAYS)', '=COUNTIF(Emails!F2:F5000,"Active")', '="Excludes test accounts"', MC_COLORS.teal);
  makeKpiCard_(sheet, 'H6:I6', 'H7:I7', 'H8:I8', 'NEWSLETTER OPT-IN', '=COUNTIF(Emails!H2:H5000,TRUE)', '="Ready for next issue"', MC_COLORS.sky);
  makeKpiCard_(sheet, 'K6:L6', 'K7:L7', 'K8:L8', 'NEWEST CAMPAIGNS', '=COUNTIF(Newsletter!E5:E100,"Sent")', '="Drafts: " & COUNTIF(Newsletter!E5:E100,"Idea")+COUNTIF(Newsletter!E5:E100,"Draft")', MC_COLORS.amber);

  sheet.setRowHeight(6, 22);
  sheet.setRowHeight(7, 42);
  sheet.setRowHeight(8, 20);
  sheet.setRowHeight(9, 16);

  // --- INTERACTIVE CONTROL BAR (App-like filters!) ---
  sheet.getRange('B10:L10').merge()
    .setValue('  🎛️  INTERACTIVE CONTROLS  (Change any dropdown, search text, or checkbox below)')
    .setBackground(MC_COLORS.navySoft)
    .setFontColor(MC_COLORS.white)
    .setFontSize(10)
    .setFontWeight('bold')
    .setVerticalAlignment('middle');
  sheet.setRowHeight(10, 28);

  // Control 1: Status Dropdown
  sheet.getRange('B11').setValue('Status Filter').setBackground(MC_COLORS.card).setFontColor(MC_COLORS.slate).setFontSize(9).setFontWeight('bold').setVerticalAlignment('middle').setHorizontalAlignment('right');
  sheet.getRange('C11').setValue('All').setBackground(MC_COLORS.amberSoft).setFontColor(MC_COLORS.amberText).setFontWeight('bold').setHorizontalAlignment('center').setVerticalAlignment('middle');
  sheet.getRange('C11').setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInRange(settingsSheet.getRange('B2:B6'), true).build()
  );

  // Control 2: Live Search Box
  sheet.getRange('E11').setValue('Search Email / Name').setBackground(MC_COLORS.card).setFontColor(MC_COLORS.slate).setFontSize(9).setFontWeight('bold').setVerticalAlignment('middle').setHorizontalAlignment('right');
  sheet.getRange('F11:H11').merge().setValue('').setBackground(MC_COLORS.white).setBorder(true, true, true, true, false, false, MC_COLORS.sky, SpreadsheetApp.BorderStyle.SOLID).setVerticalAlignment('middle');

  // Control 3: Include Test Accounts Checkbox
  sheet.getRange('K11').setValue('Include Test?').setBackground(MC_COLORS.card).setFontColor(MC_COLORS.slate).setFontSize(9).setFontWeight('bold').setVerticalAlignment('middle').setHorizontalAlignment('right');
  sheet.getRange('L11').insertCheckboxes().setValue(true).setBackground(MC_COLORS.card).setHorizontalAlignment('center').setVerticalAlignment('middle');
  sheet.setRowHeight(11, 32);
  sheet.setRowHeight(12, 16);

  // --- LIVE FILTERED USER DIRECTORY PREVIEW ---
  sheet.getRange('B13:L13').merge()
    .setValue('  👥  LIVE USER DIRECTORY  (Auto-filtered from Emails tab)')
    .setBackground(MC_COLORS.navySoft)
    .setFontColor(MC_COLORS.white)
    .setFontSize(10)
    .setFontWeight('bold')
    .setVerticalAlignment('middle');
  sheet.setRowHeight(13, 28);

  var previewHeaders = [['Email', 'Name', '', 'Joined', 'Last Login', '', 'Status', 'Opt-In', '', 'Target Band', 'Source']];
  sheet.getRange('B14:L14').setValues(previewHeaders)
    .setBackground(MC_COLORS.slateSoft)
    .setFontColor(MC_COLORS.navy)
    .setFontSize(9)
    .setFontWeight('bold')
    .setVerticalAlignment('middle');
  sheet.setRowHeight(14, 24);

  // Clean FILTER formula in B15 returning matching columns cleanly
  sheet.getRange('B15').setFormula(
    '=IFERROR(FILTER({Emails!A2:A5000,Emails!B2:B5000,IF(Emails!A2:A5000="","",""),LEFT(Emails!C2:C5000,10),LEFT(Emails!D2:D5000,10),IF(Emails!A2:A5000="","",""),Emails!F2:F5000,Emails!H2:H5000,IF(Emails!A2:A5000="","",""),Emails!I2:I5000,Emails!J2:J5000},' +
    'Emails!A2:A5000<>"",' +
    'IF(C11="All",Emails!A2:A5000<>"",Emails!F2:F5000=C11),' +
    'IF(L11=TRUE,Emails!A2:A5000<>"",Emails!F2:F5000<>"Test"),' +
    'IF(F11="",Emails!A2:A5000<>"",REGEXMATCH(LOWER(Emails!A2:A5000&" "&Emails!B2:B5000),LOWER(F11)))),' +
    '"No matching users")'
  );
  sheet.getRange('B15:L24').setBackground(MC_COLORS.card).setFontSize(9).setVerticalAlignment('middle');
  sheet.setRowHeights(15, 10, 24);
  sheet.setRowHeight(25, 16);

  // --- HIDDEN HELPER SUMMARY TABLE (Rows 40..44) FOR CHARTS ---
  sheet.getRange('B40:C44').setValues([
    ['Status', 'Users'],
    ['Active', '=COUNTIF(Emails!F2:F5000,"Active")'],
    ['Warm', '=COUNTIF(Emails!F2:F5000,"Warm")'],
    ['Inactive', '=COUNTIF(Emails!F2:F5000,"Inactive")'],
    ['Test', '=COUNTIF(Emails!F2:F5000,"Test")'],
  ]).setFontColor(MC_COLORS.bg); // blends cleanly below viewport

  // --- CHART 1: User Activity Donut Chart ---
  var donut = sheet.newChart()
    .setChartType(Charts.ChartType.PIE)
    .addRange(sheet.getRange('B40:C44'))
    .setNumHeaders(1)
    .setOption('title', 'User Activity Breakdown')
    .setOption('pieHole', 0.55)
    .setOption('colors', [MC_COLORS.teal, MC_COLORS.amber, MC_COLORS.rose, MC_COLORS.slate])
    .setOption('backgroundColor', MC_COLORS.card)
    .setOption('legend', { position: 'bottom' })
    .setPosition(26, 2, 0, 0)
    .setOption('width', 470)
    .setOption('height', 260)
    .build();
  sheet.insertChart(donut);

  // --- CHART 2: Weekly Growth Line Chart (Future-Ready) ---
  var line = sheet.newChart()
    .setChartType(Charts.ChartType.AREA)
    .addRange(sheet.getParent().getSheetByName('Growth_KPIs').getRange('A2:B20'))
    .setNumHeaders(1)
    .setOption('title', 'Cumulative User Growth (Weekly)')
    .setOption('colors', [MC_COLORS.sky])
    .setOption('backgroundColor', MC_COLORS.card)
    .setOption('legend', { position: 'none' })
    .setPosition(26, 8, 0, 0)
    .setOption('width', 470)
    .setOption('height', 260)
    .build();
  sheet.insertChart(line);

  // Status badges inside preview column H
  var previewStatus = sheet.getRange('H15:H24');
  sheet.setConditionalFormatRules([
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Active').setBackground(MC_COLORS.tealSoft).setFontColor(MC_COLORS.tealText).setBold(true).setRanges([previewStatus]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Warm').setBackground(MC_COLORS.amberSoft).setFontColor(MC_COLORS.amberText).setBold(true).setRanges([previewStatus]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Inactive').setBackground(MC_COLORS.roseSoft).setFontColor(MC_COLORS.roseText).setBold(true).setRanges([previewStatus]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Test').setBackground(MC_COLORS.slateSoft).setFontColor(MC_COLORS.slate).setBold(true).setRanges([previewStatus]).build(),
  ]);
}

function makeKpiCard_(sheet, labelA1, valA1, subA1, label, formula, subFormula, accent) {
  sheet.getRange(labelA1).merge()
    .setValue(label)
    .setBackground(MC_COLORS.card)
    .setFontColor(MC_COLORS.slate)
    .setFontSize(8)
    .setFontWeight('bold')
    .setHorizontalAlignment('left')
    .setVerticalAlignment('bottom')
    .setBorder(true, true, false, true, false, false, accent, SpreadsheetApp.BorderStyle.SOLID_THICK);

  sheet.getRange(valA1).merge()
    .setFormula(formula)
    .setBackground(MC_COLORS.card)
    .setFontColor(accent)
    .setFontSize(22)
    .setFontWeight('bold')
    .setHorizontalAlignment('left')
    .setVerticalAlignment('middle')
    .setBorder(false, true, false, true, false, false, MC_COLORS.border, SpreadsheetApp.BorderStyle.SOLID);

  sheet.getRange(subA1).merge()
    .setFormula(subFormula)
    .setBackground(MC_COLORS.card)
    .setFontColor(MC_COLORS.slate)
    .setFontSize(8)
    .setHorizontalAlignment('left')
    .setVerticalAlignment('top')
    .setBorder(false, true, true, true, false, false, MC_COLORS.border, SpreadsheetApp.BorderStyle.SOLID);
}

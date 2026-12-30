/**
 * MockCompass -> Google Sheets Newsletter Email Sync (ONE-WAY EXPORT ONLY)
 *
 * Security design:
 *  - Cloudflare D1 (`mockcompass-db`) stays the live source of truth for logins & scores.
 *  - This script pulls ONLY email, name, joined_utc, and last_login_utc once per day
 *    into a private Google Sheet so you can manage your newsletter cleanly.
 *
 * Setup (takes ~30 seconds):
 *  1. Add a strong random secret named `ADMIN_EXPORT_TOKEN` inside:
 *     Cloudflare Dashboard -> Workers -> mockcompass-eval -> Settings -> Runtime variables and secrets
 *  2. Create a Google Sheet named "MockCompass Users (Newsletter)".
 *  3. Open Extensions -> Apps Script, paste this entire file, and Save.
 *  4. Open Project Settings -> Script Properties and add:
 *       Key:   ADMIN_EXPORT_TOKEN
 *       Value: <same secret you saved in Cloudflare>
 *  5. Run `syncMockCompassEmails()` once and grant UrlFetchApp permission.
 *  6. Open Triggers (clock icon) -> Add Trigger -> `syncMockCompassEmails` -> Time-driven -> Day timer.
 */
function syncMockCompassEmails() {
  var token = PropertiesService.getScriptProperties().getProperty('ADMIN_EXPORT_TOKEN');
  if (!token) {
    throw new Error('Set ADMIN_EXPORT_TOKEN in Project Settings -> Script Properties first.');
  }

  var url = 'https://mockcompass.app/api/admin/users-export?format=json';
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

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('Emails') || ss.insertSheet('Emails');
  sheet.clearContents();

  var rows = [['Email', 'Name', 'Joined (UTC)', 'Last Login (UTC)']];
  for (var i = 0; i < users.length; i++) {
    var u = users[i];
    rows.push([u.email || '', u.name || '', u.createdAt || '', u.lastLoginAt || '']);
  }

  sheet.getRange(1, 1, rows.length, 4).setValues(rows);
  sheet.getRange(1, 1, 1, 4).setFontWeight('bold');
  sheet.setFrozenRows(1);
}

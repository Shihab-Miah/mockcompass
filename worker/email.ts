/**
 * MockCompass Welcome Email Sender (Option B — Resend Free Tier, 100/day)
 *
 * Dual-Layer Free Architecture (200 welcome emails/day at $0):
 *   1. Option B (this file): Sends instantly on first-time Google signup via Resend
 *      when `RESEND_API_KEY` is configured and daily Resend count < 100.
 *   2. Option A (Apps Script `MailApp`): Automatically catches any user whose
 *      `welcome_sent_at` is still NULL (e.g. if Resend isn't configured yet,
 *      hits 100/day, or fails transiently) within 1-2 minutes, up to 100/day.
 *   3. Once both hit 100/day, sending rests cleanly until 00:00 UTC.
 *
 * Duplicate prevention:
 *   - Atomic D1 claim: `UPDATE users SET welcome_sent_at = ? WHERE id = ? AND welcome_sent_at IS NULL`
 *   - Rollback to NULL only if the provider HTTP request actually fails.
 */
import type { D1Database, WorkerEnv } from './types.ts';

export const RESEND_DAILY_LIMIT = 100;
export const WELCOME_MASCOT_URL = 'https://mockcompass.app/email-welcome-mascot.png';

function utcDayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function escapeHtml(raw: string): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function firstNameFrom(name: string, email: string): string {
  const clean = (name || '').trim();
  if (clean) return clean.split(/\s+/)[0].slice(0, 32);
  const local = (email || '').split('@')[0] || 'there';
  return local.replace(/[._-]+/g, ' ').trim().slice(0, 24) || 'there';
}

export function buildWelcomeEmailHtml(name: string, email: string): string {
  const first = escapeHtml(firstNameFrom(name, email));
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>Welcome to MockCompass</title>
</head>
<body style="margin:0;padding:0;background-color:#F1F5F9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0F172A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#F1F5F9;padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background-color:#FFFFFF;border-radius:20px;overflow:hidden;border:1px solid #E2E8F0;box-shadow:0 8px 28px rgba(15,23,42,0.08);">
          <!-- Hero Banner -->
          <tr>
            <td align="center" style="background:linear-gradient(135deg,#0F172A 0%,#0D9488 100%);background-color:#0F172A;padding:28px 24px 20px;">
              <img src="${WELCOME_MASCOT_URL}" width="112" height="112" alt="MockCompass Bunny Mascot" style="display:block;width:112px;height:112px;border-radius:999px;background-color:#FFFFFF;padding:4px;border:3px solid #38BDF8;" />
              <p style="margin:14px 0 4px;font-size:11px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:#99F6E4;">MOCKCOMPASS · ACADEMIC IELTS</p>
              <h1 style="margin:0;font-size:24px;line-height:1.25;font-weight:800;color:#FFFFFF;">Welcome aboard, ${first}!</h1>
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td style="padding:26px 28px 12px;">
              <p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#334155;">
                Your free <strong>MockCompass</strong> account is ready — and your progress, saved essays, vocabulary cards, and band scores now sync automatically across every device.
              </p>

              <!-- 3 Feature Cards -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:18px 0;">
                <tr>
                  <td style="padding:12px 14px;background-color:#F8FAFC;border:1px solid #E2E8F0;border-left:4px solid #0D9488;border-radius:10px;">
                    <p style="margin:0;font-size:13px;font-weight:800;color:#0F172A;">📖 Reading with Split View</p>
                    <p style="margin:3px 0 0;font-size:12px;line-height:1.5;color:#475569;">Read passages and answer questions side-by-side (even on mobile!), highlight text, and double-click words to save to Vocab.</p>
                  </td>
                </tr>
                <tr><td style="height:10px;"></td></tr>
                <tr>
                  <td style="padding:12px 14px;background-color:#F8FAFC;border:1px solid #E2E8F0;border-left:4px solid #D97706;border-radius:10px;">
                    <p style="margin:0;font-size:13px;font-weight:800;color:#0F172A;">✍️ Writing Task 1 &amp; 2 Reviews</p>
                    <p style="margin:3px 0 0;font-size:12px;line-height:1.5;color:#475569;">Get instant criterion-by-criterion band estimates with line-by-line upgrades. Signed-in accounts unlock <strong>25 free reviews/day</strong>.</p>
                  </td>
                </tr>
                <tr><td style="height:10px;"></td></tr>
                <tr>
                  <td style="padding:12px 14px;background-color:#F8FAFC;border:1px solid #E2E8F0;border-left:4px solid #0284C7;border-radius:10px;">
                    <p style="margin:0;font-size:13px;font-weight:800;color:#0F172A;">🎙️ Realistic Speaking Simulator</p>
                    <p style="margin:3px 0 0;font-size:12px;line-height:1.5;color:#475569;">Timed Part 1, sealed Part 2 cue card with 1-minute prep, and Part 3 follow-ups with live transcript feedback.</p>
                  </td>
                </tr>
              </table>

              <!-- Primary CTA -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:22px 0 10px;">
                <tr>
                  <td align="center">
                    <a href="https://mockcompass.app/" style="display:inline-block;background-color:#0D9488;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:800;padding:13px 28px;border-radius:12px;">
                      Start Practicing Now →
                    </a>
                  </td>
                </tr>
              </table>

              <!-- Quick links -->
              <p style="margin:14px 0 4px;text-align:center;font-size:12px;color:#64748B;">
                <a href="https://mockcompass.app/ielts-reading-practice/" style="color:#0284C7;text-decoration:none;font-weight:600;">Reading</a>
                &nbsp;·&nbsp;
                <a href="https://mockcompass.app/ielts-writing-practice/" style="color:#D97706;text-decoration:none;font-weight:600;">Writing</a>
                &nbsp;·&nbsp;
                <a href="https://mockcompass.app/ielts-listening-practice/" style="color:#0D9488;text-decoration:none;font-weight:600;">Listening</a>
                &nbsp;·&nbsp;
                <a href="https://mockcompass.app/ielts-speaking-practice/" style="color:#7C3AED;text-decoration:none;font-weight:600;">Speaking</a>
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td align="center" style="background-color:#F8FAFC;border-top:1px solid #E2E8F0;padding:16px 24px;">
              <p style="margin:0;font-size:11px;line-height:1.5;color:#64748B;">
                You received this welcome email because you signed in to <strong>mockcompass.app</strong>.<br />
                Wishing you a Band 8+ score — the MockCompass Team
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function buildWelcomeEmailText(name: string, email: string): string {
  const first = firstNameFrom(name, email);
  return [
    `Welcome to MockCompass, ${first}!`,
    '',
    'Your free MockCompass account is ready, and your progress now syncs across every device.',
    '',
    'Jump straight into practice:',
    '- Home:      https://mockcompass.app/',
    '- Reading:   https://mockcompass.app/ielts-reading-practice/',
    '- Writing:   https://mockcompass.app/ielts-writing-practice/',
    '- Listening: https://mockcompass.app/ielts-listening-practice/',
    '- Speaking:  https://mockcompass.app/ielts-speaking-practice/',
    '',
    'Signed-in accounts unlock 25 free reviews per day.',
    'Wishing you a Band 8+ score — the MockCompass Team',
  ].join('\n');
}

/**
 * Attempts to send a welcome email via Resend (Option B, max 100/day).
 * Never throws: if Resend isn't configured, quota is hit, or sending fails,
 * leaves `users.welcome_sent_at` as NULL so Apps Script (Option A) catches it cleanly.
 */
export async function trySendWelcomeEmailResend(
  db: D1Database,
  env: WorkerEnv,
  user: { id: string; email: string; name: string }
): Promise<{ sent: boolean; reason: string }> {
  const apiKey = env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    return { sent: false, reason: 'resend_not_configured' };
  }
  const fromAddr = env.RESEND_FROM_EMAIL?.trim() || 'MockCompass <onboarding@resend.dev>';
  const day = utcDayKey();

  // Check Resend daily quota (cap = 100/day)
  const quotaRow = await db
    .prepare('SELECT count FROM email_quota WHERE provider = ?1 AND day_utc = ?2')
    .bind('resend', day)
    .first<{ count: number }>();
  if ((quotaRow?.count ?? 0) >= RESEND_DAILY_LIMIT) {
    return { sent: false, reason: 'resend_quota_full' };
  }

  // Atomic DB claim — guarantees zero duplicate welcome emails even on concurrent callbacks
  const now = Date.now();
  const claim = await db
    .prepare('UPDATE users SET welcome_sent_at = ?1 WHERE id = ?2 AND welcome_sent_at IS NULL')
    .bind(now, user.id)
    .run();
  if ((claim.meta?.changes ?? 0) === 0) {
    return { sent: false, reason: 'already_claimed' };
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromAddr,
        to: [user.email],
        subject: 'Welcome to MockCompass — Your IELTS Practice Hub is Ready',
        html: buildWelcomeEmailHtml(user.name, user.email),
        text: buildWelcomeEmailText(user.name, user.email),
      }),
    });

    if (!res.ok) {
      // Roll back claim so Option A (Apps Script MailApp) picks this user up cleanly
      await db.prepare('UPDATE users SET welcome_sent_at = NULL WHERE id = ?1').bind(user.id).run();
      return { sent: false, reason: `resend_http_${res.status}` };
    }

    // Increment daily Resend counter
    await db
      .prepare(
        `INSERT INTO email_quota (provider, day_utc, count) VALUES ('resend', ?1, 1)
         ON CONFLICT(provider, day_utc) DO UPDATE SET count = count + 1`
      )
      .bind(day)
      .run();

    return { sent: true, reason: 'sent_resend' };
  } catch {
    await db.prepare('UPDATE users SET welcome_sent_at = NULL WHERE id = ?1').bind(user.id).run();
    return { sent: false, reason: 'resend_network_error' };
  }
}

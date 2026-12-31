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
export const WELCOME_MASCOT_URL = 'https://mockcompass.app/email-mascot-victory.png';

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
<body style="margin:0;padding:0;background-color:#F8FAFC;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0F172A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#F8FAFC;padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:520px;background-color:#FFFFFF;border:1px solid #E2E8F0;border-radius:14px;">
          <tr>
            <td style="padding:28px 26px;">
              <!-- Minimal Brand Lockup -->
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin-bottom:22px;">
                <tr>
                  <td valign="middle" style="padding-right:10px;">
                    <img src="${WELCOME_MASCOT_URL}" width="44" height="44" alt="MockCompass" style="display:block;width:44px;height:44px;border-radius:10px;background-color:#F0F9FF;padding:2px;border:0;" />
                  </td>
                  <td valign="middle">
                    <div style="font-size:15px;font-weight:800;color:#0F172A;letter-spacing:-0.2px;line-height:1.2;">MockCompass</div>
                    <div style="font-size:11px;color:#64748B;line-height:1.3;">Academic IELTS Practice</div>
                  </td>
                </tr>
              </table>

              <!-- Founder Note Body -->
              <h1 style="margin:0 0 12px;font-size:22px;line-height:1.25;letter-spacing:-0.4px;font-weight:800;color:#0F172A;">Hi ${first}, welcome to MockCompass.</h1>
              <p style="margin:0 0 12px;font-size:14.5px;line-height:1.68;color:#334155;">
                I noticed you just signed in &mdash; glad to have you here. I built MockCompass so students have a calm, distraction-free place to practice Academic IELTS and actually keep track of every attempt.
              </p>
              <p style="margin:0 0 18px;font-size:14.5px;line-height:1.68;color:#334155;">
                Everything you save &mdash; answers, writing reviews, vocabulary, and notes &mdash; now syncs automatically across your phone and laptop.
              </p>

              <!-- Sleek Minimal CTA -->
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:4px 0 22px;">
                <tr>
                  <td align="center" style="border-radius:10px;background-color:#0F172A;">
                    <a href="https://mockcompass.app/" style="display:inline-block;padding:11px 22px;font-size:13px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:10px;">
                      Open workspace &rarr;
                    </a>
                  </td>
                </tr>
              </table>

              <!-- Personal Founder Signature -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-top:1px solid #E2E8F0;">
                <tr>
                  <td valign="middle" width="52" style="padding-right:10px;padding-top:16px;">
                    <img src="${WELCOME_MASCOT_URL}" width="42" height="42" alt="MockCompass Bunny" style="display:block;width:42px;height:42px;border-radius:999px;background-color:#E0F2FE;padding:2px;border:0;" />
                  </td>
                  <td valign="middle" style="padding-top:16px;font-size:12.5px;line-height:1.5;color:#64748B;">
                    <div style="font-weight:700;color:#0F172A;">Shihab</div>
                    <div>Founder, MockCompass &middot; Reply anytime, I read every note.</div>
                  </td>
                </tr>
              </table>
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
    `Hi ${first}, welcome to MockCompass.`,
    '',
    'I noticed you just signed in — glad to have you here. I built MockCompass so students have a calm, distraction-free place to practice Academic IELTS and actually keep track of every attempt.',
    '',
    'Everything you save — answers, writing reviews, vocabulary, and notes — now syncs automatically across your phone and laptop.',
    '',
    'Open workspace: https://mockcompass.app/',
    '',
    'Shihab',
    'Founder, MockCompass · Reply anytime, I read every note.',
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
  const fromAddr = env.RESEND_FROM_EMAIL?.trim() || 'Shihab from MockCompass <hello@mockcompass.app>';
  const replyTo = env.RESEND_REPLY_TO?.trim() || 'hello@mockcompass.app';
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
        reply_to: replyTo,
        subject: `Welcome to MockCompass, ${firstNameFrom(user.name, user.email)}`,
        html: buildWelcomeEmailHtml(user.name, user.email),
        text: buildWelcomeEmailText(user.name, user.email),
        headers: {
          'List-Unsubscribe': `<mailto:${replyTo}?subject=unsubscribe>`,
          'X-Entity-Ref-ID': `mc-welcome-${user.id}`,
        },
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

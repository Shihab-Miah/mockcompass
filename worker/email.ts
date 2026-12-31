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
<body style="margin:0;padding:0;background-color:#FFF9F3;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1E293B;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#FFF9F3;padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:520px;background-color:#FFFFFF;border-radius:20px;overflow:hidden;border:1px solid #E7E0D6;">
          <!-- Clean Light Header with Official Mascot -->
          <tr>
            <td align="center" style="padding:30px 24px 8px;background-color:#FFFFFF;">
              <img src="${WELCOME_MASCOT_URL}" width="128" height="128" alt="MockCompass Bunny" style="display:block;width:128px;height:128px;border:0;outline:none;text-decoration:none;" />
              <p style="margin:12px 0 4px;font-size:12px;font-weight:700;letter-spacing:0.6px;color:#0D9488;">MockCompass</p>
              <h1 style="margin:0;font-size:23px;line-height:1.3;font-weight:800;color:#0F172A;">Hi ${first}, glad you're here!</h1>
            </td>
          </tr>

          <!-- Friendly Personal Note -->
          <tr>
            <td style="padding:12px 28px 24px;background-color:#FFFFFF;">
              <p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#334155;">
                Thanks for signing in to MockCompass. Your answers, writing drafts, vocabulary notebook, and practice history now save automatically whenever you switch devices.
              </p>
              <p style="margin:0 0 18px;font-size:15px;line-height:1.65;color:#334155;">
                Whenever you're ready, jump into a Reading passage (with mobile Split View), draft a Writing task, or try a timed Speaking session.
              </p>

              <!-- Single Clean CTA -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:6px 0 22px;">
                <tr>
                  <td align="center">
                    <a href="https://mockcompass.app/" style="display:inline-block;background-color:#0D9488;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:700;padding:12px 26px;border-radius:12px;">
                      Open MockCompass
                    </a>
                  </td>
                </tr>
              </table>

              <p style="margin:0;padding-top:16px;border-top:1px solid #F1ECE4;font-size:13px;line-height:1.6;color:#64748B;">
                Spot a bug or want a feature added? Just reply to this email — I read every message.<br /><br />
                Best,<br />
                <strong style="color:#0F172A;">Shihab</strong> · MockCompass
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
    `Hi ${first}, glad you're here!`,
    '',
    'Thanks for signing in to MockCompass. Your answers, writing drafts, vocabulary notebook, and practice history now save automatically across devices.',
    '',
    'Open MockCompass: https://mockcompass.app/',
    '',
    'Spot a bug or want a feature added? Just reply to this email — I read every message.',
    '',
    'Best,',
    'Shihab · MockCompass',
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

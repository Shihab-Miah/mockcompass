import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  CloudOff,
  Loader2,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { BUILD_META } from '../config/buildMeta';
import {
  countGuestSyncableItems,
  isSameOriginCloudHost,
  startGoogleSignIn,
  type CloudUser,
} from '../utils/cloudSync';

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'error';

interface AccountMenuProps {
  user: CloudUser | null;
  authConfigured: boolean;
  syncStatus: SyncStatus;
  lastSyncedLabel: string | null;
  onSyncNow: () => void;
  onSignOut: () => void;
  onOpenLegal: () => void;
  compact?: boolean;
}

export function AccountMenu({
  user,
  authConfigured,
  syncStatus,
  lastSyncedLabel,
  onSyncNow,
  onSignOut,
  onOpenLegal,
  compact = false,
}: AccountMenuProps) {
  const [open, setOpen] = useState(false);
  const [signInModalOpen, setSignInModalOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const guestCounts = signInModalOpen ? countGuestSyncableItems() : null;
  const onCloudDomain = isSameOriginCloudHost();

  if (!user) {
    return (
      <>
        <button
          type="button"
          onClick={() => setSignInModalOpen(true)}
          aria-label="Sign in to sync progress"
          title="Sign in to save band scores, streaks & notes across devices"
          className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-bold transition hover:opacity-90"
          style={{
            borderColor: 'var(--mc-border)',
            backgroundColor: 'var(--mc-surface-muted)',
            color: 'var(--mc-text)',
          }}
        >
          <LogIn className="h-3.5 w-3.5" style={{ color: 'var(--mc-brand)' }} />
          {!compact && <span className="hidden sm:inline">Sign in</span>}
        </button>

        {signInModalOpen && (
          <div
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setSignInModalOpen(false);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Sign in to MockCompass"
              className="mc-sheet max-h-[calc(100dvh-2rem)] w-full max-w-sm overflow-y-auto rounded-2xl border p-5 shadow-2xl"
              style={{
                backgroundColor: 'var(--mc-surface)',
                borderColor: 'var(--mc-border)',
                color: 'var(--mc-text)',
              }}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-extrabold leading-tight">
                    Sync Your Progress
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--mc-muted)' }}>
                    Keep band scores, streaks, notes, vocab cards, essays, and transcripts safe across phone &amp; laptop.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSignInModalOpen(false)}
                  aria-label="Close sign in dialog"
                  className="rounded-lg border p-1.5 transition hover:opacity-80"
                  style={{ borderColor: 'var(--mc-border)', color: 'var(--mc-text)' }}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {guestCounts && guestCounts.total > 0 && (
                <div
                  className="mt-3.5 rounded-xl border px-3 py-2.5 text-xs"
                  style={{
                    borderColor: 'var(--mc-reading)',
                    backgroundColor: 'var(--mc-reading-soft)',
                    color: 'var(--mc-text)',
                  }}
                >
                  <p className="font-extrabold" style={{ color: 'var(--mc-reading)' }}>
                    Your local work transfers automatically:
                  </p>
                  <p className="mt-0.5 text-[11px] font-medium">
                    {guestCounts.tests} test(s) · {guestCounts.attempts} score(s) · {guestCounts.vocab} vocab · {guestCounts.notes} note(s) · {guestCounts.visitDays} active day(s)
                  </p>
                </div>
              )}

              <div className="mt-4 space-y-2.5">
                {authConfigured && onCloudDomain ? (
                  <button
                    type="button"
                    onClick={() => startGoogleSignIn()}
                    className="flex w-full items-center justify-center gap-2.5 rounded-xl border px-4 py-2.5 text-sm font-extrabold shadow-sm transition hover:opacity-90"
                    style={{
                      backgroundColor: 'var(--mc-brand)',
                      borderColor: 'var(--mc-brand)',
                      color: '#fff',
                    }}
                  >
                    <GoogleMark />
                    <span>Continue with Google</span>
                  </button>
                ) : (
                  <div
                    className="rounded-xl border px-3 py-2.5 text-xs leading-relaxed"
                    style={{
                      borderColor: 'var(--mc-border)',
                      backgroundColor: 'var(--mc-surface-muted)',
                      color: 'var(--mc-muted)',
                    }}
                  >
                    <p className="font-bold" style={{ color: 'var(--mc-text)' }}>
                      {onCloudDomain ? 'Google Sign-In is finishing setup' : 'Cloud Sign-In works on mockcompass.app'}
                    </p>
                    <p className="mt-1">
                      {onCloudDomain
                        ? 'Your practice stays saved locally in this browser right now. Once Google Sign-In is enabled by the site admin, you can merge everything in one tap.'
                        : 'Open https://mockcompass.app to sign in and sync your progress across devices.'}
                    </p>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setSignInModalOpen(false)}
                  className="w-full rounded-xl border px-4 py-2 text-xs font-bold transition hover:opacity-85"
                  style={{ borderColor: 'var(--mc-border)', color: 'var(--mc-text)' }}
                >
                  Continue as Guest (saves locally)
                </button>
              </div>

              <div className="mt-4 flex items-center justify-between border-t pt-3 text-[11px]" style={{ borderColor: 'var(--mc-border)', color: 'var(--mc-muted)' }}>
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="h-3.5 w-3.5" style={{ color: 'var(--mc-reading)' }} />
                  Basic profile only · Zero ads
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSignInModalOpen(false);
                    onOpenLegal();
                  }}
                  className="font-bold underline hover:opacity-80"
                  style={{ color: 'var(--mc-text)' }}
                >
                  Privacy &amp; Terms
                </button>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  const initial = (user.name || user.email || '?').trim().charAt(0).toUpperCase();

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Account and cloud sync"
        className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 transition hover:opacity-90"
        style={{
          borderColor:
            syncStatus === 'error'
              ? '#dc2626'
              : syncStatus === 'syncing'
                ? 'var(--mc-brand)'
                : 'var(--mc-reading)',
          backgroundColor: 'var(--mc-brand-soft)',
          color: 'var(--mc-brand)',
        }}
      >
        {user.avatarUrl ? (
          <img
            src={user.avatarUrl}
            alt={user.name || 'Account avatar'}
            className="h-full w-full object-cover"
            referrerPolicy="no-referrer"
          />
        ) : (
          <span className="text-xs font-extrabold">{initial}</span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Account menu"
          className="mc-sheet absolute right-0 mt-2 max-h-[calc(100dvh-4.5rem)] w-64 max-w-[calc(100vw-1rem)] overflow-y-auto rounded-xl border p-3.5 shadow-xl"
          style={{
            backgroundColor: 'var(--mc-surface)',
            borderColor: 'var(--mc-border)',
            color: 'var(--mc-text)',
          }}
        >
          <div className="border-b pb-2.5" style={{ borderColor: 'var(--mc-border)' }}>
            <p className="truncate text-sm font-extrabold">{user.name || 'IELTS Learner'}</p>
            <p className="truncate text-[11px]" style={{ color: 'var(--mc-muted)' }}>
              {user.email}
            </p>
          </div>

          <div className="my-2.5 flex items-center justify-between gap-2 text-[11px] font-semibold">
            <span className="inline-flex items-center gap-1.5" style={{ color: syncStatus === 'error' ? '#dc2626' : 'var(--mc-reading)' }}>
              {syncStatus === 'syncing' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" style={{ color: 'var(--mc-brand)' }} />
              ) : syncStatus === 'error' ? (
                <CloudOff className="h-3.5 w-3.5" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" />
              )}
              <span>
                {syncStatus === 'syncing'
                  ? 'Syncing…'
                  : syncStatus === 'error'
                    ? 'Offline — saved locally'
                    : lastSyncedLabel
                      ? `Synced ${lastSyncedLabel}`
                      : 'Cloud sync active'}
              </span>
            </span>
          </div>

          <div className="space-y-1.5">
            <button
              type="button"
              disabled={syncStatus === 'syncing'}
              onClick={() => {
                onSyncNow();
              }}
              className="flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-xs font-bold transition hover:opacity-85 disabled:opacity-50"
              style={{ borderColor: 'var(--mc-border)', color: 'var(--mc-text)' }}
            >
              {syncStatus === 'syncing' ? (
                <Cloud className="h-3.5 w-3.5 animate-pulse" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              <span>Sync Now</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenLegal();
              }}
              className="flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-xs font-bold transition hover:opacity-85"
              style={{ borderColor: 'var(--mc-border)', color: 'var(--mc-muted)' }}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Privacy &amp; Terms</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onSignOut();
              }}
              className="flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-xs font-bold transition hover:opacity-85"
              style={{ borderColor: 'var(--mc-border)', color: '#dc2626' }}
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function GoogleMark() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" className="shrink-0">
      <path
        fill="#ffffff"
        d="M21.35 11.1h-9.18v2.92h5.27c-.23 1.24-.94 2.29-2 2.99v2.48h3.23c1.89-1.74 2.98-4.3 2.98-7.32 0-.69-.06-1.07-.3-1.07z"
      />
      <path
        fill="#ffffff"
        fillOpacity="0.92"
        d="M12.17 22c2.7 0 4.96-.9 6.61-2.43l-3.23-2.48c-.9.6-2.04.96-3.38.96-2.6 0-4.8-1.76-5.59-4.12H3.24v2.56A9.99 9.99 0 0 0 12.17 22z"
      />
      <path
        fill="#ffffff"
        fillOpacity="0.82"
        d="M6.58 13.93A6.01 6.01 0 0 1 6.26 12c0-.67.12-1.32.32-1.93V7.51H3.24A9.99 9.99 0 0 0 2.17 12c0 1.61.39 3.13 1.07 4.49l3.34-2.56z"
      />
      <path
        fill="#ffffff"
        fillOpacity="0.95"
        d="M12.17 5.95c1.47 0 2.79.51 3.83 1.5l2.87-2.87C17.12 2.96 14.87 2 12.17 2a9.99 9.99 0 0 0-8.93 5.51l3.34 2.56c.79-2.36 2.99-4.12 5.59-4.12z"
      />
    </svg>
  );
}

export function LegalModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/50 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="MockCompass Privacy Policy and Terms"
        className="mc-sheet flex max-h-[85vh] w-full max-w-lg flex-col rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: 'var(--mc-surface)',
          borderColor: 'var(--mc-border)',
          color: 'var(--mc-text)',
        }}
      >
        <div className="flex items-center justify-between border-b px-5 py-4" style={{ borderColor: 'var(--mc-border)' }}>
          <h2 className="font-display text-lg font-extrabold">Privacy Policy &amp; Terms</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close privacy and terms"
            className="rounded-lg border p-1.5 transition hover:opacity-80"
            style={{ borderColor: 'var(--mc-border)', color: 'var(--mc-text)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="space-y-4 overflow-y-auto px-5 py-4 text-xs leading-relaxed">
          <section>
            <h3 className="text-sm font-extrabold">What data MockCompass stores</h3>
            <p className="mt-1" style={{ color: 'var(--mc-muted)' }}>
              When you practice as a guest, all progress stays strictly in your browser&apos;s local storage.
              If you sign in with Google, we request only basic identity fields (<code>openid</code>, <code>email</code>, <code>profile</code> — email address, display name, and avatar URL) to sync your IELTS answers, essays, speaking transcripts, band scores, streak calendar, study notes, and vocab cards in Cloudflare D1.
            </p>
          </section>
          <section>
            <h3 className="text-sm font-extrabold">Audio &amp; automated feedback</h3>
            <p className="mt-1" style={{ color: 'var(--mc-muted)' }}>
              Raw Speaking microphone recordings stay strictly local in your browser and are never uploaded to our database.
              When you request a Writing or Speaking review, only your text essay or transcript, speaking duration, and relevant prompt are sent over HTTPS for scoring. Band scores are practice estimates and may vary from a human examiner.
            </p>
          </section>
          <section>
            <h3 className="text-sm font-extrabold">Security, cookies &amp; zero ads</h3>
            <p className="mt-1" style={{ color: 'var(--mc-muted)' }}>
              We use a single essential <code>HttpOnly; Secure; SameSite=Lax</code> session cookie solely to keep you signed in. Raw session tokens are never stored in the database (only SHA-256 hashes). We do not sell, rent, or share personal data with advertisers.
            </p>
          </section>
          <section>
            <h3 className="text-sm font-extrabold">Disclaimer &amp; data deletion</h3>
            <p className="mt-1" style={{ color: 'var(--mc-muted)' }}>
              {BUILD_META.disclaimer} To request account or cloud data deletion, contact <strong>shihabmiah.me@gmail.com</strong> from your signed-in Google email address.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}

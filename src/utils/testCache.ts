/**
 * Clears cached per-test localStorage entries cleanly using `removeItem`
 * (instead of writing empty `{}`/`false` placeholders), so resetting a test
 * leaves zero stale cached data behind.
 */

export function removeStorageKeys(keys: string[]): void {
  if (typeof window === 'undefined') return;
  const run = () => {
    for (const key of keys) {
      try {
        window.localStorage.removeItem(key);
      } catch {
        // Ignore blocked/restricted storage
      }
    }
  };
  // Defer past React 19 state-updater commits so setPersisted doesn't re-write empty `{}`/`false` right after removeItem
  run();
  window.setTimeout(run, 0);
}

export function clearListeningCacheKeys(testId: string): void {
  removeStorageKeys([
    `mc:v2:${testId}:l-answers`,
    `mc:v2:${testId}:l-flags`,
    `mc:v2:${testId}:l-submitted`,
    `mc:v2:${testId}:l-timer`,
  ]);
}

export function clearReadingCacheKeys(testId: string): void {
  removeStorageKeys([
    `mc:v2:${testId}:r-answers`,
    `mc:v2:${testId}:r-flags`,
    `mc:v2:${testId}:r-highlights`,
    `mc:v2:${testId}:r-submitted`,
    `mc:v2:${testId}:r-timer`,
  ]);
}

export function clearWritingCacheKeys(testId: string): void {
  removeStorageKeys([
    `mc:v2:${testId}:w1-draft`,
    `mc:v2:${testId}:w2-draft`,
    `mc:v2:${testId}:w1-timer`,
    `mc:v2:${testId}:w2-timer`,
    `mc:v2:${testId}:w1-submitted`,
    `mc:v2:${testId}:w2-submitted`,
    `mc:v2:${testId}:w-submitted`,
    `mc:v2:${testId}:w-results`,
    `mc:v2:${testId}:w-timer`,
  ]);
}

export function clearSpeakingCacheKeys(testId: string): void {
  removeStorageKeys([
    `mc:v2:${testId}:s-notes`,
    `mc:v2:${testId}:s-transcript`,
    `mc:v2:${testId}:s-transcripts`,
    `mc:v2:${testId}:s-durations`,
    `mc:v2:${testId}:s-results`,
    `mc:v2:${testId}:s-full-result`,
    `mc:v2:${testId}:s-played`,
    // Remove legacy unscoped keys too so fresh retries never bleed old data
    'mc:v2:speaking-notes',
    'mc:v2:speaking-transcript',
  ]);
}

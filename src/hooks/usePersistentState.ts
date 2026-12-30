import { useCallback, useEffect, useState } from 'react';

export function usePersistentState<T>(key: string, initialValue: T): [T, (next: T | ((prev: T) => T)) => void] {
  const [state, setState] = useState<T>(() => {
    try {
      const stored = window.localStorage.getItem(key);
      if (stored !== null) {
        return JSON.parse(stored) as T;
      }
    } catch {
      // Ignore corrupt/blocked storage and fall back to initialValue
    }
    return initialValue;
  });

  const setPersisted = useCallback(
    (next: T | ((prev: T) => T)) => {
      setState((prev) => {
        const resolved = typeof next === 'function' ? (next as (p: T) => T)(prev) : next;
        try {
          window.localStorage.setItem(key, JSON.stringify(resolved));
          window.dispatchEvent(new CustomEvent('mc:local-persist', { detail: { key } }));
        } catch {
          // Storage full or unavailable
        }
        return resolved;
      });
    },
    [key]
  );

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === key && e.newValue !== null) {
        try {
          setState(JSON.parse(e.newValue) as T);
        } catch {
          // Ignore malformed event payload
        }
      }
    };
    const onCloudSynced = () => {
      try {
        const raw = window.localStorage.getItem(key);
        if (raw !== null) {
          setState(JSON.parse(raw) as T);
        }
      } catch {
        // Ignore malformed synced payload
      }
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('mc:cloud-synced', onCloudSynced);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('mc:cloud-synced', onCloudSynced);
    };
  }, [key]);

  return [state, setPersisted];
}

export interface VocabCard {
  id: string;
  word: string;
  contextSentence: string;
  sourceLabel: string;
  pos?: string;
  definition: string;
  bn?: string;
  hi?: string;
  ur?: string;
  intervalDays: number;
  ease: number;
  reps: number;
  dueAt: number;
}

/** Lightweight SM-2 scheduler for VocabNotebook flashcard review. */
export function scheduleVocabCard(card: VocabCard, rating: 1 | 2 | 3 | 4): VocabCard {
  const now = Date.now();
  const day = 86_400_000;
  let { intervalDays, ease, reps } = card;

  if (rating === 1) {
    reps = 0;
    intervalDays = 0.01; // ~15 minutes
    ease = Math.max(1.3, ease - 0.2);
  } else if (rating === 2) {
    reps = reps + 1;
    intervalDays = reps === 1 ? 1 : Math.max(1, Math.round(intervalDays * 1.2));
    ease = Math.max(1.3, ease - 0.12);
  } else if (rating === 3) {
    reps = reps + 1;
    intervalDays = reps === 1 ? 1 : reps === 2 ? 4 : Math.round(intervalDays * ease);
  } else {
    reps = reps + 1;
    intervalDays = reps === 1 ? 3 : Math.round(intervalDays * ease * 1.3);
    ease = ease + 0.15;
  }

  return {
    ...card,
    reps,
    ease: Number(ease.toFixed(2)),
    intervalDays,
    dueAt: now + Math.round(intervalDays * day),
  };
}

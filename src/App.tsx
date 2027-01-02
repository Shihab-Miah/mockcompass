import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, RefreshCw, ShieldAlert } from 'lucide-react';
import {
  clearListeningCacheKeys,
  clearReadingCacheKeys,
  clearSpeakingCacheKeys,
  clearWritingCacheKeys,
} from './utils/testCache';
import { LegalModal, type SyncStatus } from './components/AccountMenu';
import { Header, MobileBottomNav, type AppView, type ColorSchemePref } from './components/Header';
import {
  fetchAuthState,
  isSyncableKey,
  isTimerOnlyKey,
  markSettingsUpdatedNow,
  pullCloudSync,
  pushCloudSync,
  signOutCloud,
  type CloudUser,
} from './utils/cloudSync';
import { HomeView, makeVisitedKey } from './components/HomeView';
import { Mascot } from './components/Mascot';
import { RightToolRail } from './components/RightToolRail';
import type { StudyNote } from './components/NotesView';
import { DEFAULT_DATA_SOURCE_MODE, HAS_LIVE_DATA_BRANCHES } from './config/buildMeta';
import { DEFAULT_PALETTE_ID, type PaletteId } from './config/palettes';
import {
  clearDataCache,
  loadListeningTest,
  loadReadingTest,
  loadSpeakingTest,
  loadWritingTest,
} from './data/contentAdapter';
import { ORIGINAL_FULL_TEST } from './data/originalFullPack';
import { scheduleVocabCard, usePersistentState, type VocabCard } from './hooks/usePersistentState';

// Route-level code splitting so initial Home load over mobile hotspot is ultra-light
const AiExaminerDrawer = lazy(() => import('./components/AiExaminerDrawer').then((m) => ({ default: m.AiExaminerDrawer })));
const BandCalculator = lazy(() => import('./components/BandCalculator').then((m) => ({ default: m.BandCalculator })));
const ListeningPlayer = lazy(() => import('./components/ListeningPlayer').then((m) => ({ default: m.ListeningPlayer })));
const NotesView = lazy(() => import('./components/NotesView').then((m) => ({ default: m.NotesView })));
const ProgressView = lazy(() => import('./components/ProgressView').then((m) => ({ default: m.ProgressView })));
const ReadingPlayer = lazy(() => import('./components/ReadingPlayer').then((m) => ({ default: m.ReadingPlayer })));
const SkillLibraryView = lazy(() => import('./components/SkillLibraryView').then((m) => ({ default: m.SkillLibraryView })));
const SpeakingSimulator = lazy(() => import('./components/SpeakingSimulator').then((m) => ({ default: m.SpeakingSimulator })));
const TypingTestModal = lazy(() => import('./components/TypingTestModal').then((m) => ({ default: m.TypingTestModal })));
const DevLabModal = lazy(() => import('./components/DevLab').then((m) => ({ default: m.DevLabModal })));
const DevBoundsOverlay = lazy(() => import('./components/DevLab').then((m) => ({ default: m.DevBoundsOverlay })));
const DevNetworkDrawer = lazy(() => import('./components/DevLab').then((m) => ({ default: m.DevNetworkDrawer })));
const VocabNotebook = lazy(() => import('./components/VocabNotebook').then((m) => ({ default: m.VocabNotebook })));
const WritingWorkspace = lazy(() => import('./components/WritingWorkspace').then((m) => ({ default: m.WritingWorkspace })));
const TestScoreReportModal = lazy(() => import('./components/TestScoreReportModal').then((m) => ({ default: m.TestScoreReportModal })));
import type {
  ContrastMode,
  DataSourceMode,
  LastSessionRecord,
  NormalizedListeningPart,
  NormalizedReadingPart,
  NormalizedSpeakingPart,
  NormalizedWritingTask,
  PracticeMode,
  SkillId,
} from './types/ielts';
import type { SuggestedVocabItem } from './utils/aiParser';
import { computeTestScoreSummaryMap, type AttemptRecord } from './utils/historyStore';
import { buildCanonicalPath, parseRouteFromLocation, syncDocumentSeo } from './utils/seoRoutes';

const SKILL_VIEWS = new Set<AppView>(['listening', 'reading', 'writing', 'speaking']);

function readInitialRoute() {
  if (typeof window === 'undefined') {
    return { view: 'home' as AppView, skillPageMode: 'library' as const, fromQueryDeepLink: false };
  }
  return parseRouteFromLocation(window.location.pathname, window.location.search);
}

function readDevLabEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  const qp = new URLSearchParams(window.location.search).get('dev');
  if (qp === '1') {
    try {
      window.localStorage.setItem('mc:dev-mode', '1');
    } catch {
      // ignore
    }
    return true;
  }
  if (qp === '0') {
    try {
      window.localStorage.removeItem('mc:dev-mode');
    } catch {
      // ignore
    }
    return false;
  }
  const host = window.location.hostname;
  if (host === 'localhost' || host === '127.0.0.1') return true;
  try {
    return window.localStorage.getItem('mc:dev-mode') === '1';
  } catch {
    return false;
  }
}

export function App() {
  const initialRoute = useMemo(() => readInitialRoute(), []);
  const [activeView, setActiveView] = useState<AppView>(initialRoute.view);
  const [devLabEnabled] = useState<boolean>(readDevLabEnabled);
  const [skillPageMode, setSkillPageMode] = useState<'library' | 'player'>(initialRoute.skillPageMode);
  const [colorScheme, setColorScheme] = usePersistentState<ColorSchemePref>('mockcompass:color-scheme-ui', 'light');
  const [paletteId, setPaletteId] = usePersistentState<PaletteId>('mockcompass:v2:palette', DEFAULT_PALETTE_ID);
  const [contrastMode, setContrastMode] = usePersistentState<ContrastMode>('mockcompass:v2:contrast-mode', 'off');
  const practiceMode: PracticeMode = 'practice';
  const [soundEnabled, setSoundEnabled] = usePersistentState<boolean>('mockcompass:v2:sound-enabled', true);
  const [subtitleWiggleEnabled, setSubtitleWiggleEnabled] = usePersistentState<boolean>('mockcompass:v2:subtitle-wiggle', true);
  const [targetBand, setTargetBand] = usePersistentState<number>('mockcompass:v2:target-band', 7.5);
  const [vocabCards, setVocabCards] = usePersistentState<VocabCard[]>('mockcompass:vocab-cards', []);
  const [notes, setNotes] = usePersistentState<StudyNote[]>('mockcompass:v2:notes', []);
  const [visitedList, setVisitedList] = usePersistentState<string[]>('mockcompass:v2:visited-parts', []);
  const [visitDays, setVisitDays] = usePersistentState<string[]>('mockcompass:v2:visit-days', []);
  const [attempts, setAttempts] = usePersistentState<AttemptRecord[]>('mockcompass:v2:attempts', []);

  // Automatically record today's local visit date (powers the Home monthly fire calendar)
  useEffect(() => {
    const now = new Date();
    const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    setVisitDays((prev) => (prev.includes(todayKey) ? prev : [...prev, todayKey].slice(-730)));
  }, [setVisitDays]);
  const [lastSession, setLastSession] = usePersistentState<LastSessionRecord | null>('mockcompass:v2:last-session', null);

  // Lazy Series 1–21 live data state (persisted in localStorage v2)
  const [sourceMode, setSourceMode] = usePersistentState<DataSourceMode>('mockcompass:v2:source-mode', DEFAULT_DATA_SOURCE_MODE);
  const [selectedSeries, setSelectedSeries] = usePersistentState<number>('mockcompass:v2:series', initialRoute.series ?? 1);
  const [selectedTest, setSelectedTest] = usePersistentState<number>('mockcompass:v2:test', initialRoute.test ?? 1);
  const [launchPart, setLaunchPart] = useState<number>(initialRoute.part ?? 1);
  const [activePlayerPart, setActivePlayerPart] = useState<number>(initialRoute.part ?? 1);
  const [reloadTick, setReloadTick] = useState(0);

  // Sync deep-linked series/test/part from URL on initial mount & clean query-param URLs into canonical paths
  useEffect(() => {
    if (initialRoute.series !== undefined) setSelectedSeries(initialRoute.series);
    if (initialRoute.test !== undefined) setSelectedTest(initialRoute.test);
    if (initialRoute.part !== undefined) {
      setLaunchPart(initialRoute.part);
      setActivePlayerPart(initialRoute.part);
    }
    if (initialRoute.fromQueryDeepLink && typeof window !== 'undefined') {
      const targetPath = buildCanonicalPath({
        view: initialRoute.view,
        skillPageMode: initialRoute.skillPageMode,
        useLiveGithub: HAS_LIVE_DATA_BRANCHES,
        series: initialRoute.series ?? selectedSeries,
        test: initialRoute.test ?? selectedTest,
        part: initialRoute.part,
      });
      if (`${window.location.pathname}${window.location.search}` !== targetPath) {
        window.history.replaceState({ mcView: initialRoute.view }, '', targetPath);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [liveListening, setLiveListening] = useState<NormalizedListeningPart[] | null>(null);
  const [liveReading, setLiveReading] = useState<NormalizedReadingPart[] | null>(null);
  const [liveWriting, setLiveWriting] = useState<NormalizedWritingTask[] | null>(null);
  const [liveSpeaking, setLiveSpeaking] = useState<NormalizedSpeakingPart[] | null>(null);
  const [skillLoading, setSkillLoading] = useState(false);
  const [skillError, setSkillError] = useState<string | null>(null);

  const [typingTestOpen, setTypingTestOpen] = useState(false);
  const [devLabOpen, setDevLabOpen] = useState(false);
  const [devBoundsOn, setDevBoundsOn] = useState(false);
  const [devInspectorOn, setDevInspectorOn] = useState(false);
  const [cheatToast, setCheatToast] = useState<string | null>(null);
  const cheatTimerRef = useRef<number | null>(null);
  const [historyDrawerAttempt, setHistoryDrawerAttempt] = useState<AttemptRecord | null>(null);
  const [reportTestId, setReportTestId] = useState<string | null>(null);
  const testScoreMap = useMemo(() => computeTestScoreSummaryMap(attempts), [attempts]);

  // Cloud auth + debounced D1 sync state (guest-first; safe no-op off mockcompass.app)
  const [authUser, setAuthUser] = useState<CloudUser | null>(null);
  const [authConfigured, setAuthConfigured] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [legalOpen, setLegalOpen] = useState(
    () => typeof window !== 'undefined' && /^\/privacy\/?$/i.test(window.location.pathname)
  );
  const syncTimerRef = useRef<number | null>(null);
  const dirtySyncRef = useRef(false);
  const authUserRef = useRef<CloudUser | null>(null);

  useEffect(() => {
    authUserRef.current = authUser;
  }, [authUser]);

  const triggerCheatToast = useCallback((msg: string) => {
    setCheatToast(msg);
    if (cheatTimerRef.current) window.clearTimeout(cheatTimerRef.current);
    cheatTimerRef.current = window.setTimeout(() => setCheatToast(null), 2800);
  }, []);

  const runSyncCycle = useCallback(async (fullPull = false, showToast = false) => {
    if (!authUserRef.current) return;
    setSyncStatus('syncing');
    dirtySyncRef.current = false;
    // PULL FIRST so a fresh laptop never overwrites newer phone settings/progress!
    if (fullPull) {
      const pulledFirst = await pullCloudSync(true);
      if (!pulledFirst.ok) {
        setSyncStatus('error');
        if (showToast) triggerCheatToast('Offline — saved locally for now');
        return;
      }
      const pushed = await pushCloudSync();
      if (!pushed.ok) {
        setSyncStatus('error');
        if (showToast) triggerCheatToast('Pulled cloud data — could not push local edits');
        return;
      }
    } else {
      const pushed = await pushCloudSync();
      if (!pushed.ok) {
        setSyncStatus('error');
        if (showToast) triggerCheatToast('Offline — saved locally for now');
        return;
      }
      const pulled = await pullCloudSync(false);
      if (!pulled.ok) {
        setSyncStatus('error');
        if (showToast) triggerCheatToast('Push saved — could not pull updates');
        return;
      }
    }
    setLastSyncedAt(Date.now());
    setSyncStatus('synced');
    if (showToast) triggerCheatToast('Cloud sync complete!');
  }, [triggerCheatToast]);

  // Check session cookie on load & handle ?signedIn=1 / ?authError=... cleanly
  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams(window.location.search);
    const justSignedIn = params.get('signedIn') === '1';
    const authErr = params.get('authError');
    if (justSignedIn || authErr) {
      params.delete('signedIn');
      params.delete('authError');
      const nextSearch = params.toString();
      window.history.replaceState({}, '', `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`);
      if (authErr === 'not_configured') {
        triggerCheatToast('Google Sign-In setup is pending — continuing locally');
      } else if (authErr === 'cancelled') {
        triggerCheatToast('Sign-in cancelled — your local data is safe');
      } else if (authErr) {
        triggerCheatToast('Sign-in could not complete — please try again');
      }
    }

    fetchAuthState().then((st) => {
      if (cancelled) return;
      setAuthConfigured(st.configured);
      setAuthUser(st.user);
      authUserRef.current = st.user;
      if (st.user) {
        if (justSignedIn) {
          triggerCheatToast(`Signed in as ${st.user.name || st.user.email} — syncing progress…`);
        }
        // Full idempotent merge on sign-in or initial load: push local guest data -> pull cloud delta!
        void runSyncCycle(true, justSignedIn);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [runSyncCycle, triggerCheatToast]);

  // Debounced background sync (10s after last edit) + immediate flush when hiding tab
  useEffect(() => {
    if (!authUser) return;
    const onLocalPersist = (e: Event) => {
      const key = (e as CustomEvent<{ key?: string }>).detail?.key ?? '';
      if (!key || !isSyncableKey(key)) return;
      if (key.startsWith('mockcompass:') && key !== 'mockcompass:v2:attempts' && key !== 'mockcompass:vocab-cards' && key !== 'mockcompass:v2:notes') {
        markSettingsUpdatedNow();
      }
      dirtySyncRef.current = true;
      if (isTimerOnlyKey(key)) {
        // Timer ticks fire every second; never reset a pending fast sync or hammer pull/push every 10s
        if (!syncTimerRef.current) {
          syncTimerRef.current = window.setTimeout(() => {
            syncTimerRef.current = null;
            if (dirtySyncRef.current && authUserRef.current) {
              void runSyncCycle(false, false);
            }
          }, 30_000);
        }
        return;
      }
      const isUrgentSave =
        /:(?:w-results|s-results|s-full-result|w1-submitted|w2-submitted|l-submitted|r-submitted)$/.test(key) ||
        key === 'mockcompass:v2:attempts';
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = window.setTimeout(() => {
        syncTimerRef.current = null;
        if (dirtySyncRef.current && authUserRef.current) {
          void runSyncCycle(false, false);
        }
      }, isUrgentSave ? 2_500 : 10_000);
    };
    const onHide = () => {
      if (document.visibilityState === 'hidden' && dirtySyncRef.current && authUserRef.current) {
        if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
        void pushCloudSync();
      }
    };
    window.addEventListener('mc:local-persist', onLocalPersist);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.removeEventListener('mc:local-persist', onLocalPersist);
      document.removeEventListener('visibilitychange', onHide);
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    };
  }, [authUser, runSyncCycle]);

  const handleSignOut = useCallback(async () => {
    if (dirtySyncRef.current && authUserRef.current) {
      await pushCloudSync();
    }
    await signOutCloud();
    setAuthUser(null);
    authUserRef.current = null;
    setSyncStatus('idle');
    triggerCheatToast('Signed out — local browser copy kept safe');
  }, [triggerCheatToast]);

  const lastSyncedLabel = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : null;

  // Global copy guard across ALL readable text on the site:
  // 1st attempt is blocked ("Can't copy content"); 2nd+ attempt IS ALLOWED with a study-only warning.
  const copyAttemptCountRef = useRef(0);
  const copyToastTimerRef = useRef<number | null>(null);
  const [globalCopyNotice, setGlobalCopyNotice] = useState<{ kind: 'block' | 'warn'; text: string } | null>(null);

  useEffect(() => {
    const onGlobalCopy = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target instanceof HTMLInputElement ||
          target instanceof HTMLTextAreaElement ||
          target.isContentEditable)
      ) {
        return; // Allow editing/copying inside user's own typed drafts & notes
      }
      copyAttemptCountRef.current += 1;
      const attempt = copyAttemptCountRef.current;
      if (copyToastTimerRef.current) window.clearTimeout(copyToastTimerRef.current);

      if (attempt === 1) {
        e.preventDefault();
        setGlobalCopyNotice({ kind: 'block', text: "Can't copy content" });
        copyToastTimerRef.current = window.setTimeout(() => setGlobalCopyNotice(null), 2600);
      } else {
        // 2nd+ attempt: allow copying with a clear study-only warning
        setGlobalCopyNotice({
          kind: 'warn',
          text: 'Warning: Copy allowed for study notes only — do not paste prompts or samples into AI tools to write answers.',
        });
        copyToastTimerRef.current = window.setTimeout(() => setGlobalCopyNotice(null), 4500);
      }
    };
    document.addEventListener('copy', onGlobalCopy);
    return () => {
      document.removeEventListener('copy', onGlobalCopy);
      if (copyToastTimerRef.current) window.clearTimeout(copyToastTimerRef.current);
    };
  }, []);

  const useLiveGithub = sourceMode === 'github' && HAS_LIVE_DATA_BRANCHES;
  const activeTestId = useLiveGithub ? `ac-s${selectedSeries}-t${selectedTest}` : ORIGINAL_FULL_TEST.id;
  const activeTestLabel = useLiveGithub ? `IELTS BOOK ${selectedSeries} Test ${selectedTest}` : 'Demo Pack';

  // Fetch ONLY the single active skill's JSON when viewing the actual player in Live GitHub mode
  useEffect(() => {
    if (!useLiveGithub || !SKILL_VIEWS.has(activeView) || skillPageMode !== 'player') {
      setSkillError(null);
      setSkillLoading(false);
      return;
    }

    const controller = new AbortController();
    let cancelled = false;
    setSkillLoading(true);
    setSkillError(null);

    const run = async () => {
      try {
        if (activeView === 'listening') {
          setLiveListening(null);
          const data = await loadListeningTest(selectedSeries, selectedTest, controller.signal);
          if (!cancelled) setLiveListening(data);
        } else if (activeView === 'reading') {
          setLiveReading(null);
          const data = await loadReadingTest(selectedSeries, selectedTest, controller.signal);
          if (!cancelled) setLiveReading(data);
        } else if (activeView === 'writing') {
          setLiveWriting(null);
          const data = await loadWritingTest(selectedSeries, selectedTest, controller.signal);
          if (!cancelled) setLiveWriting(data);
        } else if (activeView === 'speaking') {
          setLiveSpeaking(null);
          const data = await loadSpeakingTest(selectedSeries, selectedTest, controller.signal);
          if (!cancelled) setLiveSpeaking(data);
        }
      } catch (err) {
        if (!cancelled && !(err instanceof Error && err.name === 'AbortError')) {
          setSkillError(err instanceof Error ? err.message : 'Failed to load test data.');
        }
      } finally {
        if (!cancelled) setSkillLoading(false);
      }
    };

    run();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [activeView, skillPageMode, useLiveGithub, selectedSeries, selectedTest, reloadTick]);

  // Instant, zero-stall view navigation with clean per-page / per-test browser URLs.
  // Clicking any skill pill/card opens that skill's dedicated Academic Series Library by default.
  const navigate = useCallback(
    (
      view: AppView,
      nextSkillMode: 'library' | 'player' = 'library',
      target?: { series?: number; test?: number; part?: number }
    ) => {
      if (SKILL_VIEWS.has(view)) {
        setSkillPageMode(nextSkillMode);
      }
      setActiveView(view);
      if (typeof window !== 'undefined') {
        const nextPath = buildCanonicalPath({
          view,
          skillPageMode: SKILL_VIEWS.has(view) ? nextSkillMode : 'library',
          useLiveGithub: sourceMode === 'github' && HAS_LIVE_DATA_BRANCHES,
          series: target?.series ?? selectedSeries,
          test: target?.test ?? selectedTest,
          part: target?.part,
        });
        if (`${window.location.pathname}${window.location.search}` !== nextPath) {
          window.history.pushState({ mcView: view, skillPageMode: nextSkillMode }, '', nextPath);
        }
      }
      window.scrollTo({ top: 0 });
    },
    [sourceMode, selectedSeries, selectedTest]
  );

  // Restore exact view, series, test, and part when user presses browser Back/Forward
  useEffect(() => {
    const onPopState = () => {
      const parsed = parseRouteFromLocation(window.location.pathname, window.location.search);
      setActiveView(parsed.view);
      setSkillPageMode(parsed.skillPageMode);
      if (parsed.series !== undefined) setSelectedSeries(parsed.series);
      if (parsed.test !== undefined) setSelectedTest(parsed.test);
      if (parsed.part !== undefined) {
        setLaunchPart(parsed.part);
        setActivePlayerPart(parsed.part);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [setSelectedSeries, setSelectedTest]);

  // Keep <title>, <meta description>, and <link rel="canonical"> accurate on every SPA view/test
  useEffect(() => {
    syncDocumentSeo({
      view: activeView,
      skillPageMode,
      useLiveGithub: sourceMode === 'github' && HAS_LIVE_DATA_BRANCHES,
      series: selectedSeries,
      test: selectedTest,
    });
  }, [activeView, skillPageMode, sourceMode, selectedSeries, selectedTest]);

  // Sync <meta name="color-scheme">
  useEffect(() => {
    const meta = document.querySelector('meta[name="color-scheme"]');
    const content = colorScheme === 'system' ? 'light dark' : colorScheme;
    if (meta) meta.setAttribute('content', content);
    try {
      window.localStorage.setItem('mockcompass:color-scheme', colorScheme);
    } catch {
      // Ignore
    }
  }, [colorScheme]);

  // Sync active color palette token hook (`data-palette`)
  useEffect(() => {
    document.documentElement.dataset.palette = paletteId;
  }, [paletteId]);

  // Sync CD-IELTS high-contrast accessibility modes
  useEffect(() => {
    if (contrastMode === 'off') {
      delete document.documentElement.dataset.contrast;
      try {
        window.localStorage.removeItem('mockcompass:high-contrast');
      } catch {
        // Ignore
      }
    } else {
      document.documentElement.dataset.contrast = contrastMode;
      try {
        window.localStorage.setItem('mockcompass:high-contrast', contrastMode);
      } catch {
        // Ignore
      }
    }
  }, [contrastMode]);

  const starredWords = useMemo(() => new Set(vocabCards.map((c) => c.word.toLowerCase())), [vocabCards]);
  const visitedPartsSet = useMemo(() => new Set(visitedList), [visitedList]);

  const markPartVisited = useCallback(
    (series: number, test: number, skill: SkillId, part: number) => {
      const k = makeVisitedKey(series, test, skill, part);
      setVisitedList((prev) => (prev.includes(k) ? prev : [...prev, k]));
    },
    [setVisitedList]
  );

  const handleRecordAttempt = useCallback(
    (attempt: AttemptRecord) => {
      const enriched: AttemptRecord = {
        ...attempt,
        testId: attempt.testId ?? activeTestId,
      };
      setAttempts((prev) => [enriched, ...prev].slice(0, 100));
    },
    [setAttempts, activeTestId]
  );

  const handleClearTestAttempts = useCallback(
    (skill: SkillId) => {
      setAttempts((prev) =>
        prev.filter((a) => !(a.skill === skill && (a.testId ?? '') === activeTestId))
      );
    },
    [setAttempts, activeTestId]
  );

  const handleLaunchSeriesPart = useCallback(
    (series: number, test: number, skill: SkillId, part: number) => {
      setSourceMode(HAS_LIVE_DATA_BRANCHES ? 'github' : 'demo');
      setSelectedSeries(series);
      setSelectedTest(test);
      setLaunchPart(part);
      setActivePlayerPart(part);
      markPartVisited(series, test, skill, part);
      navigate(skill, 'player', { series, test, part });
    },
    [navigate, setSelectedSeries, setSelectedTest, setSourceMode, markPartVisited]
  );

  const handleResumeSession = useCallback(() => {
    if (!lastSession) return;
    const match = /^ac-s(\d+)-t(\d+)$/.exec(lastSession.testId ?? '');
    let s = selectedSeries;
    let t = selectedTest;
    if (match && HAS_LIVE_DATA_BRANCHES) {
      s = Number(match[1]);
      t = Number(match[2]);
      setSourceMode('github');
      setSelectedSeries(s);
      setSelectedTest(t);
    }
    const p = lastSession.part || 1;
    setLaunchPart(p);
    setActivePlayerPart(p);
    navigate(lastSession.skill, 'player', { series: s, test: t, part: p });
  }, [lastSession, navigate, selectedSeries, selectedTest, setSelectedSeries, setSelectedTest, setSourceMode]);

  const handleListeningVisit = useCallback(
    (p: number) => { if (useLiveGithub) markPartVisited(selectedSeries, selectedTest, 'listening', p); },
    [useLiveGithub, markPartVisited, selectedSeries, selectedTest]
  );
  const handleReadingVisit = useCallback(
    (p: number) => { if (useLiveGithub) markPartVisited(selectedSeries, selectedTest, 'reading', p); },
    [useLiveGithub, markPartVisited, selectedSeries, selectedTest]
  );
  const handleWritingVisit = useCallback(
    (p: number) => { if (useLiveGithub) markPartVisited(selectedSeries, selectedTest, 'writing', p); },
    [useLiveGithub, markPartVisited, selectedSeries, selectedTest]
  );
  const handleSpeakingVisit = useCallback(
    (p: number) => { if (useLiveGithub) markPartVisited(selectedSeries, selectedTest, 'speaking', p); },
    [useLiveGithub, markPartVisited, selectedSeries, selectedTest]
  );

  const updateSession = useCallback(
    (skill: SkillId, label: string, part: number, answeredCount: number, totalCount: number) => {
      setLastSession({
        version: 2,
        skill,
        testId: activeTestId,
        part,
        mode: practiceMode,
        answeredCount,
        totalCount,
        updatedAt: Date.now(),
        label,
      });
    },
    [practiceMode, setLastSession, activeTestId]
  );

  const handleAddVocab = useCallback(
    (incoming: Omit<VocabCard, 'intervalDays' | 'ease' | 'reps' | 'dueAt'>) => {
      setVocabCards((prev) => {
        if (prev.some((c) => c.word.toLowerCase() === incoming.word.toLowerCase())) {
          return prev;
        }
        return [
          { ...incoming, intervalDays: 0, ease: 2.5, reps: 0, dueAt: Date.now() },
          ...prev,
        ];
      });
    },
    [setVocabCards]
  );

  const handleStarAiVocab = useCallback(
    (item: SuggestedVocabItem, sourceLabel: string) => {
      handleAddVocab({
        id: `ai-vocab-${item.word.toLowerCase().replace(/\s+/g, '-')}`,
        word: item.word,
        contextSentence: item.example || `Suggested during ${sourceLabel} AI feedback.`,
        sourceLabel: `${sourceLabel} · AI`,
        definition: item.meaning,
      });
    },
    [handleAddVocab]
  );

  const handleRateCard = useCallback(
    (id: string, rating: 1 | 2 | 3 | 4) => {
      setVocabCards((prev) => prev.map((c) => (c.id === id ? scheduleVocabCard(c, rating) : c)));
    },
    [setVocabCards]
  );

  const handleDeleteCard = useCallback(
    (id: string) => {
      setVocabCards((prev) => prev.filter((c) => c.id !== id));
    },
    [setVocabCards]
  );

  const handleRemoveVocabByWord = useCallback(
    (word: string) => {
      const target = word.toLowerCase();
      setVocabCards((prev) => prev.filter((c) => c.word.toLowerCase() !== target));
    },
    [setVocabCards]
  );

  const handleListeningUpdate = useCallback(
    (p: number, a: number, t: number) => {
      setActivePlayerPart(p);
      updateSession('listening', `Listening · ${activeTestLabel}`, p, a, t);
    },
    [updateSession, activeTestLabel]
  );
  const handleReadingUpdate = useCallback(
    (p: number, a: number, t: number) => {
      setActivePlayerPart(p);
      updateSession('reading', `Reading · ${activeTestLabel}`, p, a, t);
    },
    [updateSession, activeTestLabel]
  );
  const handleWritingUpdate = useCallback(
    (p: number, a: number, t: number) => {
      setActivePlayerPart(p);
      updateSession('writing', `Writing · ${activeTestLabel}`, p, a, t);
    },
    [updateSession, activeTestLabel]
  );
  const handleSpeakingUpdate = useCallback(
    (p: number, a: number, t: number) => {
      setActivePlayerPart(p);
      updateSession('speaking', `Speaking · ${activeTestLabel}`, p, a, t);
    },
    [updateSession, activeTestLabel]
  );

  const handleOpenTypingTest = useCallback(() => {
    import('./utils/soundCue').then((m) => m.warmupAudio(soundEnabled)).catch(() => {});
    setTypingTestOpen(true);
  }, [soundEnabled]);

  const handleRefreshActive = useCallback(() => {
    clearDataCache();
    setReloadTick((n) => n + 1);
  }, []);

  const handleClearTestAllSkills = useCallback(
    (series: number, test: number) => {
      const targetTestId = `ac-s${series}-t${test}`;
      clearListeningCacheKeys(targetTestId);
      clearReadingCacheKeys(targetTestId);
      clearWritingCacheKeys(targetTestId);
      clearSpeakingCacheKeys(targetTestId);
      setVisitedList((prev) => prev.filter((k) => !k.startsWith(`${targetTestId}-`)));
      setAttempts((prev) => prev.filter((a) => (a.testId ?? '') !== targetTestId));
      setLastSession((prev) => (prev?.testId === targetTestId ? null : prev));
    },
    [setVisitedList, setAttempts, setLastSession]
  );

  const loadingSkeleton = (
    <div className="mx-auto max-w-6xl space-y-4 px-4 py-8 sm:px-6" aria-live="polite" aria-busy="true">
      <div className="mc-skeleton h-12 rounded-2xl" />
      <div className="grid gap-4 md:grid-cols-2">
        <div className="mc-skeleton h-64 rounded-2xl" />
        <div className="mc-skeleton h-64 rounded-2xl" />
      </div>
      <p className="text-center font-mono-num text-xs" style={{ color: 'var(--mc-muted)' }}>
        Loading {activeTestLabel} ({activeView})…
      </p>
    </div>
  );

  const errorCard = skillError ? (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <div className="rounded-2xl border p-6" style={{ borderColor: '#dc2626', backgroundColor: 'rgba(220,38,38,0.06)' }}>
        <div className="flex flex-wrap items-start gap-4">
          <Mascot pose="offline_retry" size={96} motion="hover" />
          <div className="min-w-[200px] flex-1">
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-rose-700 dark:text-rose-400">
              <AlertTriangle className="h-4.5 w-4.5 shrink-0" />
              <span>Could not load {activeTestLabel} ({activeView})</span>
            </h2>
            <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--mc-text)' }}>
              {skillError}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleRefreshActive}
                className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold"
                style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface)' }}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry
              </button>
              <button
                type="button"
                onClick={() => setSourceMode('demo')}
                className="rounded-lg px-3 py-1.5 text-xs font-bold text-white"
                style={{ backgroundColor: 'var(--mc-brass)' }}
              >
                Switch to Demo Pack
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  ) : null;

  const isInActiveTest = SKILL_VIEWS.has(activeView) && skillPageMode === 'player';

  const headerTestContext = useMemo<{ label: string; shortLabel: string; accent: string; soft: string } | null>(() => {
    if (!isInActiveTest) return null;
    if (activeView === 'listening') {
      const list = useLiveGithub ? (liveListening ?? []) : ORIGINAL_FULL_TEST.listening;
      const partObj = list.find((p) => p.partNumber === activePlayerPart);
      const qNums = partObj?.questions.map((q) => q.number) ?? [];
      const range =
        qNums.length > 0 ? ` · Q${Math.min(...qNums)}–${Math.max(...qNums)}` : '';
      return {
        label: `Part ${activePlayerPart}${range}`,
        shortLabel: `Pt ${activePlayerPart}${range}`,
        accent: 'var(--mc-listening)',
        soft: 'var(--mc-listening-soft)',
      };
    }
    if (activeView === 'reading') {
      const list = useLiveGithub ? (liveReading ?? []) : ORIGINAL_FULL_TEST.reading;
      const partObj = list.find((p) => p.partNumber === activePlayerPart);
      const rawRange = partObj?.rangeLabel?.trim() ?? '';
      const range = rawRange
        ? ` · ${rawRange.startsWith('Q') ? rawRange : `Q${rawRange}`}`
        : '';
      return {
        label: `Passage ${activePlayerPart}${range}`,
        shortLabel: `P${activePlayerPart}${range}`,
        accent: 'var(--mc-reading)',
        soft: 'var(--mc-reading-soft)',
      };
    }
    if (activeView === 'writing') {
      const taskNum = activePlayerPart === 2 ? 2 : 1;
      return {
        label: `Task ${taskNum}`,
        shortLabel: `T${taskNum}`,
        accent: 'var(--mc-writing)',
        soft: 'var(--mc-writing-soft)',
      };
    }
    const speakPart = activePlayerPart === 2 || activePlayerPart === 3 ? activePlayerPart : 1;
    return {
      label: `Part ${speakPart}`,
      shortLabel: `Pt ${speakPart}`,
      accent: 'var(--mc-speaking)',
      soft: 'var(--mc-speaking-soft)',
    };
  }, [isInActiveTest, activeView, activePlayerPart, useLiveGithub, liveListening, liveReading]);

  return (
    <div className="min-h-dvh pb-[calc(4.25rem+env(safe-area-inset-bottom,0px))] md:pb-0">
      <Header
        activeView={activeView}
        onNavigate={navigate}
        colorScheme={colorScheme}
        onChangeColorScheme={setColorScheme}
        paletteId={paletteId}
        onChangePalette={setPaletteId}
        contrastMode={contrastMode}
        onChangeContrastMode={setContrastMode}
        soundEnabled={soundEnabled}
        onToggleSound={() => setSoundEnabled((s) => !s)}
        subtitleWiggleEnabled={subtitleWiggleEnabled}
        onToggleSubtitleWiggle={() => setSubtitleWiggleEnabled((v) => !v)}
        onOpenTypingTest={handleOpenTypingTest}
        onOpenDevLab={devLabEnabled ? () => setDevLabOpen(true) : undefined}
        devActive={devBoundsOn || devInspectorOn}
        isInTest={isInActiveTest}
        testContextLabel={headerTestContext?.label}
        testContextShortLabel={headerTestContext?.shortLabel}
        testContextAccent={headerTestContext?.accent}
        testContextSoft={headerTestContext?.soft}
        authUser={authUser}
        authConfigured={authConfigured}
        syncStatus={syncStatus}
        lastSyncedLabel={lastSyncedLabel}
        onSyncNow={() => void runSyncCycle(true, true)}
        onSignOut={() => void handleSignOut()}
        onOpenLegal={() => setLegalOpen(true)}
      />

      <RightToolRail
        activeView={activeView}
        onNavigate={navigate}
        onOpenTypingTest={handleOpenTypingTest}
        notesCount={notes.length}
        vocabCount={vocabCards.length}
      />

      <main>
        <Suspense fallback={loadingSkeleton}>
        {activeView === 'home' && (
          <HomeView
            onNavigate={navigate}
            onResumeSession={handleResumeSession}
            lastSession={lastSession}
            attempts={attempts}
            targetBand={targetBand}
            onChangeTargetBand={setTargetBand}
            selectedSeries={selectedSeries}
            selectedTest={selectedTest}
            visitedParts={visitedPartsSet}
            visitDays={visitDays}
            onLaunchSeriesPart={handleLaunchSeriesPart}
            onClearTestData={handleClearTestAllSkills}
            onOpenTestReport={(id) => setReportTestId(id)}
          />
        )}

        {SKILL_VIEWS.has(activeView) && skillPageMode === 'library' && (
          <SkillLibraryView
            skill={activeView as SkillId}
            selectedSeries={selectedSeries}
            selectedTest={selectedTest}
            visitedParts={visitedPartsSet}
            attempts={attempts}
            onBackHome={() => navigate('home')}
            onLaunchPart={handleLaunchSeriesPart}
            onOpenTestReport={(id) => setReportTestId(id)}
          />
        )}

        {activeView === 'listening' &&
          skillPageMode === 'player' &&
          (useLiveGithub
            ? skillLoading || (!liveListening && !skillError)
              ? loadingSkeleton
              : errorCard ?? (
                  <ListeningPlayer
                    key={activeTestId}
                    parts={liveListening ?? []}
                    testId={activeTestId}
                    initialPart={launchPart}
                    mode={practiceMode}
                    soundEnabled={soundEnabled}
                    subtitleWiggleEnabled={subtitleWiggleEnabled}
                    onRecordAttempt={handleRecordAttempt}
                    onClearHistory={() => handleClearTestAttempts('listening')}
                    onSessionUpdate={handleListeningUpdate}
                    onPartVisit={handleListeningVisit}
                    onGoToReading={() => handleLaunchSeriesPart(selectedSeries, selectedTest, 'reading', 1)}
                  />
                )
            : (
                <ListeningPlayer
                  key={activeTestId}
                  parts={ORIGINAL_FULL_TEST.listening}
                  testId={activeTestId}
                  mode={practiceMode}
                  soundEnabled={soundEnabled}
                  subtitleWiggleEnabled={subtitleWiggleEnabled}
                  onRecordAttempt={handleRecordAttempt}
                  onClearHistory={() => handleClearTestAttempts('listening')}
                  onSessionUpdate={handleListeningUpdate}
                  onGoToReading={() => {
                    setLaunchPart(1);
                    navigate('reading', 'player');
                  }}
                />
              ))}

        {activeView === 'reading' &&
          skillPageMode === 'player' &&
          (useLiveGithub
            ? skillLoading || (!liveReading && !skillError)
              ? loadingSkeleton
              : errorCard ?? (
                  <ReadingPlayer
                    key={activeTestId}
                    parts={liveReading ?? []}
                    testId={activeTestId}
                    initialPart={launchPart}
                    mode={practiceMode}
                    soundEnabled={soundEnabled}
                    onAddVocab={handleAddVocab}
                    onRemoveVocab={handleRemoveVocabByWord}
                    starredWords={starredWords}
                    onRecordAttempt={handleRecordAttempt}
                    onClearHistory={() => handleClearTestAttempts('reading')}
                    onSessionUpdate={handleReadingUpdate}
                    onPartVisit={handleReadingVisit}
                    onGoToWriting={() => handleLaunchSeriesPart(selectedSeries, selectedTest, 'writing', 1)}
                  />
                )
            : (
                <ReadingPlayer
                  key={activeTestId}
                  parts={ORIGINAL_FULL_TEST.reading}
                  testId={activeTestId}
                  mode={practiceMode}
                  soundEnabled={soundEnabled}
                  onAddVocab={handleAddVocab}
                  onRemoveVocab={handleRemoveVocabByWord}
                  starredWords={starredWords}
                  onRecordAttempt={handleRecordAttempt}
                  onClearHistory={() => handleClearTestAttempts('reading')}
                  onSessionUpdate={handleReadingUpdate}
                  onGoToWriting={() => {
                    setLaunchPart(1);
                    navigate('writing', 'player');
                  }}
                />
              ))}

        {activeView === 'writing' &&
          skillPageMode === 'player' &&
          (useLiveGithub
            ? skillLoading || (!liveWriting && !skillError)
              ? loadingSkeleton
              : errorCard ?? (
                  <WritingWorkspace
                    key={activeTestId}
                    tasks={liveWriting ?? []}
                    testId={activeTestId}
                    initialTask={launchPart === 2 ? 2 : 1}
                    mode={practiceMode}
                    soundEnabled={soundEnabled}
                    starredWords={starredWords}
                    onStarVocab={handleStarAiVocab}
                    onRecordAttempt={handleRecordAttempt}
                    onClearHistory={() => handleClearTestAttempts('writing')}
                    onSessionUpdate={handleWritingUpdate}
                    onPartVisit={handleWritingVisit}
                    onGoToSpeaking={() => {
                      setLaunchPart(1);
                      navigate('speaking', 'player');
                    }}
                    onGoHome={() => navigate('home')}
                  />
                )
            : (
                <WritingWorkspace
                  key={activeTestId}
                  tasks={ORIGINAL_FULL_TEST.writing}
                  testId={activeTestId}
                  mode={practiceMode}
                  soundEnabled={soundEnabled}
                  starredWords={starredWords}
                  onStarVocab={handleStarAiVocab}
                  onRecordAttempt={handleRecordAttempt}
                  onClearHistory={() => handleClearTestAttempts('writing')}
                  onSessionUpdate={handleWritingUpdate}
                  onGoToSpeaking={() => {
                    setLaunchPart(1);
                    navigate('speaking', 'player');
                  }}
                  onGoHome={() => navigate('home')}
                />
              ))}

        {activeView === 'speaking' &&
          skillPageMode === 'player' &&
          (useLiveGithub
            ? skillLoading || (!liveSpeaking && !skillError)
              ? loadingSkeleton
              : errorCard ?? (
                  <SpeakingSimulator
                    key={activeTestId}
                    parts={liveSpeaking ?? []}
                    testId={activeTestId}
                    initialPart={launchPart === 2 || launchPart === 3 ? launchPart : 1}
                    mode={practiceMode}
                    soundEnabled={soundEnabled}
                    starredWords={starredWords}
                    onStarVocab={handleStarAiVocab}
                    onRecordAttempt={handleRecordAttempt}
                    onClearHistory={() => handleClearTestAttempts('speaking')}
                    onSessionUpdate={handleSpeakingUpdate}
                    onPartVisit={handleSpeakingVisit}
                    onOpenFullReport={() => setReportTestId(activeTestId)}
                  />
                )
            : (
                <SpeakingSimulator
                  key={activeTestId}
                  parts={ORIGINAL_FULL_TEST.speaking}
                  testId={activeTestId}
                  mode={practiceMode}
                  soundEnabled={soundEnabled}
                  starredWords={starredWords}
                  onStarVocab={handleStarAiVocab}
                  onRecordAttempt={handleRecordAttempt}
                  onClearHistory={() => handleClearTestAttempts('speaking')}
                  onSessionUpdate={handleSpeakingUpdate}
                  onOpenFullReport={() => setReportTestId(activeTestId)}
                />
              ))}

        {activeView === 'progress' && (
          <ProgressView
            attempts={attempts}
            targetBand={targetBand}
            onNavigate={navigate}
            onClearHistory={() => setAttempts([])}
            onViewAiReport={(att) => setHistoryDrawerAttempt(att)}
            onOpenTestReport={(id) => setReportTestId(id)}
          />
        )}
        {activeView === 'notes' && <NotesView notes={notes} onChangeNotes={setNotes} />}
        {activeView === 'vocab' && (
          <VocabNotebook cards={vocabCards} onRate={handleRateCard} onDelete={handleDeleteCard} />
        )}
        {activeView === 'calculator' && <BandCalculator />}
        </Suspense>
      </main>

      <MobileBottomNav activeView={activeView} onNavigate={navigate} />

      {typingTestOpen && (
        <Suspense fallback={null}>
          <TypingTestModal
            open
            onClose={() => setTypingTestOpen(false)}
            soundEnabled={soundEnabled}
          />
        </Suspense>
      )}

      {devLabOpen && (
        <Suspense fallback={null}>
          <DevLabModal
            open
            onClose={() => setDevLabOpen(false)}
            boundsOn={devBoundsOn}
            onToggleBounds={() => setDevBoundsOn((v) => !v)}
            inspectorOn={devInspectorOn}
            onToggleInspector={() => setDevInspectorOn((v) => !v)}
            onCheatToast={triggerCheatToast}
            cheats={{
              setVisitDays,
              setTargetBand,
              setAttempts,
              clearAttempts: () => setAttempts([]),
              resetVisitDaysToToday: () => {
                const now = new Date();
                const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
                setVisitDays([todayKey]);
              },
              addSampleNotesAndVocab: () => {
                setNotes((prev) => [
                  {
                    id: `dev-note-${Date.now()}`,
                    title: 'Task 1 Overview Tip',
                    body: 'Always summarize main trends, peaks, and ties without listing every single number.',
                    tag: 'writing',
                    updatedAt: Date.now(),
                  },
                  ...prev,
                ]);
                setVocabCards((prev) =>
                  prev.some((c) => c.word.toLowerCase() === 'trajectory')
                    ? prev
                    : [
                        {
                          id: `dev-vocab-${Date.now()}`,
                          word: 'trajectory',
                          definition: 'the path followed by a trend or figure over time',
                          contextSentence: 'Healthcare showed an upward trajectory throughout the period.',
                          sourceLabel: 'Dev Cheat',
                          reps: 0,
                          intervalDays: 0,
                          ease: 2.5,
                          dueAt: Date.now(),
                        },
                        ...prev,
                      ]
                );
              },
              unlockBook21Visited: () => {
                setVisitedList((prev) => {
                  const add = [
                    'ac-s21-t1-listening-p1',
                    'ac-s21-t1-reading-p1',
                    'ac-s21-t1-writing-p1',
                    'ac-s21-t1-speaking-p1',
                  ];
                  return Array.from(new Set([...prev, ...add]));
                });
              },
            }}
          />
        </Suspense>
      )}

      {devBoundsOn && (
        <Suspense fallback={null}>
          <DevBoundsOverlay enabled onDisable={() => setDevBoundsOn(false)} />
        </Suspense>
      )}

      {devInspectorOn && (
        <Suspense fallback={null}>
          <DevNetworkDrawer enabled onClose={() => setDevInspectorOn(false)} />
        </Suspense>
      )}

      {cheatToast && (
        <div
          role="status"
          className="fixed left-1/2 top-16 z-[80] -translate-x-1/2 rounded-xl border border-emerald-500 bg-slate-950/95 px-4 py-2 font-mono text-xs font-extrabold tracking-wider text-emerald-300 shadow-2xl"
        >
          {cheatToast}
        </div>
      )}

      {/* Global Anti-Copy Popup (1st blocked, 2nd+ allowed with warning) */}
      {globalCopyNotice && (
        <div
          role="alert"
          aria-live="assertive"
          className="fixed bottom-16 left-1/2 z-[60] flex max-w-md -translate-x-1/2 items-start gap-2.5 rounded-2xl border px-4 py-3 text-xs font-bold shadow-2xl md:bottom-6"
          style={{
            backgroundColor: globalCopyNotice.kind === 'block' ? '#fef2f2' : 'var(--mc-surface)',
            borderColor: globalCopyNotice.kind === 'block' ? '#dc2626' : 'var(--mc-brand)',
            color: globalCopyNotice.kind === 'block' ? '#991b1b' : 'var(--mc-text)',
          }}
        >
          <Mascot pose="copy_guard" size={44} motion="hover" />
          <ShieldAlert
            className="mt-0.5 h-4 w-4 shrink-0"
            style={{ color: globalCopyNotice.kind === 'block' ? '#dc2626' : 'var(--mc-brand)' }}
          />
          <span>{globalCopyNotice.text}</span>
        </div>
      )}

      <LegalModal open={legalOpen} onClose={() => setLegalOpen(false)} />

      {/* Re-open saved AI Examiner reports directly from Progress History */}
      {Boolean(historyDrawerAttempt?.aiSummary) && (
        <Suspense fallback={null}>
          <AiExaminerDrawer
            open
            loading={false}
            error={null}
            result={historyDrawerAttempt?.aiSummary ?? null}
            sourceLabel={historyDrawerAttempt?.title ?? 'Saved Report'}
            starredWords={starredWords}
            onClose={() => setHistoryDrawerAttempt(null)}
            onRetry={() => setHistoryDrawerAttempt(null)}
            onStarVocab={handleStarAiVocab}
          />
        </Suspense>
      )}

      {/* Jumpinto-style Full 4-Skill Test Score Report (40-Q L/R strips + W/S combined bands) */}
      {reportTestId && (
        <Suspense fallback={null}>
          <TestScoreReportModal
            open
            summary={testScoreMap.get(reportTestId) ?? null}
            onClose={() => setReportTestId(null)}
            onOpenSkill={(s, t, skill, part) => {
              setReportTestId(null);
              handleLaunchSeriesPart(s, t, skill, part);
            }}
            onViewAiReport={(att) => {
              setReportTestId(null);
              setHistoryDrawerAttempt(att);
            }}
          />
        </Suspense>
      )}
    </div>
  );
}

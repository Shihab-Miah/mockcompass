import { useCallback, useEffect, useMemo, useState } from 'react';
import { AiExaminerDrawer } from './components/AiExaminerDrawer';
import { BandCalculator } from './components/BandCalculator';
import { Header, MobileBottomNav, type AppView, type ColorSchemePref } from './components/Header';
import { HomeView } from './components/HomeView';
import { ListeningPlayer } from './components/ListeningPlayer';
import { ProgressView } from './components/ProgressView';
import { ReadingPlayer } from './components/ReadingPlayer';
import { ShortcutsModal } from './components/ShortcutsModal';
import { SpeakingSimulator } from './components/SpeakingSimulator';
import { VocabNotebook } from './components/VocabNotebook';
import { WritingWorkspace } from './components/WritingWorkspace';
import { ORIGINAL_FULL_TEST } from './data/originalFullPack';
import { scheduleVocabCard, usePersistentState, type VocabCard } from './hooks/usePersistentState';
import type { ContrastMode, LastSessionRecord, PracticeMode, SkillId } from './types/ielts';
import type { SuggestedVocabItem } from './utils/aiParser';
import type { AttemptRecord } from './utils/historyStore';

export function App() {
  const test = ORIGINAL_FULL_TEST;

  const [activeView, setActiveView] = useState<AppView>('home');
  const [colorScheme, setColorScheme] = usePersistentState<ColorSchemePref>('mockcompass:color-scheme-ui', 'system');
  const [contrastMode, setContrastMode] = usePersistentState<ContrastMode>('mockcompass:v2:contrast-mode', 'off');
  const [practiceMode, setPracticeMode] = usePersistentState<PracticeMode>('mockcompass:v2:practice-mode', 'practice');
  const [soundEnabled, setSoundEnabled] = usePersistentState<boolean>('mockcompass:v2:sound-enabled', false);
  const [targetBand, setTargetBand] = usePersistentState<number>('mockcompass:v2:target-band', 7.5);
  const [vocabCards, setVocabCards] = usePersistentState<VocabCard[]>('mockcompass:vocab-cards', []);
  const [attempts, setAttempts] = usePersistentState<AttemptRecord[]>('mockcompass:v2:attempts', []);
  const [lastSession, setLastSession] = usePersistentState<LastSessionRecord | null>('mockcompass:v2:last-session', null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [historyDrawerAttempt, setHistoryDrawerAttempt] = useState<AttemptRecord | null>(null);

  // Smooth SPA View Transitions API with progressive enhancement fallback
  const navigate = useCallback((view: AppView) => {
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => {
        ready?: Promise<void>;
        finished?: Promise<void>;
        updateCallbackDone?: Promise<void>;
      };
    };
    const update = () => {
      setActiveView(view);
      window.scrollTo({ top: 0 });
    };
    if (typeof doc.startViewTransition === 'function') {
      try {
        const vt = doc.startViewTransition(update);
        vt?.ready?.catch(() => {});
        vt?.finished?.catch(() => {});
        vt?.updateCallbackDone?.catch(() => {});
      } catch {
        update();
      }
    } else {
      update();
    }
  }, []);

  // Sync <meta name="color-scheme">
  useEffect(() => {
    const meta = document.querySelector('meta[name="color-scheme"]');
    const content = colorScheme === 'system' ? 'light dark' : colorScheme;
    if (meta) meta.setAttribute('content', content);
    try {
      if (colorScheme === 'system') window.localStorage.removeItem('mockcompass:color-scheme');
      else window.localStorage.setItem('mockcompass:color-scheme', colorScheme);
    } catch {
      // Ignore
    }
  }, [colorScheme]);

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

  const handleRecordAttempt = useCallback(
    (attempt: AttemptRecord) => {
      setAttempts((prev) => [attempt, ...prev].slice(0, 100));
    },
    [setAttempts]
  );

  const updateSession = useCallback(
    (skill: SkillId, label: string, part: number, answeredCount: number, totalCount: number) => {
      setLastSession({
        version: 2,
        skill,
        testId: test.id,
        part,
        mode: practiceMode,
        answeredCount,
        totalCount,
        updatedAt: Date.now(),
        label,
      });
    },
    [practiceMode, setLastSession, test.id]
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

  const handleListeningUpdate = useCallback(
    (p: number, a: number, t: number) => updateSession('listening', 'Listening Demo', p, a, t),
    [updateSession]
  );
  const handleReadingUpdate = useCallback(
    (p: number, a: number, t: number) => updateSession('reading', 'Reading Demo', p, a, t),
    [updateSession]
  );
  const handleWritingUpdate = useCallback(
    (p: number, a: number, t: number) => updateSession('writing', 'Writing Demo', p, a, t),
    [updateSession]
  );
  const handleSpeakingUpdate = useCallback(
    (p: number, a: number, t: number) => updateSession('speaking', 'Speaking Demo', p, a, t),
    [updateSession]
  );

  return (
    <div className="min-h-screen pb-14 md:pb-0">
      <Header
        activeView={activeView}
        onNavigate={navigate}
        colorScheme={colorScheme}
        onChangeColorScheme={setColorScheme}
        contrastMode={contrastMode}
        onChangeContrastMode={setContrastMode}
        practiceMode={practiceMode}
        onChangePracticeMode={setPracticeMode}
        soundEnabled={soundEnabled}
        onToggleSound={() => setSoundEnabled((s) => !s)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        vocabCount={vocabCards.length}
      />

      <main>
        {activeView === 'home' && (
          <HomeView
            onNavigate={navigate}
            vocabCount={vocabCards.length}
            practiceMode={practiceMode}
            onChangePracticeMode={setPracticeMode}
            lastSession={lastSession}
            attempts={attempts}
            targetBand={targetBand}
            onChangeTargetBand={setTargetBand}
          />
        )}
        {activeView === 'listening' && (
          <ListeningPlayer
            parts={test.listening}
            testId={test.id}
            mode={practiceMode}
            soundEnabled={soundEnabled}
            onRecordAttempt={handleRecordAttempt}
            onSessionUpdate={handleListeningUpdate}
          />
        )}
        {activeView === 'reading' && (
          <ReadingPlayer
            parts={test.reading}
            testId={test.id}
            mode={practiceMode}
            soundEnabled={soundEnabled}
            onAddVocab={handleAddVocab}
            starredWords={starredWords}
            onRecordAttempt={handleRecordAttempt}
            onSessionUpdate={handleReadingUpdate}
          />
        )}
        {activeView === 'writing' && (
          <WritingWorkspace
            tasks={test.writing}
            testId={test.id}
            mode={practiceMode}
            soundEnabled={soundEnabled}
            starredWords={starredWords}
            onStarVocab={handleStarAiVocab}
            onRecordAttempt={handleRecordAttempt}
            onSessionUpdate={handleWritingUpdate}
          />
        )}
        {activeView === 'speaking' && (
          <SpeakingSimulator
            parts={test.speaking}
            mode={practiceMode}
            soundEnabled={soundEnabled}
            starredWords={starredWords}
            onStarVocab={handleStarAiVocab}
            onRecordAttempt={handleRecordAttempt}
            onSessionUpdate={handleSpeakingUpdate}
          />
        )}
        {activeView === 'progress' && (
          <ProgressView
            attempts={attempts}
            targetBand={targetBand}
            onNavigate={navigate}
            onClearHistory={() => setAttempts([])}
            onViewAiReport={(att) => setHistoryDrawerAttempt(att)}
          />
        )}
        {activeView === 'vocab' && (
          <VocabNotebook cards={vocabCards} onRate={handleRateCard} onDelete={handleDeleteCard} />
        )}
        {activeView === 'calculator' && <BandCalculator />}
      </main>

      <MobileBottomNav activeView={activeView} onNavigate={navigate} />

      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />

      {/* Re-open saved AI Examiner reports directly from Progress History */}
      <AiExaminerDrawer
        open={Boolean(historyDrawerAttempt?.aiSummary)}
        loading={false}
        error={null}
        result={historyDrawerAttempt?.aiSummary ?? null}
        sourceLabel={historyDrawerAttempt?.title ?? 'Saved Report'}
        starredWords={starredWords}
        onClose={() => setHistoryDrawerAttempt(null)}
        onRetry={() => setHistoryDrawerAttempt(null)}
        onStarVocab={handleStarAiVocab}
      />
    </div>
  );
}

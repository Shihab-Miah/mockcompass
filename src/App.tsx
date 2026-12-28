import { useCallback, useEffect, useMemo, useState } from 'react';
import { BandCalculator } from './components/BandCalculator';
import { Header, type AppView, type ColorSchemePref } from './components/Header';
import { HomeView } from './components/HomeView';
import { ListeningPlayer } from './components/ListeningPlayer';
import { ReadingPlayer } from './components/ReadingPlayer';
import { ShortcutsModal } from './components/ShortcutsModal';
import { SpeakingSimulator } from './components/SpeakingSimulator';
import { VocabNotebook } from './components/VocabNotebook';
import { WritingWorkspace } from './components/WritingWorkspace';
import { ORIGINAL_FULL_TEST } from './data/originalFullPack';
import { scheduleVocabCard, usePersistentState, type VocabCard } from './hooks/usePersistentState';
import type { ContrastMode, LastSessionRecord, PracticeMode, SkillId } from './types/ielts';

export function App() {
  const test = ORIGINAL_FULL_TEST;

  const [activeView, setActiveView] = useState<AppView>('home');
  const [colorScheme, setColorScheme] = usePersistentState<ColorSchemePref>('mockcompass:color-scheme-ui', 'system');
  const [contrastMode, setContrastMode] = usePersistentState<ContrastMode>('mockcompass:v2:contrast-mode', 'off');
  const [practiceMode, setPracticeMode] = usePersistentState<PracticeMode>('mockcompass:v2:practice-mode', 'practice');
  const [vocabCards, setVocabCards] = usePersistentState<VocabCard[]>('mockcompass:vocab-cards', []);
  const [lastSession, setLastSession] = usePersistentState<LastSessionRecord | null>('mockcompass:v2:last-session', null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  // Sync <meta name="color-scheme"> per modern-web-guidance
  useEffect(() => {
    const meta = document.querySelector('meta[name="color-scheme"]');
    const content = colorScheme === 'system' ? 'light dark' : colorScheme;
    if (meta) meta.setAttribute('content', content);
    try {
      if (colorScheme === 'system') window.localStorage.removeItem('mockcompass:color-scheme');
      else window.localStorage.setItem('mockcompass:color-scheme', colorScheme);
    } catch {
      // Ignore storage errors
    }
  }, [colorScheme]);

  // Sync both official CD-IELTS high-contrast accessibility modes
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

  function handleAddVocab(incoming: Omit<VocabCard, 'intervalDays' | 'ease' | 'reps' | 'dueAt'>) {
    setVocabCards((prev) => {
      if (prev.some((c) => c.word.toLowerCase() === incoming.word.toLowerCase())) {
        return prev;
      }
      return [
        {
          ...incoming,
          intervalDays: 0,
          ease: 2.5,
          reps: 0,
          dueAt: Date.now(),
        },
        ...prev,
      ];
    });
  }

  function handleRateCard(id: string, rating: 1 | 2 | 3 | 4) {
    setVocabCards((prev) => prev.map((c) => (c.id === id ? scheduleVocabCard(c, rating) : c)));
  }

  function handleDeleteCard(id: string) {
    setVocabCards((prev) => prev.filter((c) => c.id !== id));
  }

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
    <div className="min-h-screen">
      <Header
        activeView={activeView}
        onNavigate={setActiveView}
        colorScheme={colorScheme}
        onChangeColorScheme={setColorScheme}
        contrastMode={contrastMode}
        onChangeContrastMode={setContrastMode}
        practiceMode={practiceMode}
        onChangePracticeMode={setPracticeMode}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        vocabCount={vocabCards.length}
      />

      <main>
        {activeView === 'home' && (
          <HomeView
            onNavigate={setActiveView}
            vocabCount={vocabCards.length}
            practiceMode={practiceMode}
            onChangePracticeMode={setPracticeMode}
            lastSession={lastSession}
          />
        )}
        {activeView === 'listening' && (
          <ListeningPlayer
            parts={test.listening}
            testId={test.id}
            mode={practiceMode}
            onSessionUpdate={handleListeningUpdate}
          />
        )}
        {activeView === 'reading' && (
          <ReadingPlayer
            parts={test.reading}
            testId={test.id}
            mode={practiceMode}
            onAddVocab={handleAddVocab}
            starredWords={starredWords}
            onSessionUpdate={handleReadingUpdate}
          />
        )}
        {activeView === 'writing' && (
          <WritingWorkspace
            tasks={test.writing}
            testId={test.id}
            mode={practiceMode}
            onSessionUpdate={handleWritingUpdate}
          />
        )}
        {activeView === 'speaking' && (
          <SpeakingSimulator
            parts={test.speaking}
            mode={practiceMode}
            onSessionUpdate={handleSpeakingUpdate}
          />
        )}
        {activeView === 'vocab' && (
          <VocabNotebook cards={vocabCards} onRate={handleRateCard} onDelete={handleDeleteCard} />
        )}
        {activeView === 'calculator' && <BandCalculator />}
      </main>

      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </div>
  );
}

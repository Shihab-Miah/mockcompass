import { useEffect, useMemo, useState } from 'react';
import { BandCalculator } from './components/BandCalculator';
import { Header, type AppView, type ColorSchemePref } from './components/Header';
import { HomeView } from './components/HomeView';
import { ListeningPlayer } from './components/ListeningPlayer';
import { ReadingPlayer } from './components/ReadingPlayer';
import { VocabNotebook } from './components/VocabNotebook';
import { WritingWorkspace } from './components/WritingWorkspace';
import { scheduleVocabCard, usePersistentState, type VocabCard } from './hooks/usePersistentState';

export function App() {
  const [activeView, setActiveView] = useState<AppView>('home');
  const [colorScheme, setColorScheme] = usePersistentState<ColorSchemePref>('mockcompass:color-scheme-ui', 'system');
  const [highContrast, setHighContrast] = usePersistentState<boolean>('mockcompass:hc-bool', false);
  const [vocabCards, setVocabCards] = usePersistentState<VocabCard[]>('mockcompass:vocab-cards', []);

  // Keep <meta name="color-scheme"> and localStorage synchronized per modern-web-guidance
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

  useEffect(() => {
    if (highContrast) {
      document.documentElement.dataset.contrast = 'yellow-black';
      try {
        window.localStorage.setItem('mockcompass:high-contrast', 'yellow-black');
      } catch {
        // Ignore
      }
    } else {
      delete document.documentElement.dataset.contrast;
      try {
        window.localStorage.removeItem('mockcompass:high-contrast');
      } catch {
        // Ignore
      }
    }
  }, [highContrast]);

  const starredWords = useMemo(() => new Set(vocabCards.map((c) => c.word.toLowerCase())), [vocabCards]);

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

  return (
    <div className="min-h-screen">
      <Header
        activeView={activeView}
        onNavigate={setActiveView}
        colorScheme={colorScheme}
        onChangeColorScheme={setColorScheme}
        highContrast={highContrast}
        onToggleHighContrast={() => setHighContrast((h) => !h)}
        vocabCount={vocabCards.length}
      />

      <main>
        {activeView === 'home' && <HomeView onNavigate={setActiveView} vocabCount={vocabCards.length} />}
        {activeView === 'listening' && <ListeningPlayer />}
        {activeView === 'reading' && (
          <ReadingPlayer onAddVocab={handleAddVocab} starredWords={starredWords} />
        )}
        {activeView === 'writing' && <WritingWorkspace />}
        {activeView === 'vocab' && (
          <VocabNotebook cards={vocabCards} onRate={handleRateCard} onDelete={handleDeleteCard} />
        )}
        {activeView === 'calculator' && <BandCalculator />}
      </main>
    </div>
  );
}

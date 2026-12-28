import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookMarked,
  CheckCircle2,
  Clock,
  Eye,
  Highlighter,
  RotateCcw,
  Star,
  StickyNote,
  X,
  XCircle,
} from 'lucide-react';
import { MINI_DICTIONARY, ORIGINAL_READING_TEST } from '../data/demoTests';
import { usePersistentState, type VocabCard } from '../hooks/usePersistentState';
import { gradeAnswer } from '../utils/answerNormalizer';

interface ReadingPlayerProps {
  onAddVocab: (card: Omit<VocabCard, 'intervalDays' | 'ease' | 'reps' | 'dueAt'>) => void;
  starredWords: Set<string>;
}

interface WordPopupState {
  word: string;
  cleanWord: string;
  wordGid: string;
  sentenceText: string;
}

export function ReadingPlayer({ onAddVocab, starredWords }: ReadingPlayerProps) {
  const test = ORIGINAL_READING_TEST;
  const [answers, setAnswers] = usePersistentState<Record<number, string>>('mc:r1:answers', {});
  const [highlightedGids, setHighlightedGids] = usePersistentState<string[]>('mc:r1:highlights', []);
  const [notes, setNotes] = usePersistentState<Record<string, string>>('mc:r1:notes', {});

  const [splitPct, setSplitPct] = useState(52);
  const [toolMode, setToolMode] = useState<'dict' | 'highlight' | 'note'>('dict');
  const [guidedMode, setGuidedMode] = useState(true);
  const [activeQ, setActiveQ] = useState<number>(1);
  const [submitted, setSubmitted] = useState(false);
  const [glossaryLang, setGlossaryLang] = useState<'bn' | 'hi' | 'ur'>('bn');
  const [secondsLeft, setSecondsLeft] = useState(test.durationMinutes * 60);
  const [timerRunning, setTimerRunning] = useState(true);

  const [popup, setPopup] = useState<WordPopupState | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  const containerRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  useEffect(() => {
    if (!timerRunning || submitted) return;
    const id = window.setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, submitted]);

  const highlightSet = useMemo(() => new Set(highlightedGids), [highlightedGids]);

  const activeEvidenceGid = useMemo(() => {
    if (!guidedMode && !submitted) return null;
    return test.questions.find((q) => q.number === activeQ)?.evidenceSentenceGid ?? null;
  }, [guidedMode, submitted, activeQ, test.questions]);

  const gradeReport = useMemo(() => {
    if (!submitted) return null;
    const items = test.questions.map((q) => ({
      question: q,
      result: gradeAnswer(answers[q.number] ?? '', q.rule),
    }));
    const correct = items.filter((i) => i.result.isCorrect).length;
    return { items, correct, total: items.length };
  }, [submitted, answers, test.questions]);

  function startDrag(e: React.PointerEvent) {
    draggingRef.current = true;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  }

  function onDrag(e: React.PointerEvent) {
    if (!draggingRef.current || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const pct = ((e.clientX - rect.left) / rect.width) * 100;
    setSplitPct(Math.max(30, Math.min(70, pct)));
  }

  function stopDrag() {
    draggingRef.current = false;
  }

  function handleWordClick(rawWord: string, wordGid: string, sentenceText: string) {
    const cleanWord = rawWord.toLowerCase().replace(/^[^a-z]+|[^a-z]+$/gi, '');
    if (!cleanWord) return;

    if (toolMode === 'highlight') {
      setHighlightedGids((prev) =>
        prev.includes(wordGid) ? prev.filter((g) => g !== wordGid) : [...prev, wordGid]
      );
      return;
    }

    setPopup({ word: rawWord, cleanWord, wordGid, sentenceText });
    setNoteDraft(notes[wordGid] ?? '');
  }

  function jumpToEvidence(qNum: number, sentenceGid: string) {
    setActiveQ(qNum);
    const el = document.querySelector(`[data-sentence-gid="${sentenceGid}"]`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function saveNote() {
    if (!popup) return;
    const trimmed = noteDraft.trim();
    setNotes((prev) => {
      const next = { ...prev };
      if (!trimmed) delete next[popup.wordGid];
      else next[popup.wordGid] = trimmed;
      return next;
    });
    setPopup(null);
  }

  function resetAll() {
    setAnswers({});
    setSubmitted(false);
    setSecondsLeft(test.durationMinutes * 60);
    setTimerRunning(true);
  }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  const groups = Array.from(new Set(test.questions.map((q) => q.instructionGroup)));

  return (
    <div className="flex h-[calc(100vh-3.5rem)] flex-col">
      {/* Toolbar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 sm:px-5"
        style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="rounded-md px-2 py-0.5 text-[11px] font-extrabold uppercase"
            style={{ backgroundColor: 'var(--mc-reading-soft)', color: 'var(--mc-reading)' }}
          >
            {test.partLabel}
          </span>
          <span className="text-xs font-semibold sm:text-sm">{test.seriesLabel}</span>
          <button
            type="button"
            onClick={() => setTimerRunning((r) => !r)}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-mono font-bold"
            style={{ borderColor: 'var(--mc-border)', color: secondsLeft < 180 ? '#dc2626' : 'var(--mc-text)' }}
            title="Click to pause/resume timer"
          >
            <Clock className="h-3.5 w-3.5" />
            {mm}:{ss}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'dict' as const, label: 'Dictionary', Icon: BookMarked },
            { id: 'highlight' as const, label: 'Highlight', Icon: Highlighter },
            { id: 'note' as const, label: 'Note', Icon: StickyNote },
          ].map(({ id, label, Icon }) => {
            const active = toolMode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setToolMode(id)}
                className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition"
                style={{
                  borderColor: active ? 'var(--mc-brand)' : 'var(--mc-border)',
                  backgroundColor: active ? 'var(--mc-brand-soft)' : 'transparent',
                  color: active ? 'var(--mc-brand)' : 'var(--mc-muted)',
                }}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setGuidedMode((g) => !g)}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition"
            style={{
              borderColor: guidedMode ? 'var(--mc-reading)' : 'var(--mc-border)',
              backgroundColor: guidedMode ? 'var(--mc-reading-soft)' : 'transparent',
              color: guidedMode ? 'var(--mc-reading)' : 'var(--mc-muted)',
            }}
          >
            <Eye className="h-3.5 w-3.5" />
            Guided {guidedMode ? 'ON' : 'OFF'}
          </button>

          <select
            aria-label="Glossary translation language"
            value={glossaryLang}
            onChange={(e) => setGlossaryLang(e.target.value as 'bn' | 'hi' | 'ur')}
            className="rounded-lg border px-2 py-1 text-xs font-semibold"
            style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface)' }}
          >
            <option value="bn">Gloss: Bangla</option>
            <option value="hi">Gloss: Hindi</option>
            <option value="ur">Gloss: Urdu</option>
          </select>
        </div>
      </div>

      {/* Split Pane */}
      <div
        ref={containerRef}
        className="flex min-h-0 flex-1 flex-col md:flex-row"
        onPointerMove={onDrag}
        onPointerUp={stopDrag}
        onPointerCancel={stopDrag}
      >
        {/* Passage Pane */}
        <article
          className="min-h-0 overflow-y-auto px-5 py-6 sm:px-8 md:h-full"
          style={{ flexBasis: `${splitPct}%`, flexGrow: 0, flexShrink: 0 }}
        >
          <p className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--mc-reading)' }}>
            Original Passage · Click any word for {glossaryLang === 'bn' ? 'Bangla' : glossaryLang === 'hi' ? 'Hindi' : 'Urdu'} glossary, highlight, or note
          </p>
          <h1 className="font-display mt-2 text-2xl font-extrabold">{test.title}</h1>
          <p className="mt-1 text-sm italic" style={{ color: 'var(--mc-muted)' }}>
            {test.subtitle}
          </p>

          <div className="mt-6 space-y-5 text-[15px] leading-7">
            {test.paragraphs.map((sentences, pIdx) => (
              <p key={pIdx} className="m-0">
                {sentences.map((sent) => {
                  const isGuided = activeEvidenceGid === sent.gid;
                  const words = sent.text.split(' ');
                  return (
                    <span
                      key={sent.gid}
                      data-sentence-gid={sent.gid}
                      data-guided={isGuided ? 'true' : 'false'}
                      className="mc-sentence mr-1.5"
                    >
                      {words.map((w, wIdx) => {
                        const wordGid = `${sent.gid}-w${wIdx}`;
                        const isHl = highlightSet.has(wordGid);
                        const hasNote = Boolean(notes[wordGid]);
                        return (
                          <span
                            key={wordGid}
                            data-word-gid={wordGid}
                            data-highlighted={isHl ? 'true' : 'false'}
                            data-noted={hasNote ? 'true' : 'false'}
                            className="mc-word"
                            title={hasNote ? `Note: ${notes[wordGid]}` : undefined}
                            onClick={() => handleWordClick(w, wordGid, sent.text)}
                          >
                            {w}
                          </span>
                        );
                      })}{' '}
                      {isGuided && (
                        <span
                          className="ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold text-white align-middle"
                          style={{ backgroundColor: 'var(--mc-reading)' }}
                        >
                          {activeQ}
                        </span>
                      )}
                    </span>
                  );
                })}
              </p>
            ))}
          </div>

          {highlightedGids.length > 0 && (
            <button
              type="button"
              onClick={() => setHighlightedGids([])}
              className="mt-6 text-xs font-semibold underline"
              style={{ color: 'var(--mc-muted)' }}
            >
              Clear {highlightedGids.length} highlights
            </button>
          )}
        </article>

        {/* Accessible Resizable Handle */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize passage and questions panes"
          aria-valuenow={Math.round(splitPct)}
          aria-valuemin={30}
          aria-valuemax={70}
          tabIndex={0}
          onPointerDown={startDrag}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') setSplitPct((p) => Math.max(30, p - 3));
            if (e.key === 'ArrowRight') setSplitPct((p) => Math.min(70, p + 3));
          }}
          className="mc-splitter hidden w-1.5 shrink-0 md:block"
        />

        {/* Questions Pane */}
        <section
          className="min-h-0 flex-1 overflow-y-auto border-t px-5 py-6 sm:px-7 md:h-full md:border-t-0"
          style={{ backgroundColor: 'var(--mc-bg)', borderColor: 'var(--mc-border)' }}
        >
          {gradeReport && (
            <div
              className="mb-6 rounded-2xl border p-4"
              style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-reading)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold uppercase" style={{ color: 'var(--mc-reading)' }}>
                    Normalized Score Report
                  </p>
                  <p className="font-display text-2xl font-extrabold">
                    {gradeReport.correct} / {gradeReport.total} correct
                  </p>
                </div>
                <button
                  type="button"
                  onClick={resetAll}
                  className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold"
                  style={{ borderColor: 'var(--mc-border)' }}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Retry
                </button>
              </div>
              <p className="mt-1 text-xs" style={{ color: 'var(--mc-muted)' }}>
                Grading automatically normalizes case, whitespace, number words (`3` == `three`), `%` / `percent`, and UK/US spelling.
              </p>
            </div>
          )}

          <div className="space-y-6">
            {groups.map((grp) => (
              <div key={grp} className="space-y-3">
                <h2 className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-brand)' }}>
                  {grp}
                </h2>
                {test.questions
                  .filter((q) => q.instructionGroup === grp)
                  .map((q) => {
                    const graded = gradeReport?.items.find((i) => i.question.number === q.number)?.result;
                    const active = activeQ === q.number;
                    return (
                      <div
                        key={q.number}
                        data-question-number={q.number}
                        onClick={() => setActiveQ(q.number)}
                        className="rounded-xl border p-4 transition"
                        style={{
                          backgroundColor: 'var(--mc-surface)',
                          borderColor: graded
                            ? graded.isCorrect
                              ? '#16a34a'
                              : '#dc2626'
                            : active
                              ? 'var(--mc-brand)'
                              : 'var(--mc-border)',
                        }}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-medium">
                            <span
                              className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-extrabold"
                              style={{
                                backgroundColor: active ? 'var(--mc-brand)' : 'var(--mc-surface-muted)',
                                color: active ? '#fff' : 'var(--mc-text)',
                              }}
                            >
                              {q.number}
                            </span>
                            {q.prompt}
                          </p>
                          {(guidedMode || submitted) && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                jumpToEvidence(q.number, q.evidenceSentenceGid);
                              }}
                              className="shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold"
                              style={{ backgroundColor: 'var(--mc-reading-soft)', color: 'var(--mc-reading)' }}
                            >
                              Locate
                            </button>
                          )}
                        </div>

                        {q.type === 'note' ? (
                          <input
                            type="text"
                            spellCheck={false}
                            disabled={submitted}
                            placeholder={q.placeholder}
                            value={answers[q.number] ?? ''}
                            onChange={(e) => setAnswers((prev) => ({ ...prev, [q.number]: e.target.value }))}
                            className="mt-3 w-full rounded-lg border px-3 py-2 text-sm"
                            style={{
                              borderColor: 'var(--mc-border)',
                              backgroundColor: 'var(--mc-bg)',
                              color: 'var(--mc-text)',
                            }}
                          />
                        ) : (
                          <div className="mt-3 flex flex-wrap gap-2">
                            {q.options?.map((opt) => {
                              const optVal = q.type === 'mcq' ? opt.charAt(0) : opt;
                              const selected = answers[q.number] === optVal;
                              return (
                                <button
                                  key={opt}
                                  type="button"
                                  disabled={submitted}
                                  onClick={() => setAnswers((prev) => ({ ...prev, [q.number]: optVal }))}
                                  className="rounded-lg border px-3 py-1.5 text-xs font-bold transition"
                                  style={{
                                    borderColor: selected ? 'var(--mc-brand)' : 'var(--mc-border)',
                                    backgroundColor: selected ? 'var(--mc-brand-soft)' : 'transparent',
                                    color: selected ? 'var(--mc-brand)' : 'var(--mc-text)',
                                  }}
                                >
                                  {opt}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {graded && (
                          <div className="mt-3 flex items-start gap-2 rounded-lg p-2.5 text-xs" style={{ backgroundColor: 'var(--mc-surface-muted)' }}>
                            {graded.isCorrect ? (
                              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                            ) : (
                              <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                            )}
                            <div>
                              <p className="font-bold">
                                {graded.isCorrect
                                  ? 'Correct!'
                                  : `Accepted: ${q.rule.accepted[0]}${graded.status === 'over-limit' ? ' (word limit exceeded)' : ''}`}
                              </p>
                              <p className="mt-0.5" style={{ color: 'var(--mc-muted)' }}>
                                {q.explanation}
                              </p>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Bottom Question Palette & Submit Bar */}
      <footer
        className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2.5"
        style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {test.questions.map((q) => {
            const answered = Boolean((answers[q.number] ?? '').trim());
            const active = activeQ === q.number;
            return (
              <button
                key={q.number}
                type="button"
                onClick={() => jumpToEvidence(q.number, q.evidenceSentenceGid)}
                className="flex h-7 w-7 items-center justify-center rounded-md border text-xs font-bold transition"
                style={{
                  borderColor: active ? 'var(--mc-brand)' : 'var(--mc-border)',
                  backgroundColor: answered
                    ? 'var(--mc-reading-soft)'
                    : active
                      ? 'var(--mc-brand-soft)'
                      : 'transparent',
                  color: answered ? 'var(--mc-reading)' : 'var(--mc-text)',
                }}
              >
                {q.number}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => {
            setSubmitted(true);
            setTimerRunning(false);
          }}
          className="rounded-xl px-5 py-2 text-xs font-bold text-white transition hover:opacity-95 sm:text-sm"
          style={{ backgroundColor: 'var(--mc-reading)' }}
        >
          {submitted ? 'Checked · View Above' : 'Check Answers'}
        </button>
      </footer>

      {/* Word Glossary / Inline Note Modal */}
      {popup && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center">
          <div
            role="dialog"
            aria-label={`Word tools for ${popup.cleanWord}`}
            className="w-full max-w-md rounded-2xl border p-5 shadow-2xl"
            style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-xl font-extrabold">{popup.cleanWord}</h3>
                {MINI_DICTIONARY[popup.cleanWord] && (
                  <span className="text-xs font-semibold italic" style={{ color: 'var(--mc-brand)' }}>
                    {MINI_DICTIONARY[popup.cleanWord].pos}
                  </span>
                )}
              </div>
              <button type="button" onClick={() => setPopup(null)} aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            </div>

            {MINI_DICTIONARY[popup.cleanWord] ? (
              <div className="mt-3 space-y-2 text-sm">
                <p>{MINI_DICTIONARY[popup.cleanWord].definition}</p>
                <div className="grid grid-cols-3 gap-2 rounded-xl p-2.5 text-xs" style={{ backgroundColor: 'var(--mc-surface-muted)' }}>
                  <div>
                    <span className="block font-bold" style={{ color: 'var(--mc-muted)' }}>Bangla</span>
                    {MINI_DICTIONARY[popup.cleanWord].bn}
                  </div>
                  <div>
                    <span className="block font-bold" style={{ color: 'var(--mc-muted)' }}>Hindi</span>
                    {MINI_DICTIONARY[popup.cleanWord].hi}
                  </div>
                  <div>
                    <span className="block font-bold" style={{ color: 'var(--mc-muted)' }}>Urdu</span>
                    {MINI_DICTIONARY[popup.cleanWord].ur}
                  </div>
                </div>
              </div>
            ) : (
              <p className="mt-2 text-xs" style={{ color: 'var(--mc-muted)' }}>
                Quick demo glossary includes highlighted domain words (e.g. <em>mangrove, sediment, dissipate, estuaries, resilient, aquaculture, salinity, erosion, subsidy</em>). You can still highlight, add a note, or star this word below!
              </p>
            )}

            <div className="mt-4">
              <label className="mb-1 block text-xs font-bold" htmlFor="mc-word-note">
                Inline Note (saved locally to token `{popup.wordGid}`)
              </label>
              <textarea
                id="mc-word-note"
                rows={2}
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder="Write a synonym, trap reminder, or Bengali/Hindi hint..."
                className="w-full rounded-lg border p-2 text-xs"
                style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)', color: 'var(--mc-text)' }}
              />
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setHighlightedGids((prev) =>
                      prev.includes(popup.wordGid) ? prev.filter((g) => g !== popup.wordGid) : [...prev, popup.wordGid]
                    );
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold"
                  style={{ borderColor: 'var(--mc-border)' }}
                >
                  <Highlighter className="h-3.5 w-3.5" />
                  {highlightSet.has(popup.wordGid) ? 'Unhighlight' : 'Highlight'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const entry = MINI_DICTIONARY[popup.cleanWord];
                    onAddVocab({
                      id: `vocab-${popup.cleanWord}`,
                      word: popup.cleanWord,
                      contextSentence: popup.sentenceText,
                      sourceLabel: 'Reading Sample 01',
                      pos: entry?.pos,
                      definition: entry?.definition ?? 'Saved from Reading Passage 1 context.',
                      bn: entry?.bn,
                      hi: entry?.hi,
                      ur: entry?.ur,
                    });
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold"
                  style={{
                    borderColor: starredWords.has(popup.cleanWord) ? 'var(--mc-writing)' : 'var(--mc-border)',
                    color: starredWords.has(popup.cleanWord) ? 'var(--mc-writing)' : 'var(--mc-text)',
                  }}
                >
                  <Star className="h-3.5 w-3.5" />
                  {starredWords.has(popup.cleanWord) ? 'Starred' : 'Star Word'}
                </button>
              </div>
              <button
                type="button"
                onClick={saveNote}
                className="rounded-lg px-4 py-1.5 text-xs font-bold text-white"
                style={{ backgroundColor: 'var(--mc-brand)' }}
              >
                Save Note
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

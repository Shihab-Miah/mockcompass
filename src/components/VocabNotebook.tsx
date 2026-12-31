import { useState } from 'react';
import { Layers, RotateCw, Trash2 } from 'lucide-react';
import type { VocabCard } from '../hooks/usePersistentState';
import { Mascot } from './Mascot';

interface VocabNotebookProps {
  cards: VocabCard[];
  onRate: (id: string, rating: 1 | 2 | 3 | 4) => void;
  onDelete: (id: string) => void;
}

export function VocabNotebook({ cards, onRate, onDelete }: VocabNotebookProps) {
  const [reviewMode, setReviewMode] = useState(false);
  const [flipped, setFlipped] = useState(false);

  const dueCards = cards.filter((c) => c.dueAt <= Date.now());
  const currentCard = dueCards[0] ?? cards[0];

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Mascot pose="vocab_sm2" size={48} halo="#1CB0F6" motion="hover" />
          <div>
            <h1 className="font-display flex items-center gap-2 text-2xl font-extrabold">
              <Layers className="h-6 w-6" style={{ color: 'var(--mc-reading)' }} />
              Spaced-Repetition Vocabulary Deck
            </h1>
            <p className="mt-1 text-sm" style={{ color: 'var(--mc-muted)' }}>
              {cards.length} saved · {dueCards.length} due for SM-2 review now.
            </p>
          </div>
        </div>

        {cards.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setReviewMode((m) => !m);
              setFlipped(false);
            }}
            className="rounded-xl px-4 py-2 text-xs font-bold text-white sm:text-sm"
            style={{ backgroundColor: 'var(--mc-brand)' }}
          >
            {reviewMode ? 'Back to List' : 'Start Flashcard Review'}
          </button>
        )}
      </div>

      {cards.length === 0 ? (
        <div
          className="flex flex-col items-center rounded-2xl border p-8 text-center"
          style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
        >
          <Mascot pose="vocab_sm2" size={112} motion="idle" className="mb-3" />
          <p className="text-sm font-bold">No starred vocabulary yet.</p>
          <p className="mt-1 text-xs" style={{ color: 'var(--mc-muted)' }}>
            Open <strong>Reading</strong>, click any word (e.g. <em>mangrove, dissipate, sediment, salinity</em>), and tap <strong>Star Word</strong> to build your personal spaced-repetition deck with Bangla, Hindi, and Urdu meanings.
          </p>
        </div>
      ) : reviewMode && currentCard ? (
        <div
          className="mx-auto max-w-xl rounded-2xl border p-4 text-center shadow-sm sm:p-6"
          style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
        >
          <p className="text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--mc-muted)' }}>
            {currentCard.sourceLabel} · Reps: {currentCard.reps}
          </p>
          <h2 className="font-display mt-3 text-3xl font-extrabold">{currentCard.word}</h2>
          {currentCard.pos && (
            <p className="text-xs italic" style={{ color: 'var(--mc-brand)' }}>
              {currentCard.pos}
            </p>
          )}
          <p className="mt-4 rounded-xl p-3 text-sm italic" style={{ backgroundColor: 'var(--mc-surface-muted)' }}>
            &ldquo;{currentCard.contextSentence}&rdquo;
          </p>

          {!flipped ? (
            <button
              type="button"
              onClick={() => setFlipped(true)}
              className="mt-5 inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold text-white"
              style={{ backgroundColor: 'var(--mc-reading)' }}
            >
              <RotateCw className="h-4 w-4" />
              Show Meaning
            </button>
          ) : (
            <div className="mt-5 space-y-4">
              <p className="text-sm font-medium">{currentCard.definition}</p>
              {(currentCard.bn || currentCard.hi || currentCard.ur) && (
                <div className="grid grid-cols-3 gap-2 rounded-xl p-3 text-xs" style={{ backgroundColor: 'var(--mc-surface-muted)' }}>
                  <div><strong className="block" style={{ color: 'var(--mc-muted)' }}>BN</strong>{currentCard.bn ?? '—'}</div>
                  <div><strong className="block" style={{ color: 'var(--mc-muted)' }}>HI</strong>{currentCard.hi ?? '—'}</div>
                  <div><strong className="block" style={{ color: 'var(--mc-muted)' }}>UR</strong>{currentCard.ur ?? '—'}</div>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  { rating: 1 as const, label: 'Again', sub: '15m', color: '#dc2626' },
                  { rating: 2 as const, label: 'Hard', sub: '1d', color: '#d97706' },
                  { rating: 3 as const, label: 'Good', sub: '4d+', color: '#16a34a' },
                  { rating: 4 as const, label: 'Easy', sub: '3d+', color: '#2563eb' },
                ].map((btn) => (
                  <button
                    key={btn.rating}
                    type="button"
                    onClick={() => {
                      onRate(currentCard.id, btn.rating);
                      setFlipped(false);
                    }}
                    className="min-h-[42px] rounded-lg border px-2 py-2 text-xs font-bold"
                    style={{ borderColor: btn.color, color: btn.color }}
                  >
                    {btn.label}
                    <span className="block text-[10px] opacity-75">{btn.sub}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {cards.map((card) => (
            <div
              key={card.id}
              className="rounded-2xl border p-4"
              style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-extrabold">{card.word}</h3>
                  <p className="text-[11px]" style={{ color: 'var(--mc-muted)' }}>
                    {card.pos ? `${card.pos} · ` : ''}{card.sourceLabel} · next in {card.intervalDays < 1 ? '<1' : card.intervalDays}d
                  </p>
                </div>
                <button type="button" onClick={() => onDelete(card.id)} aria-label={`Remove ${card.word}`}>
                  <Trash2 className="h-4 w-4 opacity-60 hover:opacity-100" />
                </button>
              </div>
              <p className="mt-2 text-xs">{card.definition}</p>
              {(card.bn || card.hi || card.ur) && (
                <p className="mt-2 text-[11px]" style={{ color: 'var(--mc-brand)' }}>
                  {card.bn && `BN: ${card.bn}`}
                  {card.hi && ` · HI: ${card.hi}`}
                  {card.ur && ` · UR: ${card.ur}`}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

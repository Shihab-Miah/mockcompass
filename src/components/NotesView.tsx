import { useMemo, useState } from 'react';
import { Pin, Plus, Search, StickyNote, Trash2 } from 'lucide-react';
import { countWords } from '../utils/answerNormalizer';
import { Mascot } from './Mascot';

export type NoteTag = 'general' | 'listening' | 'reading' | 'writing' | 'speaking';

export interface StudyNote {
  id: string;
  title: string;
  body: string;
  tag: NoteTag;
  pinned?: boolean;
  updatedAt: number;
}

interface NotesViewProps {
  notes: StudyNote[];
  onChangeNotes: (next: StudyNote[]) => void;
}

const TAG_META: Record<NoteTag, { label: string; color: string; bg: string }> = {
  general: { label: 'General', color: 'var(--mc-brand)', bg: 'var(--mc-brand-soft)' },
  listening: { label: 'Listening', color: 'var(--mc-listening)', bg: 'var(--mc-listening-soft)' },
  reading: { label: 'Reading', color: 'var(--mc-reading)', bg: 'var(--mc-reading-soft)' },
  writing: { label: 'Writing', color: 'var(--mc-writing)', bg: 'var(--mc-writing-soft)' },
  speaking: { label: 'Speaking', color: 'var(--mc-speaking)', bg: 'var(--mc-speaking-soft)' },
};

export function NotesView({ notes, onChangeNotes }: NotesViewProps) {
  const [selectedId, setSelectedId] = useState<string | null>(notes[0]?.id ?? null);
  const [query, setQuery] = useState('');
  const [tagFilter, setTagFilter] = useState<NoteTag | 'all'>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...notes]
      .filter((n) => (tagFilter === 'all' ? true : n.tag === tagFilter))
      .filter((n) => (!q ? true : n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q)))
      .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || b.updatedAt - a.updatedAt);
  }, [notes, query, tagFilter]);

  const activeNote = notes.find((n) => n.id === selectedId) ?? filtered[0] ?? null;

  function createNote() {
    const id = `note-${Date.now()}`;
    const fresh: StudyNote = {
      id,
      title: 'Untitled Study Note',
      body: '',
      tag: tagFilter === 'all' ? 'general' : tagFilter,
      pinned: false,
      updatedAt: Date.now(),
    };
    onChangeNotes([fresh, ...notes]);
    setSelectedId(id);
  }

  function updateNote(id: string, patch: Partial<StudyNote>) {
    onChangeNotes(notes.map((n) => (n.id === id ? { ...n, ...patch, updatedAt: Date.now() } : n)));
  }

  function deleteNote(id: string) {
    const next = notes.filter((n) => n.id !== id);
    onChangeNotes(next);
    if (selectedId === id) setSelectedId(next[0]?.id ?? null);
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-7 sm:px-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display flex items-center gap-2 text-2xl font-bold sm:text-3xl">
            <StickyNote className="h-6 w-6" style={{ color: 'var(--mc-brand)' }} />
            Study Notes
          </h1>
          <p className="mt-0.5 text-xs sm:text-sm" style={{ color: 'var(--mc-muted)' }}>
            Capture weak traps, Writing linkers, and Speaking ideas — autosaved privately in your browser.
          </p>
        </div>
        <button
          type="button"
          onClick={createNote}
          className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:opacity-95 sm:text-sm"
          style={{ backgroundColor: 'var(--mc-brand)' }}
        >
          <Plus className="h-4 w-4" />
          New Note
        </button>
      </div>

      {/* Filters */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative w-full min-w-0 flex-1 sm:min-w-[200px] sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2" style={{ color: 'var(--mc-muted)' }} />
          <input
            type="search"
            aria-label="Search study notes"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search notes…"
            className="w-full rounded-xl border py-2 pl-9 pr-3 text-xs sm:text-sm"
            style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface)', color: 'var(--mc-text)' }}
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(['all', 'general', 'listening', 'reading', 'writing', 'speaking'] as const).map((t) => {
            const active = tagFilter === t;
            return (
              <button
                key={t}
                type="button"
                onClick={() => setTagFilter(t)}
                className="rounded-full border px-3 py-1 text-[11px] font-bold capitalize transition"
                style={{
                  borderColor: active ? 'var(--mc-brand)' : 'var(--mc-border)',
                  backgroundColor: active ? 'var(--mc-brand-soft)' : 'var(--mc-surface)',
                  color: active ? 'var(--mc-brand)' : 'var(--mc-muted)',
                }}
              >
                {t}
              </button>
            );
          })}
        </div>
      </div>

      {/* Two-column Workspace */}
      <div className="grid gap-4 md:grid-cols-[280px_1fr]">
        {/* Notes List */}
        <div className="mc-card max-h-[540px] space-y-2 overflow-y-auto rounded-2xl p-3">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-xl p-6 text-center text-xs" style={{ color: 'var(--mc-muted)' }}>
              <Mascot pose="study_notes" size={112} motion="idle" />
              <p>
                No notes match yet. Tap <strong>New Note</strong> to capture your first IELTS tip!
              </p>
            </div>
          ) : (
            filtered.map((note) => {
              const meta = TAG_META[note.tag];
              const active = activeNote?.id === note.id;
              return (
                <button
                  key={note.id}
                  type="button"
                  onClick={() => setSelectedId(note.id)}
                  className="block w-full rounded-xl border p-3 text-left transition"
                  style={{
                    borderColor: active ? 'var(--mc-brand)' : 'var(--mc-border)',
                    backgroundColor: active ? 'var(--mc-brand-soft)' : 'var(--mc-bg)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-extrabold">{note.title || 'Untitled Note'}</span>
                    {note.pinned && <Pin className="h-3 w-3 shrink-0" style={{ color: 'var(--mc-brand)' }} />}
                  </div>
                  <p className="mt-1 line-clamp-2 text-[11px]" style={{ color: 'var(--mc-muted)' }}>
                    {note.body.trim() || 'Empty note — tap to write…'}
                  </p>
                  <div className="mt-2 flex items-center justify-between gap-2 text-[10px] font-bold">
                    <span className="rounded-full px-2 py-0.5" style={{ backgroundColor: meta.bg, color: meta.color }}>
                      {meta.label}
                    </span>
                    <span className="font-mono-num" style={{ color: 'var(--mc-muted)' }}>
                      {new Date(note.updatedAt).toLocaleDateString()}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Editor */}
        <div className="mc-card flex min-h-[420px] flex-col rounded-2xl p-4 sm:p-5">
          {activeNote ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3" style={{ borderColor: 'var(--mc-border)' }}>
                <input
                  type="text"
                  aria-label="Note title"
                  value={activeNote.title}
                  onChange={(e) => updateNote(activeNote.id, { title: e.target.value })}
                  placeholder="Note title…"
                  className="font-display min-w-0 flex-1 bg-transparent text-xl font-bold outline-none"
                  style={{ color: 'var(--mc-text)' }}
                />
                <div className="flex items-center gap-1.5">
                  <select
                    aria-label="Note skill tag"
                    value={activeNote.tag}
                    onChange={(e) => updateNote(activeNote.id, { tag: e.target.value as NoteTag })}
                    className="min-h-[36px] rounded-xl border px-2.5 py-1 text-xs font-bold"
                    style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)', color: 'var(--mc-text)' }}
                  >
                    {(Object.keys(TAG_META) as NoteTag[]).map((t) => (
                      <option key={t} value={t}>{TAG_META[t].label}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    aria-pressed={Boolean(activeNote.pinned)}
                    aria-label={activeNote.pinned ? 'Unpin note' : 'Pin note'}
                    onClick={() => updateNote(activeNote.id, { pinned: !activeNote.pinned })}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border"
                    style={{
                      borderColor: activeNote.pinned ? 'var(--mc-brand)' : 'var(--mc-border)',
                      backgroundColor: activeNote.pinned ? 'var(--mc-brand-soft)' : 'transparent',
                      color: activeNote.pinned ? 'var(--mc-brand)' : 'var(--mc-muted)',
                    }}
                  >
                    <Pin className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Delete note"
                    onClick={() => deleteNote(activeNote.id)}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border text-rose-600"
                    style={{ borderColor: 'var(--mc-border)' }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <textarea
                aria-label="Note content"
                value={activeNote.body}
                onChange={(e) => updateNote(activeNote.id, { body: e.target.value })}
                placeholder="Write Reading evidence tips, Task 1 overview formulas, tricky spellings, or Speaking stories…"
                className="mt-3 min-h-[280px] w-full flex-1 resize-y rounded-xl border p-3.5 text-sm leading-relaxed outline-none"
                style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)', color: 'var(--mc-text)' }}
              />

              <div className="mt-2.5 flex items-center justify-between font-mono-num text-[11px]" style={{ color: 'var(--mc-muted)' }}>
                <span>{countWords(activeNote.body)} word(s)</span>
                <span>Autosaved locally · {new Date(activeNote.updatedAt).toLocaleTimeString()}</span>
              </div>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
              <StickyNote className="h-10 w-10 opacity-40" style={{ color: 'var(--mc-brand)' }} />
              <p className="text-sm font-semibold" style={{ color: 'var(--mc-muted)' }}>
                Create your first note to organize Academic IELTS insights.
              </p>
              <button
                type="button"
                onClick={createNote}
                className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white"
                style={{ backgroundColor: 'var(--mc-brand)' }}
              >
                <Plus className="h-4 w-4" />
                Create Note
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * MockCompass v0.2.0 — Strict TypeScript schemas for all 4 IELTS skills.
 * Supports BOTH:
 *  - Original bundled demo packs (default, 100% copyright-free)
 *  - Optional externally hosted authorized JSON packs via VITE_DATA_BASE_URL
 *    matching the documented per-section schemas.
 */

export type SkillId = 'listening' | 'reading' | 'writing' | 'speaking';
export type PracticeMode = 'practice' | 'exam';
export type HighlightColor = 'yellow' | 'green' | 'blue';
export type ContrastMode = 'off' | 'black-on-yellow' | 'yellow-on-black';

export type IeltsQuestionType =
  | 'input-note'
  | 'input-table'
  | 'input-summary'
  | 'input-sentence'
  | 'select-summary-given-list'
  | 'select-given-list'
  | 'mcq-single'
  | 'mcq-multi'
  | 'tfng'
  | 'ynng'
  | 'map-labeling';

/** Raw external Listening schema (array of 4 part objects). */
export interface RawListeningUtterance {
  index?: number;
  sentence_gid: string;
  speaker?: string;
  start_time: number; // seconds or ms (adapter normalizes to ms)
  end_time: number;
  text: string;
  items?: Array<{ type: string; span: string }>;
  evidence_for?: number[];
  is_reading_break?: boolean;
}

export interface RawListeningPart {
  part: number;
  transcript?: {
    test_text?: {
      audio_src?: string;
      audio_key?: string;
      title?: string;
      audioscript?: RawListeningUtterance[];
      audioscript_blocks?: unknown;
    };
  };
  questions?: {
    test_question?: RawQuestionGroup[];
  };
  answer_key?: RawAnswerEntry[];
}

/** Raw external Reading schema (single object per part file, questions NOT wrapped in test_question). */
export interface RawReadingArticleItem {
  type?: string;
  text?: string;
  span?: string;
  sentence_gid?: string;
  explain?: string;
  question_number?: number;
  items?: RawReadingArticleItem[] | string;
}

export interface RawReadingPart {
  part: number;
  test_text?: {
    title?: string;
    subtitle?: string;
    article?: {
      sections?: Array<{
        title?: string;
        label?: string;
        items?: RawReadingArticleItem[];
      }>;
    };
  };
  questions?: RawQuestionGroup[];
  answer_key?: RawAnswerEntry[];
}

/** Raw external Writing schema (array of 2 task objects). */
export interface RawWritingTask {
  task: 1 | 2;
  title?: string;
  requirement?: string[];
  image_ref?: string | null;
  local_image?: string | null;
  sample?: string[];
  min_words?: number;
  minutes?: number;
}

/** Raw external Speaking schema (array of 3 part objects). */
export interface RawSpeakingTopic {
  title: string;
  items?: string[];
  local_audio_files?: string[];
  audio_urls?: string[];
}

export interface RawSpeakingPart {
  part: 1 | 2 | 3;
  title?: string;
  instruction?: string;
  topics?: RawSpeakingTopic[];
}

export interface RawAnswerEntry {
  question_number?: number;
  number?: number;
  id?: number | string;
  correct_answer?: string;
  answer?: string;
  explanation?: string;
  evidence_sentence_gid?: string;
  max_words?: number;
}

export interface RawQuestionItem {
  number?: number;
  id?: number | string;
  type?: string;
  prompt?: string;
  body?: string;
  text?: string;
  items?: string | string[];
  options?: Array<string | { value?: string; label?: string; text?: string }>;
  suffix?: string;
  placeholder?: string;
  max_words?: number;
  choose_count?: number;
  evidence_sentence_gid?: string;
  evidence_turn_id?: string;
  explanation?: string;
  correct_answer?: string;
  rows?: Array<Array<string | RawTableCell>>;
  headers?: string[];
}

export interface RawTableCell {
  text?: string;
  question_number?: number;
  example?: string;
  placeholder?: string;
}

export interface RawQuestionGroup {
  group_id?: string;
  title?: string;
  instruction?: string;
  type?: string;
  start?: number;
  end?: number;
  image_url?: string;
  local_image?: string;
  image?: string;
  desc?: { image?: string } | string;
  word_bank?: Array<{ key: string; label: string }>;
  options?: Array<string | { key?: string; value?: string; label?: string }>;
  headers?: string[];
  rows?: Array<Array<string | RawTableCell>>;
  items?: RawQuestionItem[];
  questions?: RawQuestionItem[];
  summary_lines?: string[];
}

/* ============================================================
 * Unified Normalized View Models consumed by React UI players
 * ============================================================ */

export interface OptionChoice {
  value: string;
  label: string;
}

export interface TableCellModel {
  kind: 'text' | 'input' | 'example';
  text?: string;
  questionNumber?: number;
  placeholder?: string;
}

export interface NormalizedQuestion {
  number: number;
  type: IeltsQuestionType;
  prompt: string;
  instructionGroup: string;
  suffix?: string;
  placeholder?: string;
  options?: OptionChoice[];
  chooseCount?: number; // For mcq-multi (e.g., 2 for "Choose TWO letters")
  exampleValue?: string; // Read-only pre-filled example chip
  maxWords?: number;
  acceptedRaw: string; // e.g. "10 | ten" or "13 January | 13th January | 13.01"
  acceptedVariants: string[];
  evidenceGid?: string;
  explanation: string;
  partNumber: number;
}

export interface NormalizedQuestionGroup {
  id: string;
  partNumber: number;
  title: string;
  instruction: string;
  type: IeltsQuestionType;
  rangeStart: number;
  rangeEnd: number;
  wordBank?: OptionChoice[];
  headers?: string[];
  tableRows?: TableCellModel[][];
  summaryTemplate?: string[]; // Lines containing {{Q:num}} or <input=EXAMPLE>
  mapVariant?: 'harbour-camp' | 'custom-image';
  imageUrl?: string;
  mapLabels?: Array<{ label: string; x: number; y: number }>;
  questions: NormalizedQuestion[];
}

export interface NormalizedTranscriptTurn {
  id: string;
  sentenceGid: string;
  speaker: string;
  startMs: number;
  endMs: number;
  text: string;
  evidenceFor: number[];
  isReadingBreak?: boolean;
}

export interface NormalizedListeningPart {
  partNumber: number;
  title: string;
  audioKey?: string;
  durationSec: number;
  turns: NormalizedTranscriptTurn[];
  groups: NormalizedQuestionGroup[];
  questions: NormalizedQuestion[];
}

export interface NormalizedSentence {
  gid: string;
  text: string;
  evidenceFor?: number[];
  explain?: string;
}

export interface NormalizedReadingPart {
  partNumber: number;
  label: string;
  title: string;
  subtitle?: string;
  paragraphs: Array<{ label?: string; sentences: NormalizedSentence[] }>;
  groups: NormalizedQuestionGroup[];
  questions: NormalizedQuestion[];
  rangeLabel: string; // Dynamically computed, never hardcoded 1-13 / 14-27 / 28-40
}

export interface NormalizedWritingTask {
  task: 1 | 2;
  id: string;
  label: string;
  title: string;
  minutes: number;
  minWords: number;
  requirements: string[];
  imageUrl?: string | null;
  svgChart?: 'applicants-2026';
  sampleParagraphs: string[];
}

export interface NormalizedSpeakingTopic {
  title: string;
  items: string[];
  audioKeys: string[]; // Empty string '' intentionally means no audio (e.g. Part 2 cue card)
  isCueCard?: boolean;
}

export interface NormalizedSpeakingPart {
  partNumber: 1 | 2 | 3;
  title: string;
  instruction: string;
  topics: NormalizedSpeakingTopic[];
}

export interface NormalizedFullTest {
  id: string;
  seriesLabel: string;
  track: 'academic' | 'general';
  isOriginalDemo: boolean;
  listening: NormalizedListeningPart[];
  reading: NormalizedReadingPart[];
  writing: NormalizedWritingTask[];
  speaking: NormalizedSpeakingPart[];
}

export interface HighlightEntry {
  wordGid: string;
  color: HighlightColor;
}

export interface LastSessionRecord {
  version: 2;
  skill: SkillId;
  testId: string;
  part: number;
  mode: PracticeMode;
  answeredCount: number;
  totalCount: number;
  updatedAt: number;
  label: string;
}

export interface ReviewItem {
  number: number;
  partNumber: number;
  type: IeltsQuestionType;
  prompt: string;
  userAnswer: string;
  correctDisplay: string;
  acceptedVariants: string[];
  status: 'correct' | 'wrong' | 'unanswered' | 'over-limit';
  isCorrect: boolean;
  flagged: boolean;
  explanation: string;
  evidenceGid?: string;
  wordCount: number;
}

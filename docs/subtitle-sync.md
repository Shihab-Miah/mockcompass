# Subtitle Sync — Yellow Background Highlighting

## How It Works

The Jumpinto IELTS Listening frontend synchronizes subtitle text with audio playback using word-level timestamps from `audioscript`.

## Data Source

Each part's `transcript.test_text.audioscript` contains an array of word objects:

```json
{
  "text": "Section 1, you will hear a telephone conversation",
  "speaker": "ANNOUNCER",
  "start_time": 1.89,
  "end_time": 7.33,
  "sentence_gid": "a1t1l1_0-0-0-0",
  "index": 0,
  "items": [
    {"type": "word", "span": "Section"},
    {"type": "", "span": " "},
    {"type": "", "span": "1"},
    ...
  ]
}
```

## Sync Mechanism

1. **Audio starts playing** at `start_time` of the first word in `audioscript`.
2. **Yellow background highlight** is applied to the current word/spans as the audio playhead passes their `start_time` → `end_time` range.
3. **Highlight advances** word-by-word (or span-by-span) as time progresses.
4. When `currentTime >= word.end_time`, the highlight moves to the next word.

## Implementation Notes (from JumpInto_IELTS_PRO_v3.html)

- The HTML frontend at `/sdcard/Download/IELTS buddy/01_Web_Pages_and_Code/JumpInto_IELTS_PRO_v3_Listening_103KB.html` handles the rendering.
- Look for `audioscript` processing, `start_time`/`end_time` comparisons, and the CSS class that applies the yellow background.
- Key variables: `sentences` (from `transcript.test_text.audioscript`), `audioSrc` (from `transcript.test_text.audio_src`).
- Subtitle highlighting uses the `items` array within each sentence — each item has a `span` (text) and `type` ("word" or "" for spaces/punctuation).

## Series 21 Limitation

Academic 21's `audioscript` arrays are **empty** (the API returns no subtitle data). If you need subtitles for series 21, they must be scraped from the jumpinto website frontend or obtained with authentication.

## File Reference

- Frontend: `/sdcard/Download/IELTS buddy/01_Web_Pages_and_Code/JumpInto_IELTS_PRO_v3_Listening_103KB.html`
- Subtitle logic starts around line 1217 (`const sentences = safeGet(part, 'transcript.test_text.audioscript', [])`)
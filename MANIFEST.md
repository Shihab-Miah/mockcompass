# IELTS Listening Data — Complete Manifest

**Project:** Jumpinto IELTS Listening (Local Backup & Recovery)
**Location:** `/sdcard/Download/IELTS buddy/06_Question_Subtitle_JSON/`
**Date:** 2026-12-28
**Status:** ✅ Complete for Academic 01–21 (all data including answer keys recovered)

---

## Folder Structure

```
06_Question_Subtitle_JSON/
├── MANIFEST.md              # This file — read first
├── INDEX.json               # Machine-readable index of all series/tests/parts
├── audio_index.json         # Maps series/test/part → local audio file paths
├── docs/
│   ├── subtitle-sync.md     # How yellow-background subtitle syncing works
│   ├── answer-verification.md # How answer checking / verification works
│   └── api-endpoints.md     # API endpoints used to fetch data from jumpinto
├── images/
│   ├── a1/  a2/  a3/  a4/   # Question images (diagrams, maps, charts) by series
│   ├── a6/  a7/  a8/  a9/
│   ├── a11/ ... a20/        # (a5, a10, a17, a21 have no images)
│   └── ...                  # Image files are .jpg
├── series-1/  ...  series-21/
│   ├── test-01.json         # 4 parts per test
│   ├── test-02.json
│   ├── test-03.json
│   └── test-04.json
└── _archive/                # Old/duplicate files kept for reference
```

---

## Data Format (per JSON file)

Each `test-XX.json` is a JSON **list of 4 parts**:

```json
[
  {
    "part": 1,
    "transcript": {
      "test_text": {
        "audio_src": "/resource/exam/ielts/audio/a1/a1t1l1.mp3",
        "title": "Report of a Stolen Briefcase",
        "audioscript": [...],      // subtitle words with timestamps
        "audioscript_blocks": [...] // subtitle block groupings
      }
    },
    "questions": {
      "test_question": [           // list of question groups
        {
          "start": 1,
          "end": 6,
          "type": "input-table",
          "desc": {"constraint": "ONE WORD AND/OR A NUMBER"},
          "body": {...},           // question body (table, note, etc.)
          "body_smart": {...},     // word-level breakdown for highlighting
          "title": {...}           // section title
        }
      ]
    },
    "answer_key": [                // answer key (may be empty if auth required)
      {"question_id": "1", "correct_answer": "A", "user_answer": "", "judgement": false}
    ]
  },
  ... parts 2, 3, 4
]
```

**Series range:** 1–21 (Academic IELTS)
**Tests per series:** 4 (test-01 to test-04)
**Parts per test:** 4 (listening parts 1–4)
**Total parts:** 324
**Total question groups:** ~669

---

## Where the Data Came From

| Series | Source | Method |
|--------|--------|--------|
| 1–20 | `https://github.com/Serial24/ielts-listening-data` | Downloaded from backup repo |
| 21 | `https://www.jumpinto.com/api/v1/assessment/ielts/practice/question/get-test-question` | Fetched via API using endpoints found in senior dev's PDF (`JUMPINTO_Data_transfer pdf by senior developer.pdf`) |
| Images | `https://github.com/Serial24/ielts-images` | Downloaded 48 question images |

---

## Audio Files

**Location:** `/sdcard/Download/IELTS buddy/03_Listening_Audio_MP3/Academic_IELTS_01/` through `Academic_IELTS_21/`
**Naming:** `Academic IELTS XX - Test Y - Part Z.mp3`
**Total:** 336 MP3 files (21 series × 4 tests × 4 parts)
**URL pattern:** `https://oss.jumpinto.com/resource/exam/ielts/audio/aXX/aXXtYlZ.mp3`

Each JSON's `transcript.test_text.audio_src` references the corresponding audio file (e.g., `/resource/exam/ielts/audio/a21/a21t1l1.mp3`).

---

## ⚠️ What's Missing / Needs Auth

| Item | Status | Notes |
|------|--------|-------|
| Answer keys — Series 21 | ✅ Recovered | All 160 answer keys (4 tests × 40 questions) extracted from jumpinto score pages and saved in JSON files. |
| Subtitles/audioscript — Series 21 | ❌ Empty | API returns empty `audioscript` array. Series 1–20 have full subtitles. Series 21 subtitles not exposed via question API. |
| Answer verification API | ⚠️ Blocked | `submit-answer-by-task` endpoint returns 401 without auth. Answer keys were recovered directly from jumpinto score pages instead. |
| Reading answer keys — Series 21 | ✅ Recovered | All 160 Reading answer keys also captured from score pages. |
| Speaking / Writing | ❓ Not checked | Only Listening and Reading answer keys were recovered. |

---

## How to Use This Data (for Next AI Agent)

1. **Load a test:** `series-XX/test-YY.json` → array of 4 parts
2. **Get audio for part N:** Read `transcript.test_text.audio_src` → map to `Academic_IELTS_XX/` folder
3. **Get questions for part N:** Read `questions.test_question` array
4. **Get answers for part N:** Read `answer_key` array (complete for all series 1–21)
5. **Get images:** Check `images/aXX/` folder for series XX (if images exist for that part)
6. **Subtitle sync:** See `docs/subtitle-sync.md`

---

## API Endpoints (from Senior Dev's PDF)

```
Question:   GET  /api/v1/assessment/ielts/practice/question/get-test-question?series_type=academic&series_id=21&test_id=1&test_part=listening&task_part=1
Answer:     POST /api/v1/assessment/ielts/practice/comprehension/submit-answer-by-task (requires auth)
```

The question endpoint works without auth (returns `code: 2000`). The answer endpoint requires authentication.

---

## How This Was Recovered

1. Academic 01–20 audio was already on the drive (missing only Academic 21).
2. Academic 21 audio (16 files) downloaded from `oss.jumpinto.com`.
3. Academic 01–20 question/subtitle JSONs downloaded from `Serial24/ielts-listening-data` GitHub repo.
4. Academic 21 questions fetched via jumpinto API using endpoints from `JUMPINTO_Data_transfer pdf by senior developer.pdf`.
5. 48 question images downloaded from `Serial24/ielts-images` GitHub repo.
6. All series-21 JSONs normalized to match series 1–20 format.
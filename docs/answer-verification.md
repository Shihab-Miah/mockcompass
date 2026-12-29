# Answer Verification — How Checking Works

## Data Source

Each part's `answer_key` array contains answer objects:

```json
[
  {"question_id": "1", "judgement": false, "correct_answer": "A", "user_answer": ""},
  {"question_id": "2", "judgement": false, "correct_answer": "C", "user_answer": null},
  ...
]
```

## Fields

| Field | Type | Description |
|-------|------|-------------|
| `question_id` | string | Unique question identifier |
| `correct_answer` | string | The correct answer from jumpinto |
| `user_answer` | string/null | The student's submitted answer |
| `judgement` | boolean | Whether the answer was marked correct (true/false) |

## Verification API (Requires Auth)

```
POST /api/v1/assessment/ielts/practice/comprehension/submit-answer-by-task
?series_type=academic&series_id=21&test_id=1&test_part=listening&task_part=1
Body: {"1": ""}  // question_id → user_answer mapping
```

- Returns `401 Not authenticated` without login credentials.
- The senior dev's sniffer script calls this after fetching questions, using an empty answer `{"1": ""}` to trigger the server to return the correct answers in the response.

## Series 21 Limitation

Academic 21's `answer_key` arrays are **empty** (`[]`) because the answer API requires authentication. To populate them, you need jumpinto login credentials or session cookies.

## Manual Verification

Without auth, you can:
1. Read `questions.test_question` for the question content and constraints (e.g., "ONE WORD ONLY", "ONE WORD AND/OR A NUMBER").
2. Compare student answers manually against `correct_answer` if you obtain it from another source.

## File Reference

- Frontend answer-checking logic: `JumpInto_IELTS_PRO_v3_Listening_103KB.html` (around line 1540-1600)
- API endpoint discovered in: `JUMPINTO_Data_transfer pdf by senior developer.pdf`
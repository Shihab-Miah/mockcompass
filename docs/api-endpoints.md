# API Endpoints (Jumpinto Backend)

## Discovered From

`JUMPINTO_Data_transfer pdf by senior developer.pdf` — contains a JavaScript "Listening Data Sniffer" script with the exact API endpoints.

## Endpoints

### 1. Get Test Questions (No Auth Required)

```
GET https://www.jumpinto.com/api/v1/assessment/ielts/practice/question/get-test-question
  ?series_type=academic
  &series_id=21
  &test_id=1
  &test_part=listening
  &task_part=1
```

**Response:**
```json
{
  "code": 2000,
  "message": "OK",
  "data": {
    "test_question": [
      {
        "start": 1,
        "end": 6,
        "type": "input-table",
        "desc": {"constraint": "ONE WORD AND/OR A NUMBER"},
        "body": {...},
        "body_smart": {...},
        "title": {...}
      }
    ]
  }
}
```

**Parameters:**
- `series_type`: "academic" or "general-training"
- `series_id`: 1–21 (academic series number)
- `test_id`: 1–4 (test number within series)
- `test_part`: "listening" (or "reading", etc.)
- `task_part`: 1–4 (part within the test)

### 2. Submit Answer / Get Answer Key (Auth Required)

```
POST https://www.jumpinto.com/api/v1/assessment/ielts/practice/comprehension/submit-answer-by-task
  ?series_type=academic
  &series_id=21
  &test_id=1
  &test_part=listening
  &task_part=1
  &user_answer={"1":""}
```

**Response:** `401 Not authenticated` without valid session/cookies.

## Audio Files (No Auth Required)

```
https://oss.jumpinto.com/resource/exam/ielts/audio/aXX/aXXtYlZ.mp3
```

- `XX` = series number (01–21)
- `Y` = test number (1–4)
- `Z` = part number (1–4)

## Question Images (No Auth Required)

```
https://raw.githubusercontent.com/Serial24/ielts-images/main/resource/exam/ielts/image/aXX/aXXtYlZ.jpg
```

## Backup Data Repo (No Auth Required)

```
https://raw.githubusercontent.com/Serial24/ielts-listening-data/main/series-XX/test-0Y.json
```

- Only covers series 1–20. Series 21 is NOT in this repo.

## Rate Limiting

The sniffer script uses delays between requests:
- 10 seconds after loading the iframe page
- 1.5 seconds between part requests
- 2 seconds between parts
- 7 seconds between tests

Respect these delays if re-fetching data to avoid being rate-limited or blocked.
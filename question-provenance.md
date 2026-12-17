# Question provenance and review rules

## Separate collections

- `original-practice`: question authored for TNPSC Prep; display as **Original practice question**. Never attach a past year or claim it appeared in an examination.
- `verified-previous-year`: faithful transcription from an identifiable TNPSC paper; display year, paper/subject, question number and key status. If any of these cannot be established, do not classify the item as a verified PYQ.

The stores, filters and result summaries must preserve that distinction. A question rewritten from a past-paper idea is an original question unless it is explicitly a verbatim/faithful transcription and source-checked.

## Required item fields

```json
{
  "id": "orig-gs-u1-000001",
  "kind": "original-practice",
  "subjectId": "general-studies",
  "unitId": "gs-unit-1",
  "topicId": "GS-U1-01",
  "subtopicId": "GS-U1-01-a",
  "prompt": { "ta": "தமிழ் வினா", "en": "English question" },
  "options": [
    { "id": "A", "text": { "ta": "விருப்பம் அ", "en": "Option A" } },
    { "id": "B", "text": { "ta": "விருப்பம் ஆ", "en": "Option B" } },
    { "id": "C", "text": { "ta": "விருப்பம் இ", "en": "Option C" } },
    { "id": "D", "text": { "ta": "விருப்பம் ஈ", "en": "Option D" } }
  ],
  "correctOptionId": "A",
  "explanation": { "ta": "விடைக்கான விளக்கம்", "en": "Answer explanation" },
  "difficulty": "easy",
  "references": [],
  "review": { "status": "draft", "reviewer": null, "reviewedAt": null }
}
```

For `verified-previous-year`, `references` must include issuing body, exact exam name, year/date, paper and question number, official question-paper URL/page and official final-answer-key URL/status. Preserve original language and exact wording; record a translation separately and label it as a translation. Verify the answer against the final key, not an unofficial coaching key. Keep errata/challenges and ambiguity in a note rather than silently changing the official key.

## Review gates

1. Confirm syllabus ID and source reference.
2. Confirm exactly four plausible options and one keyed answer (unless the source examination itself differs, which must be explicit).
3. Subject reviewer checks factual/mathematical answer, Tamil language and bilingual meaning.
4. For numerical aptitude, explanation shows reproducible steps and units.
5. For current affairs, include event date and a reputable primary reference; set a review/expiry date.
6. Only reviewed, traceable items can appear in published sets. Draft and rejected items are excluded from totals.

## Current app data note (2026-12-10)

The application’s current question records use compact fields (`id`, `kind`, `subjectId`, `unitId`, `topicId`, `q`, `o`, `a`, `exp`) rather than the illustrative nested schema above. General Studies and Aptitude English translations are stored separately in `data/translations-en.json` and joined by question ID at load time. The English alternatives must preserve option order and the source answer index. These practice items are original, not verified previous-year questions; factual and language review remains a separate quality gate.
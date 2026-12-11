# Project architecture and implementation plan

## Scope of this planning pass

Planning only. Keep `index.html`, `styles.css`, and `app.js` as the Phase 1 UI baseline. Do not add lessons, tests, authentication, backend, or question content in this pass. The current dashboard's three subject cards are broad groupings corresponding to the official exam's Tamil, General Studies, and Aptitude parts. The syllabus data should become the source of truth for detailed navigation, not be hard-coded into the UI.

## Proposed structure

```text
/
  index.html                 Phase 1 shell; preserve
  styles.css                 Phase 1 styling; preserve
  app.js                     Phase 1 interactions; preserve
  offline.html               Friendly offline fallback (Phase 7)
  manifest.json              PWA identity, display, theme and icon declarations (Phase 7)
  service-worker.js          versioned shell and visited-content cache (Phase 7)
  icons/
    icon-192.png              install icon (Phase 7)
    icon-512.png              install/splash icon (Phase 7)
  data/
    syllabus.en.json         normalized syllabus hierarchy and English labels
    syllabus.ta.json         reviewed Tamil labels keyed by stable syllabus IDs
    questions/
      original/              independently authored and reviewed practice items
      previous-year/         only source-verifiable past-paper items
    lessons/                 reviewed bilingual lesson payloads (Phase 3)
  src/
    app/                     routing, initialization, feature flags
    features/                welcome, dashboard, learn, practice, mock, performance,
                             bookmarks, mistake book, profile
    components/              navigation, cards, progress, dialogs, notices
    storage/                  IndexedDB schema, migrations, repositories
    services/                 syllabus, questions, attempts, reminders
    i18n/                     interface strings and locale selection
    styles/                   optional component CSS after Phase 1 review
  docs/
    syllabus-checklist.md
    project-architecture.md
    question-provenance.md
    official-general-english-pending.md
    source-verification.md
```

Use only HTML5, CSS3, browser JavaScript (ES6+) and JSON for the app. Do not add PHP, MySQL, Node.js, Express, a backend server, framework, paid API or unnecessary package dependency. Static JSON is the content source. Keep UI language strings separate from syllabus content. Render syllabus routes from data IDs. Use relative URLs for scripts, styles, data, manifest, icons and cache entries so the app works at both the domain root and a GitHub Pages project subfolder. Keep the existing home dashboard entry point and treat every non-built section as clearly marked upcoming UI until its phase starts.

## PWA and hosting plan

- `manifest.json`: TNPSC Prep name/short name, standalone display, start URL using a relative path, theme/background colors, and 192x192 plus 512x512 PNG icons.
- `service-worker.js`: versioned app-shell caching, friendly `offline.html` navigation fallback, caching of content a user has visited or explicitly saved, cache cleanup and update notification/refresh flow. Do not claim a lesson/question is offline-ready before it has been cached successfully.
- `offline.html`: concise offline state with a retry action and link back to cached home content.
- Hosting: develop in VS Code, track changes with Git and GitHub, deploy as static assets through GitHub Pages. Keep all paths relative and verify service-worker scope under the repository subpath; do not assume root deployment.
- Install target: Android Chromium browsers and Windows desktop Chromium/Edge. Test actual install prompt/installation and launch behavior on both; a manifest alone is not proof of installability.

## Storage boundaries

- IndexedDB: local guest profile, topic progress, revision dates, bookmarks, attempts, wrong-answer records and larger question/lesson datasets.
- LocalStorage: theme, interface language, welcome dismissal and small non-sensitive preferences only.
- No password-based local login. If an account UI later appears before a backend exists, label it as a preview; never imply authentication or cross-device sync.
- Store a schema version and use explicit upgrade/migration functions. Do not erase user progress during a content update.
- Offline cache contains versioned app shell and explicitly selected/cached content. It must not claim all content is available offline until tested.
- Guest entry is available without registration. Login and registration remain clearly labeled UI placeholders; no passwords are stored and no frontend-only flow is presented as authentication.
- Interface includes Tamil/English selection, light/dark themes, responsive desktop sidebar and mobile bottom navigation. Keep controls keyboard-accessible and readable at mobile/tablet/desktop sizes.

## JSON hierarchy and stable keys

`subjectId -> unitId -> topicId -> subtopicId`; use only the stable subject IDs `TAMIL`, `GENERAL_STUDIES`, and `APTITUDE_MENTAL_ABILITY`. Every leaf uses the same stable `syllabusItemId` in checklist, lesson, progress and question references. Source page/annexure and verification status travel with the item. Tamil and English titles are separate `en` and `ta` fields keyed by stable ID, never paired by array position. Notification 11/2026 English PDF confirms Part A Tamil, Part B General Studies, and Part C Aptitude; store source status and checked reference with the syllabus.

```json
{
  "schemaVersion": 1,
  "exam": {
    "id": "tnpsc-ccse-iv-2027",
    "notification": "11/2026",
    "sourceStatus": "verified",
    "partLabelStatus": "verified",
    "scheme": { "questions": 200, "marks": 300, "durationMinutes": 180 }
  },
  "subjects": [{
    "id": "TAMIL",
    "order": 1,
    "name": { "en": "Tamil Eligibility-cum-Scoring Test", "ta": "Tamil title in Tamil script" },
    "questionCount": 100,
    "units": [{
      "id": "tamil-unit-1",
      "title": { "en": "Grammar", "ta": "இலக்கணம்" },
      "questionCount": 25,
      "source": { "document": "Notification 11/2026, Annexure III", "page": 67, "status": "pending-2026-compare" },
      "items": [{
        "id": "TA-U1-01",
        "type": "topic",
        "title": { "en": "Split and join words", "ta": "பிரித்து எழுதுதல், சேர்த்து எழுதுதல்" },
        "lessonStatus": "todo",
        "practiceStatus": "todo",
        "revisionStatus": "todo",
        "source": { "document": "Notification 11/2026, Annexure III", "page": 67, "status": "pending-2026-compare" }
      }]
    }]
  }]
}
```

## Question provenance model

Use separate stores and separate UI filters for `original-practice` and `verified-previous-year`. Required provenance details and review gates are in `question-provenance.md`. Never populate the previous-year store from recollection or generated content.

## Phases and acceptance gates

1. Phase 1, existing UI — retain the welcome/dashboard; review and test the current UI before changing it.
2. Phase 2 — finish official Notification 11/2026 Annexure III verification, resolve part labels, create the verified bilingual syllabus tree, route through each item and audit source/page references.
3. Phase 3 — reviewed complete bilingual notes/examples, topic progress and revision markers.
4. Phase 4 — JSON question-bank model, practice modes and authored/reviewed questions with answers/explanations; keep verified previous-year questions separate.
5. Phase 5 — daily/topic/subject tests and full 200-question / 300-mark / 180-minute exam mode, timer, navigation, review marking, results and scoring rules as verified from Notification 11/2026.
6. Phase 6 — progress reports, bookmarks, mistake review and locally saved revision reminders.
7. Phase 7 — manifest, icons, install behavior, offline page, service-worker updates and cached visited/saved content.
8. Phase 8 — GitHub Pages subpath deployment, keyboard/accessibility, viewport, IndexedDB migration, data integrity, install/offline, scoring/timer and browser-console checks.

Each phase gets a written acceptance checklist and is tested before moving to the next phase. Test coverage includes relevant manual UI/storage/PWA checks and any small static validation needed for the deliverable; do not add a test framework or build step without a project need. Do not describe sample/provisional counts as complete coverage.

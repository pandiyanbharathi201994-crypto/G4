# Official source verification and coverage audit

> **Correction:** The official 2026 English notification and Annexure III were later accessible and have now been checked. The dated update at the end of this document supersedes the earlier statements below that the English PDF was inaccessible, the part labels were unresolved, or the Annexure III could not be read.

Checked: 2026-10-30 (client date shown for this task).

## Sources checked

1. **Official 2026 notification index:** [TNPSC application portal notifications](https://apply.tnpscexams.in/notification?app_id=UElZMDAwMDAwMQa) lists Combined Civil Services Examination IV, Notification 11/2026, dated 06.10.2026, with written exam on 10.01.2027. Status: official listing verified.
2. **Official 2026 Tamil notification PDF:** [CCSE Group IV Tamil 2026 PDF](https://d1cmkr5tdoeyjk.cloudfront.net/tnpsc/PIY0000001/notification/CCSE_Group_IV_Tamil_2026.pdf), 92 PDF pages, notification date 06.10.2026. Retrieved and inspected. The scheme is printed page 23 (PDF page 23; zero-based page index 22), clauses 6.1–6.3. Annexure III begins at printed page 67 (PDF page 67) and runs through printed page 71 (PDF page 71); the search extraction exposes the Annexure III marker but not readable syllabus text on these image-only pages. Therefore the individual syllabus rows below are **not** marked verified against 2026.
3. **Official 2026 English notification PDF:** linked from the same official notification listing at [CCSE Group IV English 2026 PDF](https://d1cmkr5tdoeyjk.cloudfront.net/tnpsc/PIY0000001/notification/CCSE+_Group_IV_English_2026.pdf). Fetch returned 403 in this environment. Alternative case/path variants on tnpsc.gov.in were also inaccessible.
4. **Official addenda check:** searched TNPSC's notification listing and official-domain indexed results for Notification 11/2026 addenda/corrigenda on 30.10.2026. No related addendum surfaced. This does not establish that none exists; confirm against the live TNPSC addenda/corrigenda section before freezing content.
5. **Older official reference only:** [Group IV Code 496 syllabus PDF](https://www.tnpsc.gov.in/static_pdf/syllabus/496_Group%20IV%20Syllabus.pdf), dated 12.12.2024, pages 1–4 of syllabus content (within an 8-page PDF). It remains a comparison source, not authority for the 2027 examination.

## What was verified directly from Notification 11/2026

- Scheme table at printed page 23 / PDF page 23: one OMR examination, 200 questions, 300 marks, three hours; row counts and marks are 100/150 for Tamil, 75 and 25 for General Studies and Aptitude, with 150 marks shared by Parts B and C; minimum qualifying marks 90 overall.
- Clause 6.1 at printed page 23 / PDF page 23: Parts B and C are evaluated only after 40% (60 marks) in Part A.
- Clause 6.2 at printed page 23 / PDF page 23: a General English (SSLC) route is present for the specified differently abled candidates who studied English only; the clause states 40% (60 marks) qualifying threshold. The Tamil PDF text extraction loses parts of the eligibility wording and no-translation detail; verify those exact terms against a readable rendering of the clause before publishing them.
- Clause 6.3 at printed page 23 / PDF page 23 refers to Annexure III as the syllabus source. Exact Part A/B/C labels and full wording could not be recovered from the Tamil PDF's extracted table labels in this environment; cross-check the rendered page/English PDF. The user-specified mapping is the recommended mapping, but is not marked as directly text-verified here.
- Annexure III marker at printed page 67 / PDF page 67. Its syllabus pages are not text-readable in the web extraction; no individual unit/subtopic has yet passed 2026 source verification.

### Checklist inventory (not verified counts)

The current 2024-based checklist contains 15 provisional unit groups and 93 checklist rows: 34 Tamil, 43 General Studies, and 16 Aptitude/Reasoning. Some rows combine several clauses/examples, so 93 is **not** a count of distinct official topics or subtopics. Verified 2026 unit/topic/subtopic totals remain unknown until Annexure III is readable and every element is decomposed. No checklist topic row is verified against 2026.

## Differences and comparison status versus Code 496 (2024)

- **Authority/version:** Notification 11/2026 is the applicable examination notice; Code 496 dated 12.12.2024 is retained only as a comparison aid.
- **Scheme/source location:** the 2026 notice places its scheme in clause 6 on printed page 23 and points to Annexure III at clause 6.3. The checklist was previously built from the separate Code 496 syllabus PDF.
- **Part labels:** Code 496's syllabus headings label General Studies as Part A, Aptitude as Part B and Tamil as Part C, while its scheme and older notification conventions identify Tamil as the qualifying component. The 2026 page 23 table labels were omitted by extraction, so whether/how 2026 resolves that discrepancy is still pending rendered-page review.
- **Syllabus content differences:** none can be confirmed or ruled out. The 2026 Annexure III pages were retrieved but their text was not available to compare line-by-line. Do not describe the 2024 topics as carried forward unchanged.
- **General English:** the 2026 clause 6.2 includes a General English SSLC alternative; exact eligibility wording and translation conditions still need a readable rendering. The Code 496 English unit list is not yet confirmed for 2026.

## Existing Phase 1 subject structure comparison

| Existing UI card in `index.html` | Official semantic grouping | Assessment |
|---|---|---|
| Tamil Eligibility-cum-Scoring | Tamil Eligibility-cum-Scoring Test — 100 questions | Subject grouping correct; no units/subtopics are currently navigable or tracked. |
| General Studies | General Studies — 75 questions, six units | Subject grouping correct; no units/subtopics are currently navigable or tracked. |
| Aptitude & Mental Ability | Aptitude and Mental Ability — 25 questions, two units | Subject grouping correct; no units/subtopics are currently navigable or tracked. |

The dashboard has no fourth core subject that conflicts with the three core semantic groups. General English is a conditional alternative for the candidate group described in clause 6.2, not a fourth general subject card.

## Missing topics and required corrections

- **Missing from current application data/UI:** all official unit and subtopic nodes, Tamil/English subtopic names, source references, lesson/practice/revision statuses, and conditional English alternative. Current subject cards only name broad categories and show illustrative percentages; these percentages must not be presented as syllabus coverage.
- **No known absent core subject card:** all three core subject groups appear in Phase 1. The detailed checklist is not implemented in UI or data yet.
- **Direct 2026 correction:** the 2026 notification, not the 2024 Code 496 PDF, is the governing source. The official 2026 notification's clause 6.2 confirms the General English alternative is retained; the precise English-only qualification wording and no-translation condition need legible page review.
- **Part labels:** the 2024 Code 496 syllabus body headings conflict with its own exam scheme. Notification 11/2026 scheme table is at printed page 23, but the table labels were omitted from extracted text. Use semantic subject IDs now; confirm exact Part labels from the rendered page / English notice before exposing labels.
- **2027 syllabus currency:** compare every checklist leaf with Notification 11/2026 Annexure III, printed pages 67–71 / PDF pages 67–71, and official addenda. The current extraction does not make those pages readable.
- **Translation review:** Tamil display labels in the checklist are normalized/transliterated from the official Tamil text and/or translated for planning. Proofread them against rendered official PDF text and a Tamil subject reviewer before release; OCR/extracted PDF text has encoding and spellings defects.
- **Question content:** no previous-year questions have been sourced or entered. Before a PYQ label is used, archive the official paper and final answer key plus exact year/question reference. Original practice must remain a separate collection.

## Coverage claim

This is a detailed transcription of the published 2024 Code 496 syllabus and a partial verification against Notification 11/2026. Scheme values and part-level subject counts were checked at printed page 23, clauses 6.1–6.3. The full syllabus content in Annexure III remains unreadable in this extraction, so **no individual topic or subtopic is marked verified against 2026 and no 100% coverage claim is justified**. Complete a rendered-page comparison, verify addenda, proofread Tamil labels, then record source page and reviewer sign-off for every checklist leaf.

## Official syllabus verification update (2026-12-09)

- The official English Notification 11/2026 PDF was accessible and its Annexure III was readable. It explicitly identifies syllabus Code 496. It confirms Part A Tamil Eligibility-cum-Scoring Test (100 questions), Part B General Studies (75), and Part C Aptitude and Mental Ability (25).
- The detailed Annexure III unit headings and allocations match the existing Code 496 syllabus structure: Tamil 7 units, General Studies 6 units, and Aptitude/Reasoning 2 units. The app data has these official topics plus four clearly marked extra-practice aptitude items; those four must remain outside official coverage and full-exam selection.
- Notification 11/2026 states that Part B and Part C are evaluated only when Part A reaches 60/150; ranking uses total marks. Part A questions are Tamil-only; Parts B and C are bilingual Tamil and English.
- Official addenda/amendment checked: 11A/2026 (29.10.2026), age-limit amendment (04.11.2026), 11B/2026 (04.11.2026), and 11C/2026 (23.11.2026). These do not change Annexure III; 11C concerns exemption from the Computer on Office Automation certificate for specified computer-related qualifications.
- Sources: [Notification 11/2026 English PDF](https://tnpsc.gov.in/document/english/group_english.pdf), [TNPSC Group IV Exam Dashboard](https://www.tnpsc.gov.in/web/examdashboard/index.aspx?notid=7a880763-80dc-4c3a-bbbe-81b6a3a75a87), [Addendum 11C/2026](https://www.tnpsc.gov.in/Document/english/Group%20IV%20Addendum%2011C.pdf).
- Note: the source verification above covers the official syllabus and exam scheme. It does not certify the factual accuracy, bilingual parity, or reviewer approval of every lesson and original practice question.

## App data coverage update

- The app data contains 93 official syllabus topics (34 Tamil, 43 General Studies, 16 Aptitude), plus four clearly marked aptitude extensions outside official coverage. Each official topic now has at least one lesson entry and at least one original-practice question reference.
- The question bank now contains 209 original practice questions: 100 Tamil, 80 General Studies, and 29 Aptitude. Full mock selection filters out the four extra-practice topics and has enough official questions for the 100/75/25 scheme.
- Structural checks passed for unique question IDs, four options, answer indexes, topic references, and official-topic question coverage. This is a data-integrity check; it is not expert review of factual accuracy, Tamil language, explanations, or translation parity.
## Bilingual practice update (2026-12-10)

- General Studies (80 questions) and Aptitude and Mental Ability (29 questions) now have English prompt, option, and explanation fields loaded through `data/translations-en.json`; Tamil remains the source-language display.
- The app’s language toggle applies those fields in practice and mock sessions. A browser check exercised English Part B and Part C questions and choices.
- These 109 English fields are editorial translations of original practice content. They are not previous-year questions and have not received an independent subject-expert review. Structural and answer-index checks passed; this is not certification of every source fact or translation nuance.
- The General English route and its 100 original practice questions are separate from the three core question banks. The Notification 11/2026 clause 6.2 / Annexure III Unit VI Translation wording conflict remains documented and unresolved.
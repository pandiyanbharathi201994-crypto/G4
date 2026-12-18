import { saveState, touchActiveDate } from './storage.js';

function esc(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function formatClock(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return [h, m, sec].map(v => String(v).padStart(2, '0')).join(':');
}

const SUBJECT_NAMES = {
  TAMIL: 'தமிழ் (பகுதி A)',
  GENERAL_STUDIES: 'பொது அறிவு (பகுதி B)',
  APTITUDE_MENTAL_ABILITY: 'திறனறிவு (பகுதி C)',
  GENERAL_ENGLISH: 'General English (Part A alternative)'
};

export function createTestController({ data, state, toast, onStateChange, getLang = () => 'ta' }) {
  let activeSession = null;
  let timerId = null;

  function stopTimer() {
    if (timerId !== null) {
      clearInterval(timerId);
      timerId = null;
    }
  }

  function officialQuestions(subjectId) {
    return data.questionsBySubject[subjectId].filter(q => data.topicMap.get(q.topicId)?.officialSyllabus !== false);
  }

  function questionText(q) {
    return getLang() === 'en' ? (q.en || q.q) : (q.ta || q.q);
  }

  function optionText(q, index) {
    return getLang() === 'en' ? (q.optionsEn?.[index] || q.o[index]) : (q.optionsTa?.[index] || q.o[index]);
  }

  function explanationText(q) {
    return getLang() === 'en' ? (q.expEn || q.exp) : (q.expTa || q.exp);
  }

  function buildDailyQuestions() {
    const ta = shuffle(officialQuestions('TAMIL')).slice(0, 10);
    const gs = shuffle(officialQuestions('GENERAL_STUDIES')).slice(0, 7);
    const am = shuffle(officialQuestions('APTITUDE_MENTAL_ABILITY')).slice(0, 3);
    return [...ta, ...gs, ...am];
  }

  function buildMockQuestions(qualifyingSubjectId = 'TAMIL') {
    // Part A is Tamil for the standard route, or General English for eligible candidates.
    const partA = shuffle(officialQuestions(qualifyingSubjectId)).slice(0, 100);
    const gs = shuffle(officialQuestions('GENERAL_STUDIES')).slice(0, 75);
    const am = shuffle(officialQuestions('APTITUDE_MENTAL_ABILITY')).slice(0, 25);
    return [...partA, ...gs, ...am];
  }

  async function persistMockIfNeeded() {
    if (!activeSession || activeSession.mode !== 'mock' || activeSession.submitted) return;
    state.activeMock = {
      questionIds: activeSession.questions.map(q => q.id),
      qualifyingSubjectId: activeSession.qualifyingSubjectId,
      answers: activeSession.answers,
      marked: [...activeSession.marked],
      currentIndex: activeSession.currentIndex,
      remainingSec: activeSession.remainingSec,
      startedAt: activeSession.startedAt
    };
    await saveState(state);
  }

  function startSession({ mode, title, questions, durationSec, instantFeedback = false, isMistakeMode = false, resumeData = null, qualifyingSubjectId = 'TAMIL' }) {
    stopTimer();
    if (!questions.length) {
      toast('தேர்ந்தெடுத்த பிரிவில் வினாக்கள் இல்லை.');
      return;
    }
    activeSession = {
      mode,
      title,
      questions,
      qualifyingSubjectId,
      answers: resumeData ? { ...resumeData.answers } : {},
      marked: new Set(resumeData ? resumeData.marked : []),
      currentIndex: resumeData ? Math.min(resumeData.currentIndex || 0, questions.length - 1) : 0,
      durationSec,
      remainingSec: resumeData && typeof resumeData.remainingSec === 'number' ? resumeData.remainingSec : durationSec,
      instantFeedback,
      isMistakeMode,
      submitted: false,
      reviewFilter: 'all',
      startedAt: resumeData ? resumeData.startedAt : Date.now(),
      result: null
    };
    render();
  }

  function resumeMock() {
    const saved = state.activeMock;
    if (!saved || !Array.isArray(saved.questionIds)) return;
    const questions = saved.questionIds.map(id => data.questionMap.get(id)).filter(Boolean);
    if (!questions.length) return;
    startSession({
      mode: 'mock',
      title: saved.qualifyingSubjectId === 'GENERAL_ENGLISH' ? 'முழு Group 4 மாதிரித் தேர்வு (General English route)' : 'முழு Group 4 மாதிரித் தேர்வு (தமிழ் வழி)',
      questions,
      durationSec: 180 * 60,
      instantFeedback: false,
      qualifyingSubjectId: saved.qualifyingSubjectId || 'TAMIL',
      resumeData: saved
    });
  }

  async function finalizeSession(container) {
    if (!activeSession || activeSession.submitted) return;
    stopTimer();
    activeSession.submitted = true;

    const qs = activeSession.questions;
    let correct = 0;
    const bySubject = {
      TAMIL: { correct: 0, total: 0 },
      GENERAL_STUDIES: { correct: 0, total: 0 },
      APTITUDE_MENTAL_ABILITY: { correct: 0, total: 0 },
      GENERAL_ENGLISH: { correct: 0, total: 0 }
    };

    qs.forEach((q, idx) => {
      const sub = bySubject[q.subjectId] || (bySubject[q.subjectId] = { correct: 0, total: 0 });
      sub.total++;
      const chosen = activeSession.answers[idx];
      if (chosen === q.a) {
        correct++;
        sub.correct++;
        if (activeSession.isMistakeMode && state.mistakes[q.id]) {
          delete state.mistakes[q.id];
        }
      } else {
        const prev = state.mistakes[q.id] || { count: 0 };
        state.mistakes[q.id] = {
          count: prev.count + 1,
          lastWrongAt: new Date().toISOString()
        };
      }
    });

    const marks = Number((correct * 1.5).toFixed(1));
    const maxMarks = Number((qs.length * 1.5).toFixed(1));
    const tamilMarks = Number((bySubject.TAMIL.correct * 1.5).toFixed(1));
    const tamilMaxMarks = Number((bySubject.TAMIL.total * 1.5).toFixed(1));
    const qualifyingSubjectId = activeSession.qualifyingSubjectId || 'TAMIL';
    const qualifyingPart = bySubject[qualifyingSubjectId] || { correct: 0, total: 0 };
    const qualifyingMarks = Number((qualifyingPart.correct * 1.5).toFixed(1));
    const qualifyingMaxMarks = Number((qualifyingPart.total * 1.5).toFixed(1));
    const hasFullQualifyingPart = activeSession.mode === 'mock' && qualifyingPart.total >= 100;
    const qualifyingPassed = hasFullQualifyingPart ? qualifyingMarks >= 60 : null;
    const tamilQualified = qualifyingSubjectId === 'TAMIL' ? qualifyingPassed : null;
    const elapsedSec = activeSession.durationSec > 0
      ? Math.max(1, activeSession.durationSec - activeSession.remainingSec)
      : Math.max(1, Math.round((Date.now() - activeSession.startedAt) / 1000));

    const attempt = {
      id: `att-${Date.now()}`,
      mode: activeSession.mode,
      title: activeSession.title,
      date: new Date().toISOString(),
      correct,
      total: qs.length,
      marks,
      maxMarks,
      tamilMarks,
      tamilMaxMarks,
      tamilQualified,
      qualifyingSubjectId,
      qualifyingMarks,
      qualifyingMaxMarks,
      qualifyingPassed,
      bySubject,
      durationSec: elapsedSec
    };

    activeSession.result = attempt;
    state.attempts.unshift(attempt);
    if (state.attempts.length > 60) state.attempts = state.attempts.slice(0, 60);
    if (activeSession.mode === 'mock') state.activeMock = null;
    touchActiveDate(state);
    await saveState(state);
    onStateChange();
    renderInto(container);
  }

  let mountNode = null;

  function render() {
    if (mountNode) renderInto(mountNode);
  }

  function renderLobby(container) {
    stopTimer();
    const mistakeCount = Object.keys(state.mistakes || {}).length;
    const hasSavedMock = Boolean(state.activeMock && state.activeMock.questionIds?.length);
    const unitsOptions = data.studySubjects.flatMap(s =>
      s.units.map(u => `<option value="${esc(u.id)}" data-sub="${esc(s.id)}">${esc(s.name.ta)} · ${esc(u.code)}: ${esc(u.title.ta)}</option>`)
    ).join('');

    container.innerHTML = `
      <div class="card">
        <div class="card-head">
          <div>
            <h2>தேர்வு மற்றும் பயிற்சி மையம்</h2>
            <p class="muted">அனைத்து வினாக்களும் பயிற்சிக்காக உருவாக்கப்பட்ட மாதிரி வினாக்கள் (Original practice items · விடை விளக்கத்துடன்).</p>
          </div>
          <span class="badge badge-blue">மொத்த வினா வங்கி: ${data.questions.length} வினாக்கள்</span>
        </div>

        <div class="grid-2">
          <div class="mode-card">
            <span class="badge badge-green">தினசரி பயிற்சி · 20 வினாக்கள்</span>
            <h3>இன்றைய கலப்புத் தேர்வு</h3>
            <p>தமிழ் (10) + பொது அறிவு (7) + திறனறிவு (3) எனத் தினசரி 20 நிமிட பயிற்சித் தேர்வு.</p>
            <div style="margin-top:auto;padding-top:8px;">
              <button class="btn btn-primary" id="startDailyBtn">தினசரி தேர்வு தொடங்கு →</button>
            </div>
          </div>

          <div class="mode-card">
            <span class="badge badge-amber">TNPSC முறை · 200 வினாக்கள் / 300 மதிப்பெண்</span>
            <h3>முழு Group 4 மாதிரித் தேர்வு</h3>
            <p>3 மணி நேரம் · 200 வினாக்கள் · Part A-ல் 60/150 தகுதி மதிப்பெண். English மாற்று வழி தகுதியுள்ள தேர்வர்களுக்கு மட்டும்.</p>
            <label class="mock-route-label"><span>Part A தேர்வு வழி</span><select class="select" id="mockRoute"><option value="TAMIL">Tamil Eligibility-cum-Scoring Test</option><option value="GENERAL_ENGLISH">General English (eligible candidates only)</option></select></label>
            <details class="notice english-route-note"><summary>General English route: eligibility and syllabus note</summary><p>Use this route only if you meet Notification 11/2026 clause 6.2. Annexure III lists Translation (5 questions), while clause 6.2 says there is no translation part. No official clarification was found; this mock follows Annexure III. <a href="https://tnpsc.gov.in/document/english/group_english.pdf" target="_blank" rel="noopener">Check the official notification</a>.</p></details>
            <div style="margin-top:auto;padding-top:8px;display:flex;gap:8px;flex-wrap:wrap;">
              ${hasSavedMock ? `<button class="btn btn-blue" id="resumeMockBtn">தொடர்ந்து எழுது (${Object.keys(state.activeMock.answers || {}).length}/${state.activeMock.questionIds.length})</button>` : ''}
              <button class="btn ${hasSavedMock ? 'btn-soft' : 'btn-blue'}" id="startMockBtn">${hasSavedMock ? 'புதிய 200-வினா தேர்வு' : '200-வினா தேர்வு தொடங்கு →'}</button>
            </div>
          </div>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-head">
            <h3>பாடம் / அலகு வாரியான பயிற்சி</h3>
          </div>
          <div style="display:grid;gap:11px;">
            <label>
              <small class="muted" style="display:block;margin-bottom:4px;">பிரிவு</small>
              <select class="select" id="pracSubject" style="width:100%;">
                <option value="ALL">அனைத்துப் பிரிவுகளும்</option>
                <option value="TAMIL">பகுதி A · பொது தமிழ் (100)</option>
                <option value="GENERAL_STUDIES">பகுதி B · பொது அறிவு (75)</option>
                <option value="APTITUDE_MENTAL_ABILITY">பகுதி C · திறனறிவு (25)</option>
                <option value="GENERAL_ENGLISH">General English · மாற்று வழி</option>
              </select>
            </label>
            <label>
              <small class="muted" style="display:block;margin-bottom:4px;">அலகு (Unit)</small>
              <select class="select" id="pracUnit" style="width:100%;">
                <option value="ALL">அனைத்து அலகுகளும்</option>
                ${unitsOptions}
              </select>
            </label>
            <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
              <label style="flex:1;min-width:130px;">
                <small class="muted" style="display:block;margin-bottom:4px;">வினா எண்ணிக்கை</small>
                <select class="select" id="pracCount" style="width:100%;">
                  <option value="10">10 வினாக்கள்</option>
                  <option value="15">15 வினாக்கள்</option>
                  <option value="25">25 வினாக்கள்</option>
                  <option value="50">50 வினாக்கள்</option>
                  <option value="999">கிடைக்கும் அனைத்தும்</option>
                </select>
              </label>
              <label style="display:flex;align-items:center;gap:8px;margin-top:18px;cursor:pointer;">
                <input type="checkbox" id="pracInstant" checked style="accent-color:var(--teal);width:17px;height:17px;">
                <span>உடனடி விடை விளக்கம்</span>
              </label>
            </div>
            <button class="btn btn-primary" id="startCustomBtn">பயிற்சி தொடங்கு</button>
          </div>
        </div>

        <div class="card">
          <div class="card-head">
            <h3>தவறுகள் தொகுப்பு (Mistake Book)</h3>
            <span class="badge ${mistakeCount ? 'badge-red' : 'badge-green'}">${mistakeCount} வினாக்கள்</span>
          </div>
          <p class="muted">நீங்கள் தேர்வுகளில் தவறாகப் பதிலளித்த கேள்விகள் தானாக இங்கே சேமிக்கப்படும். மறுதேர்வில் சரியாகப் பதிலளித்தால் பட்டியலிலிருந்து நீங்கும்.</p>
          <div style="margin-top:14px;display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-primary" id="startMistakeBtn" ${mistakeCount ? '' : 'disabled'}>தவறிய வினாக்களைப் பயிற்சி செய் (${mistakeCount})</button>
            ${mistakeCount ? '<button class="btn btn-soft" id="clearMistakeBtn">பட்டியலைக் காலி செய்</button>' : ''}
          </div>
        </div>
      </div>
    `;

    const subSel = container.querySelector('#pracSubject');
    const unitSel = container.querySelector('#pracUnit');
    subSel.addEventListener('change', () => {
      const sub = subSel.value;
      [...unitSel.options].forEach(opt => {
        if (opt.value === 'ALL') return;
        opt.hidden = sub !== 'ALL' && opt.dataset.sub !== sub;
      });
      unitSel.value = 'ALL';
    });

    container.querySelector('#startDailyBtn').addEventListener('click', () => {
      startSession({
        mode: 'daily',
        title: 'தினசரி கலப்புத் தேர்வு (20 வினாக்கள்)',
        questions: buildDailyQuestions(),
        durationSec: 20 * 60,
        instantFeedback: false
      });
    });

    container.querySelector('#startMockBtn').addEventListener('click', () => {
      if (hasSavedMock && !confirm('சேமித்த பழைய மாதிரித் தேர்வை அழித்துப் புதிய 200-வினா தேர்வு தொடங்கவா?')) return;
      state.activeMock = null;
      saveState(state);
      const route = container.querySelector('#mockRoute').value;
      const routeTitle = route === 'GENERAL_ENGLISH' ? 'General English route (தகுதியுள்ள தேர்வர்களுக்கு)' : 'Tamil route';
      startSession({
        mode: 'mock',
        title: `முழு Group 4 மாதிரித் தேர்வு · ${routeTitle}`,
        questions: buildMockQuestions(route),
        durationSec: 180 * 60,
        instantFeedback: false,
        qualifyingSubjectId: route
      });
    });

    container.querySelector('#resumeMockBtn')?.addEventListener('click', resumeMock);

    container.querySelector('#startCustomBtn').addEventListener('click', () => {
      const sub = subSel.value;
      const unit = unitSel.value;
      const count = Number(container.querySelector('#pracCount').value);
      const instant = container.querySelector('#pracInstant').checked;
      let pool = data.questions.filter(q => (sub === 'ALL' || q.subjectId === sub) && (unit === 'ALL' || q.unitId === unit));
      pool = shuffle(pool).slice(0, count);
      const unitObj = unit !== 'ALL' ? data.unitMap.get(unit) : null;
      const label = unitObj ? `${unitObj.code}: ${unitObj.title.ta}` : (SUBJECT_NAMES[sub] || 'கலப்புப் பயிற்சி');
      startSession({
        mode: 'practice',
        title: `${label} (${pool.length} வினாக்கள்)`,
        questions: pool,
        durationSec: 0,
        instantFeedback: instant
      });
    });

    container.querySelector('#startMistakeBtn')?.addEventListener('click', () => {
      const ids = Object.keys(state.mistakes || {});
      const pool = shuffle(ids.map(id => data.questionMap.get(id)).filter(Boolean));
      startSession({
        mode: 'mistakes',
        title: `தவறுகள் தொகுப்பு மறுபயிற்சி (${pool.length})`,
        questions: pool,
        durationSec: 0,
        instantFeedback: true,
        isMistakeMode: true
      });
    });

    container.querySelector('#clearMistakeBtn')?.addEventListener('click', async () => {
      if (!confirm('தவறுகள் தொகுப்பை முழுமையாக நீக்கவா?')) return;
      state.mistakes = {};
      await saveState(state);
      onStateChange();
      renderLobby(container);
      toast('தவறுகள் தொகுப்பு நீக்கப்பட்டது');
    });
  }

  function renderResult(container) {
    const r = activeSession.result;
    const pct = r.total ? Math.round((r.correct * 100) / r.total) : 0;
    const isMock = activeSession.mode === 'mock';
    const qualifyingSubjectId = r.qualifyingSubjectId || 'TAMIL';
    const qualifyingPassed = r.qualifyingPassed ?? r.tamilQualified;
    const qualifyingName = qualifyingSubjectId === 'GENERAL_ENGLISH' ? 'General English' : 'தமிழ் தகுதித் தேர்வு';

    let qualBanner = '';
    if (isMock && qualifyingPassed !== null) {
      qualBanner = qualifyingPassed
        ? `<div class="notice" style="background:#e8f7ef;border-color:#98dfb8;color:#0e5c34;"><strong>✅ ${qualifyingName} qualifying threshold reached.</strong> Part A: ${r.qualifyingMarks ?? r.tamilMarks} / ${r.qualifyingMaxMarks ?? r.tamilMaxMarks} marks (minimum 60/150). Parts B and C are eligible for evaluation.</div>`
        : `<div class="notice" style="background:#fdecec;border-color:#f5b7b4;color:#8e1e1b;"><strong>⚠️ ${qualifyingName} minimum not reached.</strong> Part A: ${r.qualifyingMarks ?? r.tamilMarks} / ${r.qualifyingMaxMarks ?? r.tamilMaxMarks}. Under Notification 11/2026 clause ${qualifyingSubjectId === 'GENERAL_ENGLISH' ? '6.2' : '6.1'}, Parts B and C are not evaluated for ranking; their answers remain available for practice review.</div>`;
    }

    const breakdownHtml = Object.entries(r.bySubject)
      .filter(([, v]) => v.total > 0)
      .map(([subId, v]) => {
        const subPct = Math.round((v.correct * 100) / v.total);
        const subMarks = Number((v.correct * 1.5).toFixed(1));
        const subMax = Number((v.total * 1.5).toFixed(1));
        return `
          <div class="stat-tile">
            <small>${esc(SUBJECT_NAMES[subId] || subId)}</small>
            <strong>${v.correct} / ${v.total}</strong>
            <span class="sub">${subMarks} / ${subMax} மதிப்பெண் (${subPct}%)</span>
          </div>
        `;
      }).join('');

    const filter = activeSession.reviewFilter || 'all';
    const reviewItems = activeSession.questions.map((q, idx) => {
      const chosen = activeSession.answers[idx];
      const status = chosen === undefined ? 'unanswered' : (chosen === q.a ? 'correct' : 'wrong');
      return { q, idx, chosen, status };
    }).filter(item => filter === 'all' || item.status === filter);

    container.innerHTML = `
      <div class="card">
        <div class="card-head">
          <div>
            <h2>தேர்வு முடிவு · ${esc(r.title)}</h2>
            <p class="muted">எடுத்துக்கொண்ட நேரம்: ${formatClock(r.durationSec)} · துல்லியம்: ${pct}%</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-soft" id="backLobbyBtn">← தேர்வு மையம்</button>
          </div>
        </div>

        ${qualBanner}

        <div class="stats-grid" style="margin-top:12px;">
          <div class="stat-tile">
            <small>மொத்த பயிற்சி மதிப்பெண்</small>
            <strong>${r.marks} / ${r.maxMarks}</strong>
            <span class="sub">${r.correct} / ${r.total} சரியானவை</span>
          </div>
          ${breakdownHtml}
        </div>
      </div>

      <div class="card">
        <div class="card-head">
          <h3>விடைகளும் விளக்கங்களும் (${reviewItems.length})</h3>
          <div class="tabs" style="margin:0;">
            <button class="tab-btn ${filter === 'all' ? 'active' : ''}" data-rfilter="all">அனைத்தும்</button>
            <button class="tab-btn ${filter === 'wrong' ? 'active' : ''}" data-rfilter="wrong">தவறானவை</button>
            <button class="tab-btn ${filter === 'correct' ? 'active' : ''}" data-rfilter="correct">சரியானவை</button>
            <button class="tab-btn ${filter === 'unanswered' ? 'active' : ''}" data-rfilter="unanswered">விடாதவை</button>
          </div>
        </div>

        <div style="display:grid;gap:12px;">
          ${reviewItems.length ? reviewItems.map(({ q, idx, chosen, status }) => {
            const badge = status === 'correct'
              ? '<span class="badge badge-green">✓ சரி</span>'
              : status === 'wrong'
                ? '<span class="badge badge-red">✗ தவறு</span>'
                : '<span class="badge badge-amber">விடையளிக்கவில்லை</span>';
            const unit = data.unitMap.get(q.unitId);
            return `
              <div style="border:1px solid var(--line);border-radius:12px;padding:15px;">
                <div class="q-meta">
                  <span class="muted">வினா ${idx + 1} · ${esc(unit ? unit.title.ta : q.subjectId)}</span>
                  ${badge}
                </div>
                ${q.passage ? `<div class="reading-passage">${esc(q.passage)}</div>` : ''}
                <p style="margin:4px 0 10px;font-weight:650;">${esc(questionText(q))}</p>
                <div style="font-size:0.9rem;display:grid;gap:4px;">
                  <div><strong style="color:var(--green);">சரியான விடை:</strong> ${esc(optionText(q, q.a))}</div>
                  ${chosen !== undefined && chosen !== q.a ? `<div><strong style="color:var(--red);">உங்கள் விடை:</strong> ${esc(optionText(q, chosen))}</div>` : ''}
                </div>
                ${q.exp ? `<div class="exp-box"><strong>விளக்கம்:</strong> ${esc(explanationText(q))}</div>` : ''}
              </div>
            `;
          }).join('') : '<p class="muted">இந்தப் பிரிவில் வினாக்கள் இல்லை.</p>'}
        </div>
      </div>
    `;

    container.querySelector('#backLobbyBtn').addEventListener('click', () => {
      activeSession = null;
      renderLobby(container);
    });

    container.querySelectorAll('[data-rfilter]').forEach(btn => {
      btn.addEventListener('click', () => {
        activeSession.reviewFilter = btn.dataset.rfilter;
        renderResult(container);
      });
    });
  }

  function renderRunner(container) {
    const s = activeSession;
    const idx = s.currentIndex;
    const q = s.questions[idx];
    const unit = data.unitMap.get(q.unitId);
    const chosen = s.answers[idx];
    const showInstant = s.instantFeedback && chosen !== undefined;
    const answeredCount = Object.keys(s.answers).length;
    const isMarked = s.marked.has(idx);

    const optKeys = ['A', 'B', 'C', 'D'];

    container.innerHTML = `
      <div class="exam-topbar">
        <div>
          <strong>${esc(s.title)}</strong>
          <div class="muted">பதிலளித்தவை: ${answeredCount} / ${s.questions.length}</div>
        </div>
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
          ${s.durationSec > 0 ? `<span class="timer-pill ${s.remainingSec < 300 ? 'warn' : ''}" id="examTimer">⏱ ${formatClock(s.remainingSec)}</span>` : ''}
          <button class="btn btn-soft btn-sm" id="quitExamBtn">வெளியேறு</button>
          <button class="btn btn-primary btn-sm" id="finishExamBtn">தேர்வைச் சமர்ப்பி</button>
        </div>
      </div>

      ${s.mode === 'mock' ? `
        <div class="tabs">
          <button class="tab-btn ${idx < 100 ? 'active' : ''}" data-jump="0">${s.qualifyingSubjectId === 'GENERAL_ENGLISH' ? 'Part A · General English (1–100)' : 'பகுதி A · தமிழ் (1–100)'}</button>
          <button class="tab-btn ${idx >= 100 && idx < 175 ? 'active' : ''}" data-jump="100">பகுதி B · பொது அறிவு (101–175)</button>
          <button class="tab-btn ${idx >= 175 ? 'active' : ''}" data-jump="175">பகுதி C · திறனறிவு (176–200)</button>
        </div>
      ` : ''}

      <div class="exam-shell">
        <div class="question-box">
          <div class="q-meta">
            <span class="badge badge-blue">வினா ${idx + 1} / ${s.questions.length}</span>
            <span class="muted">${esc(SUBJECT_NAMES[q.subjectId] || '')} · ${esc(unit ? (getLang() === 'en' ? unit.title.en : unit.title.ta) : '')}</span>
          </div>
          ${q.passage ? `<div class="reading-passage">${esc(q.passage)}</div>` : ''}
          <p class="q-text">${esc(questionText(q))}</p>

          <div class="options-list">
            ${q.o.map((opt, j) => {
              let cls = 'option-btn';
              if (showInstant) {
                if (j === q.a) cls += ' correct';
                else if (j === chosen) cls += ' wrong';
              } else if (j === chosen) {
                cls += ' selected';
              }
              return `
                <button class="${cls}" data-opt="${j}" ${showInstant ? 'disabled' : ''}>
                  <span class="opt-key">${optKeys[j]}</span>
                  <span>${esc(optionText(q, j))}</span>
                </button>
              `;
            }).join('')}
          </div>

          ${showInstant ? `<div class="exp-box"><strong>${chosen === q.a ? '✓ சரியான விடை!' : '✗ தவறான விடை.'}</strong> ${esc(explanationText(q))}</div>` : ''}

          <div class="q-nav-actions">
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button class="btn btn-soft btn-sm" id="prevQBtn" ${idx === 0 ? 'disabled' : ''}>← முந்தையது</button>
              <button class="btn btn-soft btn-sm" id="markQBtn">${isMarked ? '★ குறியீடு நீக்கு' : '☆ மறுபார்வைக்குக் குறி'}</button>
              ${!showInstant && chosen !== undefined ? '<button class="btn btn-soft btn-sm" id="clearOptBtn">விடை அழி</button>' : ''}
            </div>
            <div style="display:flex;gap:8px;">
              ${idx < s.questions.length - 1
                ? '<button class="btn btn-primary btn-sm" id="nextQBtn">அடுத்தது →</button>'
                : '<button class="btn btn-primary btn-sm" id="submitLastBtn">முடித்து மதிப்பெண் பார்</button>'}
            </div>
          </div>
        </div>

        <aside class="palette-card">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong>வினா எண் பலகை</strong>
            <small class="muted">${answeredCount}/${s.questions.length}</small>
          </div>
          <div class="palette-grid">
            ${s.questions.map((_, i) => {
              let cls = 'pal-btn';
              if (i === idx) cls += ' current';
              if (s.marked.has(i)) cls += ' review';
              else if (s.answers[i] !== undefined) cls += ' answered';
              return `<button class="${cls}" data-pal="${i}">${i + 1}</button>`;
            }).join('')}
          </div>
          <div class="legend-row">
            <span>🟢 விடையளித்தது</span>
            <span>🟠 மறுபார்வை</span>
            <span>⬜ பார்க்காதது</span>
          </div>
        </aside>
      </div>
    `;

    // Start countdown once if timed and timer not running
    if (s.durationSec > 0 && timerId === null) {
      timerId = setInterval(() => {
        if (!activeSession || activeSession.submitted) {
          stopTimer();
          return;
        }
        activeSession.remainingSec--;
        const timerEl = document.getElementById('examTimer');
        if (timerEl) {
          timerEl.textContent = `⏱ ${formatClock(activeSession.remainingSec)}`;
          timerEl.classList.toggle('warn', activeSession.remainingSec < 300);
        }
        if (activeSession.remainingSec % 10 === 0) persistMockIfNeeded();
        if (activeSession.remainingSec <= 0) {
          toast('நேரம் முடிந்தது! தேர்வு தானாகச் சமர்ப்பிக்கப்படுகிறது.');
          finalizeSession(container);
        }
      }, 1000);
    }

    container.querySelectorAll('[data-opt]').forEach(btn => {
      btn.addEventListener('click', async () => {
        s.answers[idx] = Number(btn.dataset.opt);
        await persistMockIfNeeded();
        renderRunner(container);
      });
    });

    container.querySelectorAll('[data-pal]').forEach(btn => {
      btn.addEventListener('click', () => {
        s.currentIndex = Number(btn.dataset.pal);
        renderRunner(container);
      });
    });

    container.querySelectorAll('[data-jump]').forEach(btn => {
      btn.addEventListener('click', () => {
        const target = Number(btn.dataset.jump);
        if (target < s.questions.length) {
          s.currentIndex = target;
          renderRunner(container);
        }
      });
    });

    container.querySelector('#prevQBtn')?.addEventListener('click', () => {
      if (s.currentIndex > 0) {
        s.currentIndex--;
        renderRunner(container);
      }
    });

    container.querySelector('#nextQBtn')?.addEventListener('click', () => {
      if (s.currentIndex < s.questions.length - 1) {
        s.currentIndex++;
        renderRunner(container);
      }
    });

    container.querySelector('#markQBtn').addEventListener('click', async () => {
      if (s.marked.has(idx)) s.marked.delete(idx);
      else s.marked.add(idx);
      await persistMockIfNeeded();
      renderRunner(container);
    });

    container.querySelector('#clearOptBtn')?.addEventListener('click', async () => {
      delete s.answers[idx];
      await persistMockIfNeeded();
      renderRunner(container);
    });

    container.querySelector('#finishExamBtn').addEventListener('click', () => {
      const unanswered = s.questions.length - Object.keys(s.answers).length;
      if (unanswered > 0 && !confirm(`இன்னும் ${unanswered} வினாக்களுக்கு விடையளிக்கவில்லை. தேர்வைச் சமர்ப்பிக்கவா?`)) return;
      finalizeSession(container);
    });

    container.querySelector('#submitLastBtn')?.addEventListener('click', () => {
      finalizeSession(container);
    });

    container.querySelector('#quitExamBtn').addEventListener('click', async () => {
      if (s.mode === 'mock') {
        await persistMockIfNeeded();
        toast('மாதிரித் தேர்வு இடைநிறுத்தப்பட்டது — பிறகு தொடரலாம்');
      }
      stopTimer();
      activeSession = null;
      renderLobby(container);
    });
  }

  function renderInto(container) {
    mountNode = container;
    if (!activeSession) {
      renderLobby(container);
    } else if (activeSession.submitted) {
      renderResult(container);
    } else {
      renderRunner(container);
    }
  }

  function launchUnitQuiz(unitId) {
    const unit = data.unitMap.get(unitId);
    const pool = shuffle(data.questions.filter(q => q.unitId === unitId));
    startSession({
      mode: 'practice',
      title: unit ? `${unit.code}: ${unit.title.ta} பயிற்சி` : 'அலகுப் பயிற்சி',
      questions: pool,
      durationSec: 0,
      instantFeedback: true
    });
  }

  function launchSubjectQuiz(subjectId, count) {
    const subject = data.studySubjects.find(item => item.id === subjectId);
    const pool = shuffle(data.questions.filter(question => question.subjectId === subjectId)).slice(0, count);
    if (!pool.length) return;
    startSession({
      mode: 'practice',
      title: `${subject ? subject.name.ta : 'பாடம்'} · ${pool.length} கேள்விகள்`,
      questions: pool,
      durationSec: 0,
      instantFeedback: true
    });
  }

  function launchSubjectExam(subjectId) {
    const subject = data.studySubjects.find(item => item.id === subjectId);
    const pool = shuffle(officialQuestions(subjectId));
    if (!pool.length) {
      toast('இந்தப் பாடத்திற்கான தேர்வு வினாக்கள் இன்னும் இல்லை.');
      return;
    }
    startSession({
      mode: 'subject-exam',
      title: `${subject ? subject.name.ta : 'பாடம்'} · பாடத் தேர்வு`,
      questions: pool,
      durationSec: pool.length * 54,
      instantFeedback: false
    });
  }

  function launchSelectedQuestions(questionIds, count, title) {
    const pool = shuffle(questionIds.map(id => data.questionMap.get(id)).filter(Boolean)).slice(0, count);
    if (!pool.length) {
      toast('தேர்வுக்குத் தகுந்த வினாக்கள் இல்லை.');
      return;
    }
    startSession({
      mode: 'subject-exam',
      title,
      questions: pool,
      durationSec: pool.length * 54,
      instantFeedback: false
    });
  }

  function launchDailyQuiz() {
    startSession({
      mode: 'daily',
      title: 'தினசரி கலப்புத் தேர்வு (20 வினாக்கள்)',
      questions: buildDailyQuestions(),
      durationSec: 20 * 60,
      instantFeedback: false
    });
  }

  function launchMockExam(qualifyingSubjectId = 'TAMIL') {
    if (state.activeMock && state.activeMock.questionIds?.length) {
      resumeMock();
    } else {
      const routeTitle = qualifyingSubjectId === 'GENERAL_ENGLISH' ? 'General English route (தகுதியுள்ள தேர்வர்களுக்கு)' : 'Tamil route';
      startSession({
        mode: 'mock',
        title: `முழு Group 4 மாதிரித் தேர்வு · ${routeTitle}`,
        questions: buildMockQuestions(qualifyingSubjectId),
        durationSec: 180 * 60,
        instantFeedback: false,
        qualifyingSubjectId
      });
    }
  }

  return {
    renderInto,
    launchUnitQuiz,
    launchSubjectQuiz,
    launchSubjectExam,
    launchSelectedQuestions,
    launchDailyQuiz,
    launchMockExam,
    pauseIfRunning() {
      stopTimer();
      persistMockIfNeeded();
    }
  };
}

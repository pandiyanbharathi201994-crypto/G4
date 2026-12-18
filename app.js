import { loadAppData } from './data.js';
import {
  prefs,
  loadState,
  saveState,
  touchActiveDate,
  getStreakCount,
  studiedToday
} from './storage.js';
import { createTestController } from './quiz.js';

function esc(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const UI_STRINGS = {
  ta: {
    navTitle: 'பகுதிகள்',
    navHome: 'முகப்பு',
    navStudy: 'பாடம் படி',
    navTest: 'தேர்வு மையம்',
    navPlanner: 'திட்டம் & ஆய்வு',
    navInfo: 'தேர்வு விவரம்',
    guestMode: 'உள்ளூர் பயிற்சியாளர்'
  },
  en: {
    navTitle: 'Sections',
    navHome: 'Home',
    navStudy: 'Study Hub',
    navTest: 'Test Center',
    navPlanner: 'Planner & Stats',
    navInfo: 'Exam Info',
    guestMode: 'Local Aspirant'
  }
};

(async () => {
  const mainEl = document.getElementById('appMain');
  const breadcrumbEl = document.getElementById('topbarBreadcrumb');
  const toastEl = document.getElementById('toast');
  const modalBackdrop = document.getElementById('lessonModal');
  const modalCard = document.getElementById('lessonModalCard');

  let toastTimer = null;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2400);
  }

  // Theme & Language initialization
  let lang = prefs.getLang();
  const applyTheme = (dark) => {
    document.body.classList.toggle('dark-mode', dark);
    prefs.setTheme(dark ? 'dark' : 'light');
    const themeBtn = document.getElementById('themeBtn');
    if (themeBtn) {
      themeBtn.textContent = dark ? '☀️' : '🌙';
      themeBtn.title = dark ? 'ஒளி நிறத்திற்கு மாற்று' : 'இருள் நிறத்திற்கு மாற்று';
      themeBtn.setAttribute('aria-label', themeBtn.title);
    }
  };
  applyTheme(prefs.getTheme() === 'dark');

  function applyUiStrings() {
    const dict = UI_STRINGS[lang] || UI_STRINGS.ta;
    document.querySelectorAll('[data-i18n]').forEach(el => {
      const key = el.dataset.i18n;
      if (dict[key]) el.textContent = dict[key];
    });
    const langBtn = document.getElementById('langBtn');
    if (langBtn) langBtn.textContent = lang === 'ta' ? 'TA / EN' : 'EN / TA';
  }
  applyUiStrings();

  // Online / Offline indicator
  const netStatusEl = document.getElementById('netStatus');
  const offlineBadgeSide = document.getElementById('offlineBadgeSide');
  function updateNetworkUi() {
    const online = navigator.onLine;
    netStatusEl.textContent = online ? '● ஆன்லைன்' : '● ஆஃப்லைன்';
    netStatusEl.classList.toggle('offline', !online);
    if (offlineBadgeSide) {
      offlineBadgeSide.textContent = online ? 'ஆன்லைன் · சேமிப்பு தயார்' : 'ஆஃப்லைன் முறையில் இயங்குகிறது';
    }
  }
  window.addEventListener('online', updateNetworkUi);
  window.addEventListener('offline', updateNetworkUi);
  updateNetworkUi();

  // PWA install prompt
  let deferredInstall = null;
  const installBtn = document.getElementById('installBtn');
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    deferredInstall = e;
    installBtn.hidden = false;
  });
  installBtn.addEventListener('click', async () => {
    if (!deferredInstall) return;
    deferredInstall.prompt();
    const res = await deferredInstall.userChoice;
    if (res.outcome === 'accepted') toast('App நிறுவல் தொடங்கியது!');
    deferredInstall = null;
    installBtn.hidden = true;
  });
  window.addEventListener('appinstalled', () => {
    installBtn.hidden = true;
    toast('TNPSC Group 4 Prep நிறுவப்பட்டது');
  });

  // Service worker registration & update flow
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname))) {
    window.addEventListener('load', async () => {
      try {
        const reg = await navigator.serviceWorker.register('./service-worker.js?v=18', { scope: './' });
        const updateBanner = document.getElementById('updateBanner');
        const reloadAppBtn = document.getElementById('reloadAppBtn');

        if (reg.waiting) {
          updateBanner.hidden = false;
        }
        reg.addEventListener('updatefound', () => {
          const worker = reg.installing;
          if (!worker) return;
          worker.addEventListener('statechange', () => {
            if (worker.state === 'installed' && navigator.serviceWorker.controller) {
              updateBanner.hidden = false;
            }
          });
        });
        reloadAppBtn.addEventListener('click', () => {
          if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        });
        let refreshing = false;
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          if (!refreshing) {
            refreshing = true;
            location.reload();
          }
        });
      } catch (err) {
        console.warn('Service worker registration skipped:', err);
      }
    });
  }

  // Load state & data
  let data;
  let state;
  try {
    [data, state] = await Promise.all([loadAppData(), loadState()]);
  } catch (err) {
    mainEl.innerHTML = `<div class="card"><h2>தரவு ஏற்ற முடியவில்லை</h2><p class="muted">${esc(err.message)}</p><button class="btn btn-primary" onclick="location.reload()">மீண்டும் முயற்சி</button></div>`;
    return;
  }

  let currentView = 'home';
  let testSetup = null;
  const studyFilter = {
    subject: 'ALL',
    unitIds: null,
    mode: 'all', // all | notes | qa
    status: 'all', // all | todo | revise | saved
    query: '',
    collapsedUnits: new Set()
  };

  function getLabel(localizedObj) {
    if (!localizedObj) return '';
    return lang === 'en' ? (localizedObj.en || localizedObj.ta) : (localizedObj.ta || localizedObj.en);
  }

  function stopLessonAudio() {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  }

  function speakLesson(topic, lesson) {
    if (!('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) {
      toast('இந்த browser-ல் குரல் வாசிப்பு வசதி இல்லை.');
      return;
    }
    const isEnglishLesson = topic.subject.id === 'GENERAL_ENGLISH';
    const speechLang = isEnglishLesson ? 'en-IN' : 'ta-IN';
    const voices = window.speechSynthesis.getVoices();
    const voice = voices.find(item => item.lang.toLowerCase() === speechLang.toLowerCase())
      || voices.find(item => item.lang.toLowerCase().startsWith(isEnglishLesson ? 'en-' : 'ta-'));
    if (!voice && !isEnglishLesson) {
      toast('இந்த device-ல் Tamil voice இல்லை. Tamil text-to-speech voice-ஐ அமைப்புகளில் சேர்க்கவும்.');
      return;
    }
    const lessonText = [topic.title.ta, lesson.summary, ...(lesson.points || []), ...(lesson.examples || []), lesson.tip]
      .filter(Boolean).join('. ');
    stopLessonAudio();
    const utterance = new SpeechSynthesisUtterance(lessonText);
    utterance.lang = speechLang;
    utterance.rate = 0.9;
    if (voice) utterance.voice = voice;
    window.speechSynthesis.speak(utterance);
  }

  function updateSidebarStats() {
    const streak = getStreakCount(state.activeDates);
    const sideStreak = document.getElementById('streakCountSide');
    const sideGoal = document.getElementById('todayGoalSide');
    if (sideStreak) sideStreak.textContent = `${streak} நாள் தொடர்ச்சி`;
    if (sideGoal) {
      sideGoal.textContent = studiedToday(state)
        ? 'இன்றைய பயிற்சி முடிந்தது ✓'
        : 'இன்றைய இலக்கு: 1 பாடம் + தேர்வு';
    }
  }

  const testCtrl = createTestController({
    data,
    state,
    toast,
    getLang: () => lang,
    onStateChange: () => {
      updateSidebarStats();
    }
  });

  function getStats() {
    const officialTopics = data.orderedTopics.filter(t => t.officialSyllabus !== false);
    const totalTopics = officialTopics.length;
    const studiedCount = officialTopics.filter(t => Boolean(state.studied[t.id])).length;
    const reviseCount = officialTopics.filter(t => state.revised[t.id]?.needsReview).length;
    const bookmarkCount = officialTopics.filter(t => Boolean(state.bookmarks[t.id])).length;
    const pct = totalTopics ? Math.round((studiedCount * 100) / totalTopics) : 0;
    const mistakesCount = Object.keys(state.mistakes || {}).length;
    const nextTopic = officialTopics.find(t => !state.studied[t.id]) || officialTopics[0];
    return { totalTopics, studiedCount, reviseCount, bookmarkCount, pct, mistakesCount, nextTopic };
  }

  function setNavActive(view) {
    currentView = view;
    document.querySelectorAll('[data-nav]').forEach(el => {
      el.classList.toggle('active', el.dataset.nav === view);
    });
    const labels = {
      home: lang === 'en' ? 'Home' : 'முகப்பு',
      study: lang === 'en' ? 'Study Hub' : 'பாடம் படி',
      test: lang === 'en' ? 'Test Center' : 'தேர்வு மையம்',
      planner: lang === 'en' ? 'Planner & Analytics' : 'திட்டம் & ஆய்வு',
      info: lang === 'en' ? 'Exam Scheme & Verification' : 'தேர்வு விவரம்'
    };
    breadcrumbEl.textContent = labels[view] || 'TNPSC Group 4';
  }

  function navigate(view) {
    if (currentView === 'test' && view !== 'test') {
      testCtrl.pauseIfRunning();
    }
    setNavActive(view);
    renderView();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // Lesson Reader Modal
  function openLessonModal(topicId, mode = 'all') {
    const topic = data.topicMap.get(topicId);
    if (!topic) return;
    stopLessonAudio();
    const topicQuestions = data.questions.filter(question => question.topicId === topicId).slice(0, 4);
    const lesson = data.lessons[topicId] || {
      summary: 'இந்தத் தலைப்பிற்கான பாடக் குறிப்புகள் விரைவில் சேர்க்கப்படும்.',
      points: [],
      examples: [],
      tip: ''
    };
    const idx = data.orderedTopics.findIndex(t => t.id === topicId);
    const prevTopic = idx > 0 ? data.orderedTopics[idx - 1] : null;
    const nextTopic = idx < data.orderedTopics.length - 1 ? data.orderedTopics[idx + 1] : null;

    const isStudied = Boolean(state.studied[topicId]);
    const rev = state.revised[topicId] || { count: 0, needsReview: false };
    const isStarred = Boolean(state.bookmarks[topicId]);
    const note = state.topicNotes[topicId] || '';
    modalBackdrop.classList.toggle('notes-reader-open', mode === 'notes');
    modalCard.dataset.readerMode = mode;

    modalCard.innerHTML = `
      <div class="modal-top">
        <div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
            <span class="badge badge-blue">${esc(topic.subject.name.ta)} · ${esc(topic.unit.code)}</span>
            <span class="badge badge-green">${esc(topic.id)}</span>
            ${topic.extraPractice ? '<span class="badge badge-amber">கூடுதல் பயிற்சி</span>' : ''}
          </div>
          <h2 id="lessonModalTitle" style="margin:0;color:var(--navy);font-size:1.22rem;">${esc(topic.title.ta)}</h2>
          <div class="muted">${esc(topic.title.en)}</div>
        </div>
        <button class="modal-close" id="closeLessonBtn" aria-label="மூடு">×</button>
      </div>

      ${mode !== 'qa' ? `<div class="lesson-section">
        <p style="margin:0;font-weight:500;">${esc(lesson.summary)}</p>
        <div class="lesson-audio-controls" aria-label="பாடத்தை குரலில் கேட்க">
          <button class="btn btn-primary btn-sm" type="button" data-audio-action="play">🔊 ${topic.subject.id === 'GENERAL_ENGLISH' ? 'Listen to lesson' : 'கேட்டு படி'}</button>
          <button class="btn btn-soft btn-sm" type="button" data-audio-action="pause">⏸ இடைநிறுத்து / தொடரு</button>
          <button class="btn btn-soft btn-sm" type="button" data-audio-action="stop">⏹ நிறுத்து</button>
        </div>
        <small class="muted audio-availability-note">${topic.subject.id === 'GENERAL_ENGLISH' ? 'உங்கள் device-இன் English குரலைப் பயன்படுத்தும்.' : 'உங்கள் device-இல் Tamil text-to-speech குரல் இருக்க வேண்டும்.'}</small>
      </div>` : ''}

      ${mode !== 'notes' && topicQuestions.length ? `
        <section class="lesson-qa-section">
          <h3>கேள்வி – பதில் பயிற்சி</h3>
          <p class="muted">முதலில் நீங்களே பதிலைத் தேர்ந்தெடுத்து, பிறகு சரிபாருங்கள்.</p>
          ${topicQuestions.map((question, index) => `
            <article class="lesson-qa-card">
              <strong class="lesson-qa-question">${index + 1}. ${esc(question.q)}</strong>
              <div class="lesson-qa-options">${question.o.map((choice, choiceIndex) => `<span>${String.fromCharCode(65 + choiceIndex)}. ${esc(choice)}</span>`).join('')}</div>
              <button class="btn btn-soft btn-sm" data-reveal-answer="${index}">விடையைப் பார்க்க</button>
              <div class="lesson-qa-answer" data-answer="${index}" hidden><strong>சரியான விடை: ${esc(question.o[question.a])}</strong>${question.exp ? `<p>${esc(question.exp)}</p>` : ''}</div>
            </article>
          `).join('')}
        </section>
      ` : ''}

      ${mode !== 'qa' && lesson.points?.length ? `
        <div class="lesson-section">
          <h4>முக்கியப் பாடக் குறிப்புகள் (Key Points)</h4>
          <ul class="lesson-list">
            ${lesson.points.map(p => `<li>${esc(p)}</li>`).join('')}
          </ul>
        </div>
      ` : ''}

      ${mode !== 'qa' && lesson.examples?.length ? `
        <div class="lesson-section">
          <h4>உதாரணங்கள் &amp; சூத்திரங்கள் (Examples)</h4>
          <ul class="lesson-list">
            ${lesson.examples.map(ex => `<li>${esc(ex)}</li>`).join('')}
          </ul>
        </div>
      ` : ''}

      ${mode !== 'qa' && lesson.tip ? `<div class="lesson-tip"><strong>தேர்வுக் குறிப்பு:</strong> ${esc(lesson.tip)}</div>` : ''}
      ${mode === 'qa' && !topicQuestions.length ? '<div class="notice">இந்தத் தலைப்புக்கான கேள்வி/பதில் இன்னும் சேர்க்கப்படவில்லை.</div>' : ''}

      <div class="lesson-section" style="margin-top:16px;">
        <h4>என் தனிப்பட்ட குறிப்பு (Personal Note)</h4>
        <textarea class="textarea" id="topicNoteInput" rows="2" style="width:100%;" placeholder="இந்தத் தலைப்பிற்கான உங்கள் நினைவுக் குறிப்பு…">${esc(note)}</textarea>
        <div style="margin-top:6px;display:flex;justify-content:flex-end;">
          <button class="btn btn-soft btn-sm" id="saveTopicNoteBtn">குறிப்பைச் சேமி</button>
        </div>
      </div>

      <div class="lesson-footer">
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn ${isStudied ? 'btn-soft' : 'btn-primary'} btn-sm" id="toggleStudiedBtn">
            ${isStudied ? '✓ படித்து முடித்தது' : '✓ படித்து முடித்தேன்'}
          </button>
          <button class="btn ${rev.needsReview ? 'btn-blue' : 'btn-soft'} btn-sm" id="toggleReviseBtn">
            ${rev.needsReview ? '🔁 மீள்பார்வைப் பட்டியலில் உள்ளது' : '🔁 மீள்பார்வைக் குறி'}
          </button>
          <button class="btn btn-soft btn-sm" id="toggleStarModalBtn">${isStarred ? '★ சேமித்தது' : '☆ சேமி'}</button>
          <button class="btn btn-blue btn-sm" id="practiceUnitFromLessonBtn">📝 இந்த அலகில் டெஸ்ட் போடு</button>
        </div>
        <div style="display:flex;gap:6px;">
          <button class="btn btn-soft btn-sm" id="prevTopicBtn" ${prevTopic ? '' : 'disabled'}>← முந்தைய</button>
          <button class="btn btn-soft btn-sm" id="nextTopicBtn" ${nextTopic ? '' : 'disabled'}>அடுத்த →</button>
        </div>
      </div>
    `;

    modalBackdrop.hidden = false;
    modalCard.querySelector('#closeLessonBtn').textContent = mode === 'notes' ? '←' : '×';

    modalCard.querySelectorAll('[data-audio-action]').forEach(button => {
      button.addEventListener('click', () => {
        if (button.dataset.audioAction === 'play') speakLesson(topic, lesson);
        if (button.dataset.audioAction === 'pause' && 'speechSynthesis' in window) {
          const speech = window.speechSynthesis;
          if (speech.speaking && !speech.paused) speech.pause();
          else if (speech.paused) speech.resume();
        }
        if (button.dataset.audioAction === 'stop') stopLessonAudio();
      });
    });

    modalCard.querySelectorAll('[data-reveal-answer]').forEach(button => {
      button.addEventListener('click', () => {
        const answer = modalCard.querySelector(`[data-answer="${button.dataset.revealAnswer}"]`);
        answer.hidden = !answer.hidden;
        button.textContent = answer.hidden ? 'விடையைப் பார்க்க' : 'விடையை மறைக்க';
      });
    });

    modalCard.querySelector('#closeLessonBtn').addEventListener('click', () => {
      stopLessonAudio();
      modalBackdrop.hidden = true;
    });

    modalCard.querySelector('#toggleStudiedBtn').addEventListener('click', async () => {
      if (state.studied[topicId]) {
        delete state.studied[topicId];
        toast('படிப்புக் குறி நீக்கப்பட்டது');
      } else {
        state.studied[topicId] = new Date().toISOString();
        touchActiveDate(state);
        toast('தலைப்பு முடித்ததாகக் குறிக்கப்பட்டது!');
      }
      await saveState(state);
      updateSidebarStats();
      openLessonModal(topicId, mode);
      renderView();
    });

    modalCard.querySelector('#toggleReviseBtn').addEventListener('click', async () => {
      const cur = state.revised[topicId] || { count: 0, lastAt: null, needsReview: false };
      cur.needsReview = !cur.needsReview;
      if (!cur.needsReview) {
        cur.count++;
        cur.lastAt = new Date().toISOString();
      }
      state.revised[topicId] = cur;
      await saveState(state);
      toast(cur.needsReview ? 'மீள்பார்வைப் பட்டியலில் சேர்க்கப்பட்டது' : 'மீள்பார்வை முடிந்தது எனப் பதிவானது');
      openLessonModal(topicId, mode);
      renderView();
    });

    modalCard.querySelector('#toggleStarModalBtn').addEventListener('click', async () => {
      state.bookmarks[topicId] = !state.bookmarks[topicId];
      if (!state.bookmarks[topicId]) delete state.bookmarks[topicId];
      await saveState(state);
      toast(state.bookmarks[topicId] ? 'தலைப்பு சேமிக்கப்பட்டது' : 'சேமிப்பிலிருந்து நீக்கப்பட்டது');
      openLessonModal(topicId, mode);
      renderView();
    });

    modalCard.querySelector('#saveTopicNoteBtn').addEventListener('click', async () => {
      const val = modalCard.querySelector('#topicNoteInput').value.trim();
      if (val) state.topicNotes[topicId] = val;
      else delete state.topicNotes[topicId];
      await saveState(state);
      toast('தலைப்புக் குறிப்பு சேமிக்கப்பட்டது');
    });

    modalCard.querySelector('#practiceUnitFromLessonBtn').addEventListener('click', () => {
      modalBackdrop.hidden = true;
      setNavActive('test');
      renderView();
      testCtrl.launchUnitQuiz(topic.unit.id);
    });

    modalCard.querySelector('#prevTopicBtn')?.addEventListener('click', () => {
      if (prevTopic) openLessonModal(prevTopic.id, mode);
    });
    modalCard.querySelector('#nextTopicBtn')?.addEventListener('click', () => {
      if (nextTopic) openLessonModal(nextTopic.id, mode);
    });
  }

  modalBackdrop.addEventListener('click', e => {
    if (e.target === modalBackdrop) {
      stopLessonAudio();
      modalBackdrop.hidden = true;
    }
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !modalBackdrop.hidden) {
      stopLessonAudio();
      modalBackdrop.hidden = true;
    }
  });

  // View 1: Textbook-style library home. Keep the exam syllabus inside its study routes.
  function renderHome() {
    const streak = getStreakCount(state.activeDates);
    const libraryBooks = [
      { id: 'TAMIL', title: 'பொதுத்தமிழ்', cover: 'cover-tamil', icon: 'அ', sub: 'இலக்கணம் · இலக்கியம்' },
      { id: 'GENERAL_STUDIES', title: 'அறிவியல்', cover: 'cover-science', icon: '⚛️', sub: 'அறிவியல் தலைப்புகள்' },
      { id: 'GENERAL_STUDIES', title: 'சமூக அறிவியல்', cover: 'cover-society', icon: '🏛️', sub: 'வரலாறு · புவியியல் · குடிமையியல்' },
      { id: 'APTITUDE_MENTAL_ABILITY', title: 'கணிதம்', cover: 'cover-maths', icon: '∑', sub: 'கணிதத் திறனாய்வு' }
    ];
    const booksHtml = libraryBooks.map(book => `
      <button class="library-card" data-open-sub="${book.id}" data-book-title="${esc(book.title)}" aria-label="${esc(book.title)} புத்தகத்தைத் திறக்க">
        <span class="library-cover ${book.cover}">${book.icon}<small>${esc(book.title)}</small></span>
        <strong>${esc(book.title)}</strong><span class="library-book-sub">${esc(book.sub)}</span>
      </button>`).join('');

    mainEl.innerHTML = `
      <section class="home-library home-library-front">
        <div class="home-library-heading"><span class="eyebrow">TNPSC GROUP IV · கற்றல் மையம்</span><h1>படிக்கவும் · பயிற்சி செய்யவும் · தேர்வெழுதவும்</h1><p>உங்கள் பாடத்தைத் தேர்ந்தெடுத்து, குறிப்புகள் முதல் தேர்வு வரை படிப்படியாகச் செல்லுங்கள்.</p></div>
        <h2>விரைவான அணுகல்</h2>
        <div class="service-links">
          <button class="service-banner jobs" id="homeStudyShortcut" type="button"><span>தினசரி படிப்பு</span><strong>குறிப்புகள் &amp; கேள்வி–பதில்</strong></button>
          <button class="service-banner matrimony" id="homeExamShortcut" type="button"><span>Group IV தேர்வு</span><strong>பயிற்சி &amp; மாதிரித் தேர்வுகள்</strong></button>
        </div>
        <div class="library-title"><div><h2>பாடப்புத்தகங்கள்</h2><p class="muted">பாடத்தைத் தேர்ந்தெடுத்தால் குறிப்புகள், கேள்வி–பதில், பயிற்சி, தேர்வு விருப்பங்கள் வரும்.</p></div><span aria-hidden="true">→</span></div>
        <div class="library-grid">
          ${booksHtml}
        </div>
        <div class="home-streak">
          <h2>உங்கள் படிப்புத் தொடர்ச்சி</h2>
          <div class="home-streak-panel"><strong>${streak}</strong><span>நாள் தொடர்ந்து படிப்பு</span><button class="btn btn-soft" id="shareStreakBtn">↗ பகிர்</button></div>
        </div>
        <div class="notice"><strong>Group IV syllabus:</strong> ${esc(data.syllabus.exam.sourceNote[lang] || data.syllabus.exam.sourceNote.ta)} மேலும் பயிற்சி வினாக்கள் அனைத்தும் Original Exam-Pattern Practice Questions; முந்தைய ஆண்டு வினாத்தாள் எனக் கூறப்படவில்லை.</div>
      </section>
    `;

    mainEl.querySelector('#shareStreakBtn')?.addEventListener('click', async () => {
      const text = `நான் ${streak} நாள் தொடர்ந்து படித்து வருகிறேன்!`;
      if (navigator.share) {
        try { await navigator.share({ title: 'TNPSC Streak', text }); } catch { /* Share sheet dismissed. */ }
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(text);
        toast('பகிர்வு செய்தி நகலெடுக்கப்பட்டது');
      }
    });

    mainEl.querySelector('#homeStudyShortcut')?.addEventListener('click', () => {
      studyFilter.subject = 'ALL';
      studyFilter.unitIds = null;
      studyFilter.mode = 'notes';
      navigate('study');
    });
    mainEl.querySelector('#homeExamShortcut')?.addEventListener('click', () => navigate('test'));

    mainEl.querySelectorAll('[data-open-sub]').forEach(btn => {
      btn.addEventListener('click', () => showSubjectOptions(btn.dataset.openSub, btn.dataset.bookTitle));
    });
  }

  function showSubjectOptions(subjectId, bookTitle = '') {
    const subject = data.studySubjects.find(item => item.id === subjectId);
    if (!subject) return;
    document.querySelector('#subjectOptionsSheet')?.remove();
    const sheet = document.createElement('div');
    sheet.id = 'subjectOptionsSheet';
    sheet.className = 'subject-sheet-backdrop';
    sheet.innerHTML = `
      <section class="subject-sheet" role="dialog" aria-modal="true" aria-labelledby="subjectSheetTitle">
        <div class="sheet-handle" aria-hidden="true"></div>
        <h2 id="subjectSheetTitle">${esc(bookTitle || subject.name.ta)}</h2>
        <div class="subject-options-grid">
          <button class="subject-option notes-option" data-option="notes"><span aria-hidden="true">📋</span><strong>குறிப்புகள்</strong></button>
          <button class="subject-option qa-option" data-option="qa"><span aria-hidden="true">💬</span><strong>கேள்வி / பதில்</strong></button>
          <button class="subject-option practice-option" data-option="practice"><span aria-hidden="true">✍️</span><strong>பயிற்சி</strong></button>
          <button class="subject-option exam-option" data-option="exam"><span aria-hidden="true">📝</span><strong>தேர்வு</strong></button>
        </div>
      </section>`;
    document.body.append(sheet);
    const subjectUnits = subject.units || [];
    const bookUnits = subjectId === 'GENERAL_STUDIES' && bookTitle === 'அறிவியல்'
      ? subjectUnits.filter(unit => unit.id.includes('u1'))
      : subjectId === 'GENERAL_STUDIES' && bookTitle === 'சமூக அறிவியல்'
        ? subjectUnits.filter(unit => !unit.id.includes('u1'))
        : subjectUnits;
    const bookUnitIds = new Set(bookUnits.map(unit => unit.id));
    const openStudy = mode => {
      studyFilter.subject = subjectId;
      studyFilter.unitIds = bookUnitIds;
      studyFilter.mode = mode;
      sheet.remove();
      navigate('study');
    };
    sheet.querySelector('.sheet-handle').addEventListener('click', () => sheet.remove());
    sheet.addEventListener('click', event => { if (event.target === sheet) sheet.remove(); });
    sheet.querySelectorAll('[data-option]').forEach(option => option.addEventListener('click', () => {
      const kind = option.dataset.option;
      if (kind === 'notes' || kind === 'qa') return openStudy(kind);
      if (kind === 'exam') {
        sheet.remove();
        testSetup = { subjectId, bookTitle: bookTitle || subject.name.ta, unitIds: bookUnits.map(unit => unit.id), selectedUnitIds: new Set(bookUnitIds) };
        setNavActive('test');
        currentView = 'testSetup';
        renderView();
        return;
      }
      sheet.remove();
      showPracticeCount(subjectId, bookTitle || subject.name.ta, [...bookUnitIds]);
    }));
  }

  function showPracticeCount(subjectId, subjectName, unitIds = []) {
    document.querySelector('#practiceCountSheet')?.remove();
    const pool = (data.questionsBySubject[subjectId] || []).filter(question => !unitIds.length || unitIds.includes(question.unitId));
    const practiceCounts = [10, 20, 50, 70].filter(count => count < pool.length);
    if (pool.length && !practiceCounts.includes(pool.length)) practiceCounts.push(pool.length);
    const sheet = document.createElement('div');
    sheet.id = 'practiceCountSheet';
    sheet.className = 'subject-sheet-backdrop';
    sheet.innerHTML = `
      <section class="subject-sheet practice-count-sheet" role="dialog" aria-modal="true" aria-labelledby="practiceCountTitle">
        <div class="sheet-handle" aria-hidden="true"></div>
        <h2 id="practiceCountTitle">${esc(subjectName)} · பயிற்சி</h2>
        <p class="muted">எத்தனை கேள்விகள் பயிற்சி செய்ய விரும்புகிறீர்கள்?</p>
        <div class="practice-count-options">${practiceCounts.map(count => `<button class="practice-count-button" data-practice-count="${count}"><strong>${count}</strong><span>கேள்விகள்</span></button>`).join('')}</div>
        ${!pool.length ? '<p class="muted">இந்தப் பாடத்தில் பயிற்சி வினாக்கள் இன்னும் சேர்க்கப்படவில்லை.</p>' : ''}
      </section>`;
    document.body.append(sheet);
    sheet.addEventListener('click', event => { if (event.target === sheet) sheet.remove(); });
    sheet.querySelectorAll('[data-practice-count]').forEach(button => button.addEventListener('click', () => {
      const count = Number(button.dataset.practiceCount);
      sheet.remove();
      setNavActive('test');
      renderView();
      testCtrl.launchSelectedQuestions(pool.map(question => question.id), count, `${subjectName} · ${count} கேள்விகள் · பயிற்சி`);
    }));
  }

  // View 2: Study Hub
  function renderStudy() {
    const subjects = data.studySubjects.filter(s => studyFilter.subject === 'ALL' || s.id === studyFilter.subject);
    const q = studyFilter.query.trim().toLocaleLowerCase();
    const subjectIds = new Set(subjects.map(subject => subject.id));
    const qaQuestions = studyFilter.mode === 'qa'
      ? data.questions.filter(question => subjectIds.has(question.subjectId)
        && (!studyFilter.unitIds || studyFilter.unitIds.has(question.unitId))
        && (!q || `${question.q} ${question.en || ''} ${question.ta || ''}`.toLocaleLowerCase().includes(q)))
      : [];
    const qaHtml = qaQuestions.map((question, index) => {
      const questionText = lang === 'en' ? (question.en || question.q) : (question.ta || question.q);
      const answerText = lang === 'en'
        ? (question.optionsEn?.[question.a] || question.o[question.a])
        : (question.optionsTa?.[question.a] || question.o[question.a]);
      const explanation = lang === 'en' ? (question.expEn || question.exp) : (question.expTa || question.exp);
      const unit = data.unitMap.get(question.unitId);
      return `<article class="qa-feed-card">
        <div class="qa-feed-meta"><span>${esc(lang === 'en' ? (unit?.subject?.name?.en || question.subjectId) : (unit?.subject?.name?.ta || question.subjectId))}</span><span>Q${index + 1}</span></div>
        ${question.passage ? `<div class="reading-passage">${esc(question.passage)}</div>` : ''}
        <h3>${index + 1}. ${esc(questionText)}</h3>
        <div class="qa-feed-answer"><span aria-hidden="true">✓</span><strong>${esc(answerText)}</strong></div>
        <button class="qa-options-toggle" type="button" data-show-qa-options="${index}" aria-expanded="false">${lang === 'en' ? 'Show all options' : 'அனைத்து விடைகளையும் காண்க'} <span aria-hidden="true">⌄</span></button>
        <div class="qa-feed-options" data-qa-options="${index}" hidden>
          ${question.o.map((option, optionIndex) => {
            const label = lang === 'en' ? (question.optionsEn?.[optionIndex] || option) : (question.optionsTa?.[optionIndex] || option);
            return `<div class="qa-feed-option ${optionIndex === question.a ? 'is-correct' : ''}"><span>${String.fromCharCode(65 + optionIndex)}</span>${esc(label)}${optionIndex === question.a ? '<b>✓</b>' : ''}</div>`;
          }).join('')}
          ${explanation ? `<p class="qa-feed-explanation"><strong>${lang === 'en' ? 'Explanation:' : 'விளக்கம்:'}</strong> ${esc(explanation)}</p>` : ''}
        </div>
      </article>`;
    }).join('');

    const unitsHtml = subjects.flatMap(sub =>
      sub.units.filter(unit => !studyFilter.unitIds || studyFilter.unitIds.has(unit.id)).map(unit => {
        const filteredItems = unit.items.filter(item => {
          if (studyFilter.mode === 'qa' && !data.questions.some(question => question.topicId === item.id)) return false;
          const isStudied = Boolean(state.studied[item.id]);
          const needsRev = Boolean(state.revised[item.id]?.needsReview);
          const isSaved = Boolean(state.bookmarks[item.id]);
          if (studyFilter.status === 'todo' && isStudied) return false;
          if (studyFilter.status === 'revise' && !needsRev) return false;
          if (studyFilter.status === 'saved' && !isSaved) return false;
          if (q) {
            const hay = `${item.id} ${item.title.ta} ${item.title.en} ${unit.title.ta} ${unit.title.en}`.toLocaleLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });

        if (!filteredItems.length) return '';

        const officialUnitItems = unit.items.filter(t => t.officialSyllabus !== false);
        const totalInUnit = officialUnitItems.length;
        const doneInUnit = officialUnitItems.filter(t => Boolean(state.studied[t.id])).length;
        const collapsed = studyFilter.collapsedUnits.has(unit.id);

        return `
          <article class="unit-card">
            <button class="unit-header" data-toggle-unit="${esc(unit.id)}" aria-expanded="${!collapsed}">
              <div class="unit-header-main">
                <strong>${esc(sub.name.ta)} · ${esc(unit.code)}: ${esc(getLabel(unit.title))}</strong>
                <small>தேர்வு எடை: ${unit.questionCount} வினாக்கள் · முடித்தது ${doneInUnit}/${totalInUnit}</small>
              </div>
              <div class="unit-header-right">
                <span class="badge ${doneInUnit === totalInUnit ? 'badge-green' : 'badge-blue'}">${doneInUnit}/${totalInUnit}</span>
                <span>${collapsed ? '▸' : '▾'}</span>
              </div>
            </button>
            ${collapsed ? '' : `
              <ul class="topic-list">
                ${filteredItems.map(item => {
                  const isStudied = Boolean(state.studied[item.id]);
                  const needsRev = Boolean(state.revised[item.id]?.needsReview);
                  const isStarred = Boolean(state.bookmarks[item.id]);
                  return `
                    <li class="topic-row ${isStudied ? 'studied' : ''}">
                      <div class="topic-left">
                        <input type="checkbox" data-check-topic="${esc(item.id)}" ${isStudied ? 'checked' : ''} aria-label="${esc(item.title.ta)}">
                        <div>
                          <button class="topic-title-btn" data-open-lesson="${esc(item.id)}">${esc(getLabel(item.title))}</button>
                          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:3px;">
                            <span class="muted" style="font-size:0.75rem;">${esc(item.id)}</span>
                            ${needsRev ? '<span class="badge badge-amber">மீள்பார்வை</span>' : ''}
                            ${item.extraPractice ? '<span class="badge badge-amber">கூடுதல் பயிற்சி</span>' : ''}
                            ${state.topicNotes[item.id] ? '<span class="badge badge-blue">குறிப்பு உண்டு</span>' : ''}
                          </div>
                        </div>
                      </div>
                      <div class="topic-actions">
                        <button class="btn btn-soft btn-sm" data-open-lesson="${esc(item.id)}">படி</button>
                        <button class="star-btn" data-star-topic="${esc(item.id)}" title="சேமி">${isStarred ? '★' : '☆'}</button>
                      </div>
                    </li>
                  `;
                }).join('')}
              </ul>
              <div style="padding:10px 18px;border-top:1px solid var(--line);background:var(--surface-soft);display:flex;justify-content:flex-end;">
                <button class="btn btn-soft btn-sm" data-unit-quiz="${esc(unit.id)}">📝 ${esc(unit.code)} பயிற்சி வினாக்கள்</button>
              </div>
            `}
          </article>
        `;
      })
    ).join('');

    mainEl.innerHTML = `
      <div class="card">
        <div class="card-head">
          <div>
            <h2>பாடத்திட்டம் &amp; தினசரிப் படிப்பு</h2>
            <p class="muted">பாடக்குறிப்புகள், கேள்வி–பதில்கள், பயிற்சி, தேர்வு எனத் தனித்தனியாகத் தேர்வு செய்யலாம்.</p>
          </div>
        </div>
        <div class="tabs">
          <button class="tab-btn ${studyFilter.subject === 'ALL' ? 'active' : ''}" data-subtab="ALL">அனைத்தும்</button>
          <button class="tab-btn ${studyFilter.subject === 'TAMIL' ? 'active' : ''}" data-subtab="TAMIL">தமிழ் (34)</button>
          <button class="tab-btn ${studyFilter.subject === 'GENERAL_STUDIES' ? 'active' : ''}" data-subtab="GENERAL_STUDIES">பொது அறிவு (43)</button>
          <button class="tab-btn ${studyFilter.subject === 'APTITUDE_MENTAL_ABILITY' ? 'active' : ''}" data-subtab="APTITUDE_MENTAL_ABILITY">திறனறிவு (16 அதிகாரப்பூர்வம் + 4 கூடுதல் பயிற்சி)</button>
          <button class="tab-btn ${studyFilter.subject === 'GENERAL_ENGLISH' ? 'active' : ''}" data-subtab="GENERAL_ENGLISH">General English · தகுதியுள்ளவர்</button>
        </div>
        <div class="tabs study-mode-tabs" aria-label="படிப்பு வகை">
          <button class="tab-btn ${studyFilter.mode === 'notes' ? 'active' : ''}" data-study-mode="notes">📖 குறிப்புகள்</button>
          <button class="tab-btn ${studyFilter.mode === 'qa' ? 'active' : ''}" data-study-mode="qa">💬 கேள்வி / பதில்</button>
          <button class="tab-btn ${studyFilter.mode === 'all' ? 'active' : ''}" data-study-mode="all">அனைத்தும்</button>
        </div>
        <div class="toolbar">
          <input class="input" id="studySearch" type="search" value="${esc(studyFilter.query)}" placeholder="தலைப்பு, எண் (TA-U1-01) அல்லது தலைப்புச் சொல் தேடுங்கள்…">
          <select class="select" id="studyStatus">
            <option value="all" ${studyFilter.status === 'all' ? 'selected' : ''}>எல்லாத் தலைப்புகளும்</option>
            <option value="todo" ${studyFilter.status === 'todo' ? 'selected' : ''}>படிக்க வேண்டியவை</option>
            <option value="revise" ${studyFilter.status === 'revise' ? 'selected' : ''}>மீள்பார்வை தேவை</option>
            <option value="saved" ${studyFilter.status === 'saved' ? 'selected' : ''}>சேமித்தவை ★</option>
          </select>
        </div>
      </div>

      ${studyFilter.subject === 'GENERAL_ENGLISH' ? `<div class="notice"><strong>தகுதியுள்ள தேர்வர்களுக்கான மாற்று வழி.</strong> Board/University-ல் English மட்டும் படித்த மாற்றுத்திறனாளி candidates (disability percentage எதுவாக இருந்தாலும்) தேவையான விவரங்களையும் சான்றிதழையும் சமர்ப்பித்தால் இதைத் தேர்வு செய்யலாம். <a href="https://tnpsc.gov.in/document/english/group_english.pdf" target="_blank" rel="noopener">அதிகாரப்பூர்வ notification பார்க்கவும்</a>.</div>` : ''}
      ${studyFilter.mode === 'qa'
        ? `<section class="qa-feed" aria-label="கேள்வி மற்றும் பதில்கள்">${qaHtml || '<div class="card"><p class="muted">இந்தப் பாடத்தில் கேள்வி/பதில் இல்லை.</p></div>'}</section>`
        : (unitsHtml || '<div class="card"><p class="muted">தேடிய தலைப்புகள் கிடைக்கவில்லை.</p></div>')}
    `;

    mainEl.querySelectorAll('[data-subtab]').forEach(btn => {
      btn.addEventListener('click', () => {
        studyFilter.subject = btn.dataset.subtab;
        studyFilter.unitIds = null;
        renderStudy();
      });
    });

    mainEl.querySelectorAll('[data-study-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        studyFilter.mode = btn.dataset.studyMode;
        renderStudy();
      });
    });

    mainEl.querySelectorAll('[data-show-qa-options]').forEach(btn => {
      btn.addEventListener('click', () => {
        const options = mainEl.querySelector(`[data-qa-options="${btn.dataset.showQaOptions}"]`);
        if (!options) return;
        options.hidden = !options.hidden;
        btn.setAttribute('aria-expanded', String(!options.hidden));
        btn.querySelector('span').textContent = options.hidden ? '⌄' : '⌃';
        btn.firstChild.textContent = options.hidden
          ? (lang === 'en' ? 'Show all options ' : 'அனைத்து விடைகளையும் காண்க ')
          : (lang === 'en' ? 'Hide options ' : 'விடைகளை மறைக்க ');
      });
    });

    const searchInput = mainEl.querySelector('#studySearch');
    searchInput.addEventListener('input', () => {
      studyFilter.query = searchInput.value;
      const pos = searchInput.selectionStart;
      renderStudy();
      const ref = mainEl.querySelector('#studySearch');
      if (ref) {
        ref.focus();
        ref.setSelectionRange(pos, pos);
      }
    });

    mainEl.querySelector('#studyStatus').addEventListener('change', e => {
      studyFilter.status = e.target.value;
      renderStudy();
    });

    mainEl.querySelectorAll('[data-toggle-unit]').forEach(btn => {
      btn.addEventListener('click', () => {
        const uid = btn.dataset.toggleUnit;
        if (studyFilter.collapsedUnits.has(uid)) studyFilter.collapsedUnits.delete(uid);
        else studyFilter.collapsedUnits.add(uid);
        renderStudy();
      });
    });

    mainEl.querySelectorAll('[data-check-topic]').forEach(box => {
      box.addEventListener('change', async () => {
        const tid = box.dataset.checkTopic;
        if (box.checked) {
          state.studied[tid] = new Date().toISOString();
          touchActiveDate(state);
        } else {
          delete state.studied[tid];
        }
        await saveState(state);
        updateSidebarStats();
        renderStudy();
      });
    });

    mainEl.querySelectorAll('[data-star-topic]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const tid = btn.dataset.starTopic;
        if (state.bookmarks[tid]) delete state.bookmarks[tid];
        else state.bookmarks[tid] = true;
        await saveState(state);
        toast(state.bookmarks[tid] ? 'தலைப்பு சேமிக்கப்பட்டது' : 'சேமிப்பிலிருந்து நீக்கப்பட்டது');
        renderStudy();
      });
    });

    mainEl.querySelectorAll('[data-open-lesson]').forEach(btn => {
      btn.addEventListener('click', () => openLessonModal(btn.dataset.openLesson, studyFilter.mode));
    });

    mainEl.querySelectorAll('[data-unit-quiz]').forEach(btn => {
      btn.addEventListener('click', () => {
        setNavActive('test');
        renderView();
        testCtrl.launchUnitQuiz(btn.dataset.unitQuiz);
      });
    });
  }

  // View 3: Test Center
  function renderTestSetup() {
    if (!testSetup) {
      testSetup = { subjectId: 'TAMIL', bookTitle: 'பொதுத்தமிழ்', unitIds: data.studySubjects.find(s => s.id === 'TAMIL').units.map(unit => unit.id), selectedUnitIds: new Set() };
    }
    const subject = data.studySubjects.find(item => item.id === testSetup.subjectId);
    const units = (subject?.units || []).filter(unit => testSetup.unitIds.includes(unit.id));
    const counts = new Map(units.map(unit => [unit.id, data.questions.filter(question => question.subjectId === testSetup.subjectId && question.unitId === unit.id).length]));
    const available = units.filter(unit => testSetup.selectedUnitIds.has(unit.id)).reduce((sum, unit) => sum + (counts.get(unit.id) || 0), 0);
    const minCount = Math.min(10, Math.max(1, available));
    const currentCount = Math.max(minCount, Math.min(testSetup.questionCount || minCount, available || minCount));
    testSetup.questionCount = currentCount;

    mainEl.innerHTML = `
      <section class="test-setup-page">
        <div class="test-setup-header"><button class="test-back-button" id="backTestSetupBtn" aria-label="முந்தைய பக்கம்">←</button><div><span class="eyebrow">TNPSC GROUP IV · தேர்வு அமைப்பு</span><h1>${esc(testSetup.bookTitle)}</h1></div></div>
        <h2>பாடத்தலைப்புகள் தேர்வு</h2>
        <p class="muted">தேர்வில் சேர்க்க வேண்டிய அலகுகளைத் தேர்ந்தெடுக்கவும். ஒவ்வொரு வினாவும் அதிகாரப்பூர்வ Group IV பாடத்தலைப்புடன் இணைக்கப்பட்டுள்ளது.</p>
        <div class="test-unit-select-list">
          ${units.map(unit => {
            const checked = testSetup.selectedUnitIds.has(unit.id);
            const count = counts.get(unit.id) || 0;
            return `<label class="test-unit-select-row ${checked ? 'selected' : ''}">
              <input type="checkbox" data-test-unit="${esc(unit.id)}" ${checked ? 'checked' : ''} ${count ? '' : 'disabled'}>
              <span class="test-unit-select-copy"><strong>${esc(unit.code)} · ${esc(unit.title.ta)}</strong><small>கிடைக்கும் வினாக்கள்: ${count}</small></span>
              <span class="test-unit-check" aria-hidden="true">${checked ? '✓' : ''}</span>
            </label>`;
          }).join('')}
        </div>
        <div class="test-count-control">
          <label for="testQuestionCount">வினாக்கள் எண்ணிக்கை</label>
          <strong id="testQuestionCountValue">${currentCount}</strong>
          <input id="testQuestionCount" type="range" min="${minCount}" max="${Math.max(minCount, available)}" value="${currentCount}" ${available ? '' : 'disabled'}>
          <div class="test-count-range"><span>${minCount}</span><span>${available}</span></div>
        </div>
        <button class="btn btn-primary test-start-button" id="startSelectedTestBtn" ${available ? '' : 'disabled'}>தேர்வு தொடங்கு</button>
        <p class="test-setup-footnote">இந்தத் தேர்வு Group IV practice question bank-இலிருந்து உருவாக்கப்படும். விடை விளக்கங்கள் தேர்வு முடிவில் கிடைக்கும்.</p>
      </section>`;

    mainEl.querySelector('#backTestSetupBtn').addEventListener('click', () => navigate('home'));
    mainEl.querySelectorAll('[data-test-unit]').forEach(input => input.addEventListener('change', () => {
      if (input.checked) testSetup.selectedUnitIds.add(input.dataset.testUnit);
      else testSetup.selectedUnitIds.delete(input.dataset.testUnit);
      renderTestSetup();
    }));
    const countSlider = mainEl.querySelector('#testQuestionCount');
    countSlider.addEventListener('input', () => {
      testSetup.questionCount = Number(countSlider.value);
      mainEl.querySelector('#testQuestionCountValue').textContent = countSlider.value;
    });
    mainEl.querySelector('#startSelectedTestBtn').addEventListener('click', () => {
      const selectedIds = data.questions
        .filter(question => question.subjectId === testSetup.subjectId && testSetup.selectedUnitIds.has(question.unitId))
        .map(question => question.id);
      setNavActive('test');
      currentView = 'test';
      renderView();
      testCtrl.launchSelectedQuestions(selectedIds, testSetup.questionCount, `${testSetup.bookTitle} · அலகுத் தேர்வு`);
    });
  }

  function renderTest() {
    testCtrl.renderInto(mainEl);
  }

  // View 4: Planner, Revision & Analytics
  function renderPlanner() {
    const revTopics = data.orderedTopics.filter(t => state.revised[t.id]?.needsReview);
    const totalAttempts = state.attempts.length;
    const avgPct = totalAttempts
      ? Math.round(state.attempts.reduce((acc, a) => acc + (a.total ? (a.correct * 100) / a.total : 0), 0) / totalAttempts)
      : 0;

    mainEl.innerHTML = `
      <div class="grid-2">
        <div class="card">
          <div class="card-head">
            <h3>இன்றைய படிப்பு இலக்குகள்</h3>
          </div>
          <div class="toolbar" style="margin-bottom:8px;">
            <input class="input" id="newTaskInput" type="text" placeholder="உதாரணம்: இலக்கணம் அலகு 1 + 20 வினாக்கள்">
            <button class="btn btn-primary" id="addTaskBtn">சேர்</button>
          </div>
          <div id="tasksBox">
            ${state.tasks.length ? state.tasks.map((t, i) => `
              <div class="task-row">
                <label>
                  <input type="checkbox" data-task-idx="${i}" ${t.done ? 'checked' : ''} style="accent-color:var(--teal);width:17px;height:17px;">
                  <span>${esc(t.text)}</span>
                </label>
                <button class="btn btn-soft btn-sm" data-del-task="${i}" aria-label="நீக்கு">×</button>
              </div>
            `).join('') : '<p class="muted">இன்றைய படிப்பு இலக்குகளை இங்கே சேர்க்கவும்.</p>'}
          </div>
        </div>

        <div class="card">
          <div class="card-head">
            <h3>மீள்பார்வைப் பட்டியல் (${revTopics.length})</h3>
          </div>
          ${revTopics.length ? revTopics.map(t => `
            <div class="task-row">
              <span>${esc(t.id)} · ${esc(getLabel(t.title))}</span>
              <div style="display:flex;gap:6px;">
                <button class="btn btn-soft btn-sm" data-open-rev="${esc(t.id)}">படி</button>
                <button class="btn btn-primary btn-sm" data-done-rev="${esc(t.id)}">✓</button>
              </div>
            </div>
          `).join('') : '<p class="muted">மீள்பார்வைக்குக் குறிக்கப்பட்ட தலைப்புகள் இல்லை. பாடத்தைத் திறந்து 🔁 குறியிடலாம்.</p>'}
        </div>
      </div>

      <div class="card">
        <div class="card-head">
          <h3>பொதுப் படிப்புக் குறிப்புகள்</h3>
          <button class="btn btn-primary btn-sm" id="saveGeneralNotesBtn">குறிப்பைச் சேமி</button>
        </div>
        <textarea class="textarea" id="generalNotesInput" rows="4" style="width:100%;" placeholder="தினசரி நடப்பு நிகழ்வுகள், குறள்கள், முக்கிய ஆண்டுகள்…">${esc(state.generalNotes)}</textarea>
      </div>

      <div class="card">
        <div class="card-head">
          <h3>தேர்வு வரலாறு &amp; செயல்திறன் (${totalAttempts} தேர்வுகள் · சராசரி ${avgPct}%)</h3>
        </div>
        ${totalAttempts ? `
          <div style="display:grid;gap:8px;">
            ${state.attempts.slice(0, 15).map(a => {
              const pct = a.total ? Math.round((a.correct * 100) / a.total) : 0;
              const dt = new Date(a.date).toLocaleDateString('ta-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
              return `
                <div class="task-row">
                  <div>
                    <strong>${esc(a.title)}</strong>
                    <div class="muted">${esc(dt)} ${a.tamilQualified === true ? '· தமிழ் 40% தேர்ச்சி ✓' : (a.tamilQualified === false ? '· தமிழ் 40% குறைவு ✗' : '')}</div>
                  </div>
                  <span class="badge ${pct >= 60 ? 'badge-green' : 'badge-amber'}">${a.correct}/${a.total} (${pct}%)</span>
                </div>
              `;
            }).join('')}
          </div>
        ` : '<p class="muted">நீங்கள் எழுதும் அனைத்துத் தேர்வுகளின் மதிப்பெண்களும் இங்கே பதிவாகும்.</p>'}
      </div>

      <div class="card">
        <div class="card-head">
          <h3>தரவு காப்புப் பிரதி (Backup &amp; Restore)</h3>
        </div>
        <p class="muted">உங்கள் படிப்பு முன்னேற்றம், குறிப்புகள், தவறுகள் மற்றும் தேர்வு வரலாற்றை JSON கோப்பாகச் சேமிக்கலாம் அல்லது மீட்டெடுக்கலாம்.</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:10px;">
          <button class="btn btn-soft" id="exportBackupBtn">⬇ காப்புப் பிரதி எடு (Export)</button>
          <label class="btn btn-soft" style="cursor:pointer;">
            ⬆ மீட்டெடு (Import)
            <input type="file" id="importBackupInput" accept="application/json" hidden>
          </label>
          <button class="btn btn-danger" id="resetProgressBtn">அனைத்துத் தரவையும் அழி</button>
        </div>
      </div>
    `;

    const addTask = async () => {
      const inp = mainEl.querySelector('#newTaskInput');
      const text = inp.value.trim();
      if (!text) return;
      state.tasks.push({ id: `t-${Date.now()}`, text, done: false, createdAt: new Date().toISOString() });
      await saveState(state);
      renderPlanner();
    };
    mainEl.querySelector('#addTaskBtn').addEventListener('click', addTask);
    mainEl.querySelector('#newTaskInput').addEventListener('keydown', e => {
      if (e.key === 'Enter') addTask();
    });

    mainEl.querySelectorAll('[data-task-idx]').forEach(box => {
      box.addEventListener('change', async () => {
        const idx = Number(box.dataset.taskIdx);
        if (state.tasks[idx]) {
          state.tasks[idx].done = box.checked;
          if (box.checked) touchActiveDate(state);
          await saveState(state);
          updateSidebarStats();
        }
      });
    });

    mainEl.querySelectorAll('[data-del-task]').forEach(btn => {
      btn.addEventListener('click', async () => {
        state.tasks.splice(Number(btn.dataset.delTask), 1);
        await saveState(state);
        renderPlanner();
      });
    });

    mainEl.querySelectorAll('[data-open-rev]').forEach(btn => {
      btn.addEventListener('click', () => openLessonModal(btn.dataset.openRev));
    });

    mainEl.querySelectorAll('[data-done-rev]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const tid = btn.dataset.doneRev;
        const cur = state.revised[tid] || { count: 0 };
        state.revised[tid] = { count: cur.count + 1, lastAt: new Date().toISOString(), needsReview: false };
        touchActiveDate(state);
        await saveState(state);
        updateSidebarStats();
        toast('மீள்பார்வை முடிந்தது எனக் குறிக்கப்பட்டது');
        renderPlanner();
      });
    });

    mainEl.querySelector('#saveGeneralNotesBtn').addEventListener('click', async () => {
      state.generalNotes = mainEl.querySelector('#generalNotesInput').value;
      await saveState(state);
      toast('பொதுக் குறிப்பு சேமிக்கப்பட்டது');
    });

    mainEl.querySelector('#exportBackupBtn').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `tnpsc-g4-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast('Backup JSON பதிவிறக்கப்பட்டது');
    });

    mainEl.querySelector('#importBackupInput').addEventListener('change', async e => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        if (!parsed || typeof parsed !== 'object' || parsed.schemaVersion !== 1) {
          throw new Error('தவறான backup கோப்பு');
        }
        state = parsed;
        await saveState(state);
        updateSidebarStats();
        toast('தரவு வெற்றிகரமாக மீட்டெடுக்கப்பட்டது!');
        renderPlanner();
      } catch (err) {
        toast(`மீட்டெடுக்க முடியவில்லை: ${err.message}`);
      }
    });

    mainEl.querySelector('#resetProgressBtn').addEventListener('click', async () => {
      if (!confirm('படிப்பு முன்னேற்றம், குறிப்புகள், தேர்வு வரலாறு அனைத்தையும் நிரந்தரமாக அழிக்கவா?')) return;
      state.studied = {};
      state.revised = {};
      state.bookmarks = {};
      state.topicNotes = {};
      state.tasks = [];
      state.generalNotes = '';
      state.mistakes = {};
      state.attempts = [];
      state.activeDates = [];
      state.activeMock = null;
      await saveState(state);
      updateSidebarStats();
      toast('அனைத்துத் தரவும் அழிக்கப்பட்டது');
      renderPlanner();
    });
  }

  // View 5: Exam Info & Source Transparency
  function renderInfo() {
    const scheme = data.syllabus.exam.scheme;
    mainEl.innerHTML = `
      <div class="card">
        <div class="card-head">
          <h2>TNPSC Group 4 தேர்வு முறை (CCSE-IV)</h2>
          <span class="badge badge-blue">அறிவிப்பு 11/2026</span>
        </div>
        <div class="stats-grid">
          <div class="stat-tile"><small>மொத்த வினாக்கள்</small><strong>${scheme.questions}</strong><span class="sub">ஒரே OMR தாள்</span></div>
          <div class="stat-tile"><small>மொத்த மதிப்பெண்கள்</small><strong>${scheme.marks}</strong><span class="sub">1 வினா = ${scheme.marksPerQuestion} மதிப்பெண்</span></div>
          <div class="stat-tile"><small>தேர்வு நேரம்</small><strong>3 மணி</strong><span class="sub">${scheme.durationMinutes} நிமிடங்கள்</span></div>
          <div class="stat-tile"><small>தமிழ் தகுதி வரம்பு</small><strong>${scheme.partAQualifyingPercent}% (${scheme.partAQualifyingMarks})</strong><span class="sub">குறைந்தபட்சம் மொத்தம் ${scheme.minimumQualifyingMarksOverall}</span></div>
        </div>
        <div class="notice" style="margin-bottom:0;">
          <strong>விதி 6.1 (தமிழ் தகுதி மற்றும் மதிப்பீட்டுத் தேர்வு):</strong> பகுதி A தமிழில் குறைந்தபட்சம் 40% (60/150 மதிப்பெண்கள்) பெற்றால் மட்டுமே பகுதி B (பொது அறிவு 75) மற்றும் பகுதி C (திறனறிவு 25) மதிப்பீடு செய்யப்படும். மொத்த 300 மதிப்பெண்களே தரவரிசைக்குக் கணக்கிடப்படும்.
        </div>
      </div>

      <div class="card">
        <h3>தினசரி தயாரிப்பு வழிகாட்டி</h3>
        <div class="grid-3">
          <div class="stat-tile"><strong>1 · பாடம் படி</strong><small>தினமும் 1–2 தலைப்புகளைப் பாடக் குறிப்புகளுடன் படித்து முடித்ததாகக் குறிக்கவும்.</small></div>
          <div class="stat-tile"><strong>2 · வினா பயிற்சி</strong><small>படித்த உடனே அந்த அலகில் பயிற்சி வினாக்கள் மற்றும் தினசரி 20-வினா தேர்வு எழுதவும்.</small></div>
          <div class="stat-tile"><strong>3 · மீள்பார்வை &amp; மாதிரித் தேர்வு</strong><small>தவறுகள் தொகுப்பை மறுபயிற்சி செய்து வாரம் ஒருமுறை 200-வினா மாதிரித் தேர்வு எழுதவும்.</small></div>
        </div>
      </div>

      <div class="card">
        <h3>ஆதாரம் மற்றும் சரிபார்ப்பு நிலை</h3>
        <ul class="lesson-list">
          <li><strong>அலகுப் பட்டியல் நிலை:</strong> ${esc(data.syllabus.exam.sourceNote.ta)}</li>
          <li><strong>வினா வங்கி நிலை:</strong> இதில் உள்ள ${data.questions.length} வினாக்களும் பயிற்சிக்காக உருவாக்கப்பட்ட Original Practice Questions ஆகும்; முந்தைய ஆண்டு வினாத்தாள்களாகக் கருத வேண்டாம்.</li>
          <li><strong>General English (Clause 6.2):</strong> English மட்டும் படித்த மாற்றுத்திறனாளி தேர்வர்கள் (disability percentage எதுவாக இருந்தாலும்), தேவையான விவரங்களையும் சான்றிதழையும் சமர்ப்பித்து, 60/150 தகுதி மதிப்பெண்ணுடன் General English தேர்வு செய்யலாம். இந்த app-ல் syllabus, lessons, practice மற்றும் full-mock route சேர்க்கப்பட்டுள்ளன. Clause 6.2 “translation part இல்லை” என்கிறது; Annexure III Unit VI-ல் Translation (5) உள்ளது. TNPSC clarification இல்லாததால் முரண்பாடு தீர்க்கப்படாததாகவே குறிக்கப்பட்டுள்ளது.</li>
          <li><strong>அதிகாரப்பூர்வ TNPSC அறிவிப்புகள்:</strong> <a href="https://apply.tnpscexams.in/notification?app_id=UElZMDAwMDAwMQa" target="_blank" rel="noopener">apply.tnpscexams.in</a></li>
        </ul>
      </div>
    `;
  }

  function renderView() {
    if (currentView === 'home') renderHome();
    else if (currentView === 'study') renderStudy();
    else if (currentView === 'testSetup') renderTestSetup();
    else if (currentView === 'test') renderTest();
    else if (currentView === 'planner') renderPlanner();
    else if (currentView === 'info') renderInfo();
  }

  // Global button bindings
  document.querySelectorAll('[data-nav]').forEach(btn => {
    btn.addEventListener('click', e => {
      e.preventDefault();
      navigate(btn.dataset.nav);
    });
  });

  document.getElementById('themeBtn').addEventListener('click', () => {
    applyTheme(!document.body.classList.contains('dark-mode'));
  });

  document.getElementById('langBtn').addEventListener('click', () => {
    lang = lang === 'ta' ? 'en' : 'ta';
    prefs.setLang(lang);
    applyUiStrings();
    setNavActive(currentView);
    renderView();
    toast(lang === 'ta' ? 'தமிழ் தலைப்புகள்' : 'English syllabus titles');
  });

  updateSidebarStats();
  renderView();
})();






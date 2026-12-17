const DB_NAME = 'tnpsc-g4-db';
const DB_VERSION = 1;
const STORE_NAME = 'state';
const STATE_KEY = 'appState';

const DEFAULT_STATE = {
  schemaVersion: 1,
  studied: {},       // { [topicId]: isoDateString }
  revised: {},       // { [topicId]: { count, lastAt, needsReview } }
  bookmarks: {},     // { [topicId]: true }
  topicNotes: {},    // { [topicId]: string }
  tasks: [],         // [{ id, text, done, createdAt }]
  generalNotes: '',
  mistakes: {},      // { [questionId]: { count, lastWrongAt } }
  attempts: [],      // [{ id, mode, title, date, correct, total, marks, maxMarks, tamilCorrect, tamilTotal, tamilQualified, bySubject, durationSec }]
  activeDates: [],   // ['YYYY-MM-DD', ...]
  activeMock: null   // saved in-progress mock session
};

function todayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function openDB() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function readLegacyLocalStorage() {
  const get = (k, fallback) => {
    try {
      const raw = localStorage.getItem(`g4-${k}`);
      return raw === null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  };
  const tasks = (get('tasks', []) || []).map((t, idx) => ({
    id: `legacy-${idx}-${Date.now()}`,
    text: String(t.text || ''),
    done: Boolean(t.done),
    createdAt: new Date().toISOString()
  })).filter(t => t.text);
  const generalNotes = String(get('notes', '') || '');
  const lastQuiz = get('lastQuiz', null);
  const attempts = [];
  if (lastQuiz && typeof lastQuiz.score === 'number') {
    attempts.push({
      id: `legacy-quiz-${Date.now()}`,
      mode: 'practice',
      title: 'முந்தைய பயிற்சி தேர்வு',
      date: lastQuiz.date || new Date().toISOString(),
      correct: lastQuiz.score,
      total: lastQuiz.total || 10,
      marks: Number((lastQuiz.score * 1.5).toFixed(1)),
      maxMarks: Number(((lastQuiz.total || 10) * 1.5).toFixed(1)),
      tamilQualified: null,
      bySubject: {},
      durationSec: 0
    });
  }
  return { tasks, generalNotes, attempts };
}

export const prefs = {
  getTheme() {
    try { return JSON.parse(localStorage.getItem('g4-theme')) || 'light'; } catch { return 'light'; }
  },
  setTheme(val) {
    try { localStorage.setItem('g4-theme', JSON.stringify(val)); } catch {}
  },
  getLang() {
    try { return localStorage.getItem('g4-lang') || 'ta'; } catch { return 'ta'; }
  },
  setLang(val) {
    try { localStorage.setItem('g4-lang', val); } catch {}
  }
};

export async function loadState() {
  let saved = null;
  try {
    const db = await openDB();
    saved = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(STATE_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
  } catch {
    try {
      const raw = localStorage.getItem('g4-state-fallback');
      if (raw) saved = JSON.parse(raw);
    } catch {}
  }

  if (!saved) {
    const legacy = readLegacyLocalStorage();
    const initial = {
      ...structuredClone(DEFAULT_STATE),
      tasks: legacy.tasks,
      generalNotes: legacy.generalNotes,
      attempts: legacy.attempts
    };
    await saveState(initial);
    return initial;
  }

  return {
    ...structuredClone(DEFAULT_STATE),
    ...saved,
    studied: saved.studied || {},
    revised: saved.revised || {},
    bookmarks: saved.bookmarks || {},
    topicNotes: saved.topicNotes || {},
    tasks: Array.isArray(saved.tasks) ? saved.tasks : [],
    mistakes: saved.mistakes || {},
    attempts: Array.isArray(saved.attempts) ? saved.attempts : [],
    activeDates: Array.isArray(saved.activeDates) ? saved.activeDates : []
  };
}

export async function saveState(state) {
  try {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(state, STATE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    try { localStorage.setItem('g4-state-fallback', JSON.stringify(state)); } catch {}
  }
}

export function touchActiveDate(state) {
  const key = todayKey();
  if (!state.activeDates.includes(key)) {
    state.activeDates.push(key);
    if (state.activeDates.length > 365) {
      state.activeDates = state.activeDates.slice(-365);
    }
  }
}

export function getStreakCount(activeDates = []) {
  if (!activeDates.length) return 0;
  const set = new Set(activeDates);
  const d = new Date();
  if (!set.has(todayKey(d))) {
    d.setDate(d.getDate() - 1);
    if (!set.has(todayKey(d))) return 0;
  }
  let streak = 0;
  while (set.has(todayKey(d))) {
    streak++;
    d.setDate(d.getDate() - 1);
  }
  return streak;
}

export function studiedToday(state) {
  const key = todayKey();
  return state.activeDates.includes(key);
}

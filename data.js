async function fetchJson(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`Failed to load ${path}: ${res.status}`);
  return res.json();
}

export async function loadAppData() {
  const [syllabus, englishAlternative, lessonsTa, lessonsGs, lessonsAm, lessonsEn, qTa, qGs, qAm, qEn, englishTranslations] = await Promise.all([
    fetchJson('./data/syllabus.json'),
    fetchJson('./data/syllabus-english.json'),
    fetchJson('./data/lessons-tamil.json'),
    fetchJson('./data/lessons-gs.json'),
    fetchJson('./data/lessons-aptitude.json'),
    fetchJson('./data/lessons-english.json'),
    fetchJson('./data/questions-tamil.json'),
    fetchJson('./data/questions-gs.json'),
    fetchJson('./data/questions-aptitude.json'),
    fetchJson('./data/questions-english.json'),
    fetchJson('./data/translations-en.json')
  ]);

  syllabus.englishAlternative = englishAlternative;
  const lessons = { ...lessonsTa, ...lessonsGs, ...lessonsAm, ...lessonsEn };
  const translationMap = new Map(Object.entries(englishTranslations));
  const questions = [...qTa, ...qGs, ...qAm, ...qEn].map(q => ({ ...q, ...(translationMap.get(q.id) || {}) }));
  const studySubjects = [...syllabus.subjects, englishAlternative];
  const topicMap = new Map();
  const unitMap = new Map();
  const orderedTopics = [];

  for (const subject of syllabus.subjects) {
    for (const unit of subject.units) {
      unitMap.set(unit.id, { ...unit, subject });
      for (const item of unit.items) {
        const enriched = { ...item, unit, subject };
        topicMap.set(item.id, enriched);
        orderedTopics.push(enriched);
      }
    }
  }

  // Keep the conditional English route navigable, while its progress remains separate
  // from the standard three-subject syllabus completion percentage.
  for (const unit of englishAlternative.units) {
    unitMap.set(unit.id, { ...unit, subject: englishAlternative });
    for (const item of unit.items) {
      topicMap.set(item.id, { ...item, unit, subject: englishAlternative });
    }
  }

  const questionMap = new Map(questions.map(q => [q.id, q]));

  return {
    syllabus,
    englishAlternative,
    studySubjects,
    lessons,
    questions,
    questionsBySubject: {
      TAMIL: questions.filter(q => q.subjectId === 'TAMIL'),
      GENERAL_STUDIES: questions.filter(q => q.subjectId === 'GENERAL_STUDIES'),
      APTITUDE_MENTAL_ABILITY: questions.filter(q => q.subjectId === 'APTITUDE_MENTAL_ABILITY'),
      GENERAL_ENGLISH: questions.filter(q => q.subjectId === 'GENERAL_ENGLISH')
    },
    topicMap,
    unitMap,
    orderedTopics,
    questionMap
  };
}
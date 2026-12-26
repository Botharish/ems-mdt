import { DAY, HOUR, ME, fail, find, grades, nextId, now, ref } from './db.js';
import { meta } from './meta.js';

const lookup = (id) => (id ? ref(id) : null);

// ───────── Promotion exams ─────────
// The sample user already holds the top grade, so the sample adds one rank above it to make the exam playable.
const gradeLabel = (grade) => grades[grade]?.label ?? 'Director of Health Services';
const exam = (staffId, targetGrade, status, extra) => ({
  id: nextId(), staffId, fromGrade: targetGrade - 1, targetGrade, status, scheduledAt: null, score: null, examinerId: null, note: null, createdAt: now() - 2 * DAY, ...extra,
});
const exams = [
  exam(ME, 12, 'scheduled', { scheduledAt: now() - 10 * 60, examinerId: 2 }),
  exam(6, 4, 'requested', { createdAt: now() - 5 * HOUR }),
  exam(7, 3, 'requested', { createdAt: now() - 26 * HOUR }),
  exam(5, 6, 'scheduled', { scheduledAt: now() + 20 * HOUR, examinerId: 2 }),
  exam(4, 7, 'passed', { scheduledAt: now() - DAY, examinerId: 2, score: 90 }),
  exam(8, 2, 'failed', { scheduledAt: now() - 4 * DAY, examinerId: 3, score: 50, createdAt: now() - 6 * DAY }),
  exam(ME, 11, 'promoted', { scheduledAt: now() - 30 * DAY, examinerId: 2, score: 100, createdAt: now() - 33 * DAY }),
  exam(ME, 11, 'failed', { scheduledAt: now() - 41 * DAY, examinerId: 2, score: 60, createdAt: now() - 44 * DAY }),
];
const OPEN = ['requested', 'scheduled', 'in_progress', 'passed'];
const examView = ({ staffId, examinerId, ...rest }) => ({ ...rest, staff: ref(staffId), targetLabel: gradeLabel(rest.targetGrade), examiner: lookup(examinerId) });
const examsWith = (...statuses) => exams.filter((entry) => statuses.includes(entry.status)).map(examView);
const getExam = (id, ...statuses) => {
  const found = exams.find((entry) => entry.id === id) || fail('That exam no longer exists.');
  return statuses.includes(found.status) ? found : fail('This exam has already moved on. Open the page again.');
};
let retryAt = null;

const QUESTIONS = [
  ['What do you check first when you arrive on scene?', ['The patient\'s pulse', 'That the scene is safe', 'The patient\'s identity', 'The number of witnesses'], 1],
  ['What does the A stand for in the ABC assessment?', ['Alertness', 'Ambulance', 'Airway', 'Artery'], 2],
  ['How fast should chest compressions be for an adult?', ['100 to 120 per minute', '40 to 60 per minute', '70 to 80 per minute', '150 to 180 per minute'], 0],
  ['Which bleeding is the most dangerous?', ['Slow, dark oozing', 'A small scrape', 'A nosebleed', 'Bright red, spurting blood'], 3],
  ['A patient is unconscious but breathing normally, with no sign of injury. What position suits them?', ['Sitting up', 'Recovery position', 'Standing with support', 'Face down'], 1],
  ['What do you do with a suspected broken leg before transport?', ['Straighten it by force', 'Massage it', 'Splint it', 'Ask the patient to walk'], 2],
  ['Two patients need help. Who do you treat first?', ['The most critical one', 'The one who called', 'The one closest to you', 'The one you know'], 0],
  ['How do you cool a fresh burn?', ['With ice', 'With butter', 'With a dry cloth', 'With cool running water'], 3],
  ['What does radio code 10-5 mean?', ['Ambulance needed', 'On break', 'Message received', 'On scene'], 1],
  ['What belongs in every treatment report?', ['Your opinion of the patient', 'Rumours from the scene', 'The treatment you gave', 'The price of the medikit'], 2],
];

const promotion = {
  'promotion:overview': () => {
    const { grade } = find(ME);
    const mine = exams.filter((entry) => entry.staffId === ME);
    const open = mine.find((entry) => OPEN.includes(entry.status));
    return {
      current: { grade, label: gradeLabel(grade) },
      next: { grade: grade + 1, label: gradeLabel(grade + 1) },
      requirements: [
        { key: 'missions', label: 'Missions completed', current: 80, target: 80, unit: '%', done: true },
        { key: 'conduct', label: 'Active strikes', current: 0, target: 0, unit: '', done: true },
      ],
      eligible: true,
      retryAt,
      exam: open ? examView(open) : null,
      history: mine.filter((entry) => entry !== open).map(examView),
    };
  },
  'promotion:request': () => {
    if (retryAt > now()) fail('You have to wait before you request another exam.');
    if (exams.some((entry) => entry.staffId === ME && OPEN.includes(entry.status))) fail('You already have an open exam.');
    const added = exam(ME, 12, 'requested', { createdAt: now() });
    exams.unshift(added);
    return { id: added.id };
  },
  'promotion:board': () => examsWith(...OPEN),
  'promotion:start': ({ id }) => {
    const entry = getExam(id, 'scheduled');
    if (entry.scheduledAt > now()) fail('This exam has not opened yet.');
    entry.status = 'in_progress';
    return { id, questions: QUESTIONS.map(([text, options]) => ({ text, options })), endsAt: now() + meta.promotion.MinutesPerExam * 60 };
  },
  'promotion:submit': ({ id, answers }) => {
    const entry = getExam(id, 'in_progress');
    const right = QUESTIONS.filter(([, , solution], index) => answers[index] === solution).length;
    entry.score = Math.round((right / QUESTIONS.length) * 100);
    const passed = entry.score >= meta.promotion.PassMark;
    entry.status = passed ? 'passed' : 'failed';
    if (!passed) retryAt = now() + 60; // one minute, so the retry can be tried in the preview
    return { score: entry.score, passed, passMark: meta.promotion.PassMark };
  },
  'promotion:manage': () => ({
    requested: examsWith('requested'), scheduled: examsWith('scheduled', 'in_progress'), passed: examsWith('passed'), recent: examsWith('promoted', 'failed', 'rejected'),
  }),
  'promotion:schedule': ({ id, at }) => { Object.assign(getExam(id, 'requested'), { status: 'scheduled', scheduledAt: at, examinerId: ME }); return true; },
  'promotion:reject': ({ id, note }) => { Object.assign(getExam(id, 'requested', 'scheduled'), { status: 'rejected', note, examinerId: ME }); return true; },
  'promotion:promote': ({ id }) => {
    const entry = getExam(id, 'passed');
    entry.status = 'promoted';
    Object.assign(find(entry.staffId), { grade: entry.targetGrade, rank: gradeLabel(entry.targetGrade) });
    return true;
  },
};

// ───────── Cadets ─────────
const signed = (status, score, signedById, daysAgo, note = null) => ({ status, score, note, signedById, updatedAt: Math.floor(now() - daysAgo * DAY) });
const training = {
  8: {
    radio: signed('passed', 95, 3, 20), triage: signed('passed', 88, 3, 16), cpr: signed('passed', 92, 2, 11), trauma: signed('passed', 81, 3, 6),
    driving: signed('failed', 55, 2, 3, 'Clipped two cars at the junction. Practise with sirens first.'), reports: signed('requested', null, null, 0.1),
  },
  9: { radio: signed('passed', 90, 3, 5), triage: signed('requested', null, null, 0.3) },
};
const cadetIds = new Set([8, 9, 10]);
const evaluation = (staffId, evaluatorId, [medical, driving, communication, conduct], daysAgo, note) => ({ id: nextId(), staffId, evaluatorId, medical, driving, communication, conduct, note, createdAt: now() - daysAgo * DAY });
const evaluations = [
  evaluation(8, 2, [4, 2, 4, 5], 3, 'Calm with patients and clear on the radio. Needs more time behind the wheel before driving alone.'),
  evaluation(9, 3, [3, 3, 4, 4], 4, 'Good first ride-along. Knows the codes, still hesitates at triage.'),
  evaluation(8, 3, [4, 3, 3, 5], 14, 'Solid CPR under pressure at the pier.'),
];
const modulesFor = (id) => meta.trainingModules.map((module) => {
  const { signedById, ...result } = training[id]?.[module.key] || { status: 'not_started' };
  return { ...module, ...result, signedBy: lookup(signedById) };
});
const evaluationView = ({ staffId, evaluatorId, ...rest }) => ({ ...rest, staff: ref(staffId), evaluator: ref(evaluatorId) });
const mean = (list) => (list.length ? list.reduce((sum, value) => sum + value, 0) / list.length : null);

const cadets = {
  'cadets:list': () => [...cadetIds].map((id) => {
    const modules = modulesFor(id);
    const own = evaluations.filter((entry) => entry.staffId === id);
    return {
      staff: ref(id), total: modules.length,
      passed: modules.filter((module) => module.status === 'passed').length,
      requested: modules.filter((module) => module.status === 'requested').length,
      averageScore: mean(own.map((entry) => mean([entry.medical, entry.driving, entry.communication, entry.conduct]))),
      lastEvaluationAt: own[0]?.createdAt,
    };
  }),
  'cadets:get': ({ id }) => ({ staff: ref(id), modules: modulesFor(id), evaluations: evaluations.filter((entry) => entry.staffId === id).map(evaluationView) }),
  'cadets:evaluations': () => evaluations.map(evaluationView),
  'cadets:enroll': ({ staffId, enrolled }) => {
    find(staffId).cadet = enrolled;
    if (enrolled) cadetIds.add(staffId); else cadetIds.delete(staffId);
    return true;
  },
  'cadets:signoff': ({ id, key, status, score, note }) => { training[id] = { ...training[id], [key]: signed(status, score, ME, 0, note) }; return true; },
  'cadets:evaluate': ({ id, note, ...scores }) => {
    evaluations.unshift(evaluation(id, ME, [scores.medical, scores.driving, scores.communication, scores.conduct], 0, note));
    return true;
  },
};

// Shared with the Supervision Desk sample data.
export const openExamCount = () => examsWith('requested', 'passed').length;
export const requestedSignOffs = () => [...cadetIds].flatMap((id) => modulesFor(id)
  .filter((module) => module.status === 'requested')
  .map(({ key, label, updatedAt }) => ({ staff: ref(id), key, label, updatedAt })));

export default { ...promotion, ...cadets };

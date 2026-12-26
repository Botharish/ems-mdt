// Sample data for Awards, Leave, Mail, Court and Roster.
import { DAY, HOUR, ME, dayString, fail, find, grades, nextId, now, ref, staff, unread } from './db.js';
import { meta } from './meta.js';

const t = now();
const newest = (a, b) => b.createdAt - a.createdAt;
const text = (value, label) => (value || '').trim() || fail(`${label} is required.`);
const byId = (list, id) => list.find((item) => item.id === Number(id)) || fail('That entry no longer exists.');

// ───────── Awards ─────────

const awards = [
  [1, 'medic_month', 1, 2, 'Highest number of completed calls in the department this month.', 26 * DAY],
  [2, 'life_saver', 1, 2, 'Revived three patients after the Legion Square pile-up without waiting for backup.', 9 * DAY],
  [3, 'team_player', 4, 1, 'Covered two shifts for colleagues who were on sick leave.', 2 * DAY],
  [4, 'excellence', 3, 1, 'Led a six-hour surgery and wrote a report that other surgeons now use for training.', 5 * DAY],
  [5, 'life_saver', 6, 2, 'Pulled a driver out of the canal and restarted their pulse on scene.', 12 * DAY],
  [6, 'long_service', 2, 1, 'One full year with the department.', 20 * DAY],
].map(([id, type, to, by, citation, age]) => ({ id, type, to, by, citation, createdAt: t - age }));

const awardOut = ({ to, by, ...award }) => ({ ...award, staff: ref(to), givenBy: ref(by) });

const leaderboard = [[2, 31, 22], [3, 27, 19], [1, 24, 11], [4, 21, 14], [5, 15, 12], [6, 12, 6], [7, 9, 7], [8, 5, 3], [11, 2, 2]]; // staff id, calls, reports

// ───────── Leave ─────────

const leave = [
  { id: 1, who: 1, type: 'casual', from: dayString(-18), to: dayString(-17), days: 2, reason: 'Family function out of the city.', status: 'approved', by: 2, note: null, createdAt: t - 22 * DAY },
  { id: 2, who: 1, type: 'sick', from: dayString(3), to: dayString(3), days: 1, reason: 'Dental surgery in the morning.', status: 'pending', by: null, note: null, createdAt: t - 5 * HOUR },
  { id: 3, who: 1, type: 'vacation', from: dayString(-40), to: dayString(-34), days: 7, reason: 'Trip to Cayo Perico.', status: 'denied', by: 2, note: 'Too many surgeons away that week. Ask again for next month.', createdAt: t - 46 * DAY },
  { id: 4, who: 5, type: 'emergency', from: dayString(1), to: dayString(2), days: 2, reason: 'A relative has been admitted to hospital.', status: 'pending', by: null, note: null, createdAt: t - 2 * HOUR },
  { id: 5, who: 8, type: 'casual', from: dayString(4), to: dayString(6), days: 3, reason: 'Moving house.', status: 'pending', by: null, note: null, createdAt: t - 20 * HOUR },
  { id: 6, who: 7, type: 'vacation', from: dayString(5), to: dayString(8), days: 4, reason: 'Holiday with family.', status: 'approved', by: 1, note: null, createdAt: t - 3 * DAY },
];

const leaveOut = ({ who, by, ...request }) => ({ ...request, staff: ref(who), reviewedBy: by ? ref(by) : null });

// ───────── Mail ─────────

const mail = [
  [1, 2, 1, 'Night shift cover this weekend', 'We are two medics short on Saturday night.\n\nCan you approve overtime for Karthik and Priya? Both have said yes. I need an answer before Friday so I can post the shift plan.', false, 1 * HOUR],
  [2, 3, 1, 'Operating room 2 supplies', 'We used the last trauma kits in operating room 2 this morning. I have put the order in, but it needs your signature before the pharmacy will release it.', false, 6 * HOUR],
  [3, 5, 1, 'Leave request for a family emergency', 'I sent a leave request for tomorrow and the day after. My shifts are covered by Vikram.\n\nThank you.', true, 1 * DAY],
  [4, 11, 1, 'Court date for the Vinewood shooting', 'The clerk called. They want the treating medic and one supervisor at the hearing. The case is in the Court section.', true, 3 * DAY],
  [5, 1, 2, 'Monthly review', 'Please send me the call numbers for this month by Sunday evening.', true, 2 * DAY],
  [6, 1, 9, 'Welcome to the department', 'Welcome, Nila. Start with the Radio and dispatch module, then ask Meena to sign it off.', false, 4 * DAY],
].map(([id, from, to, subject, body, read, age]) => ({ id, from, to, subject, body, read, createdAt: t - age, hidden: [] }));

const countUnread = () => { unread.mail = mail.filter((item) => item.to === ME && !item.read && !item.hidden.includes(ME)).length; };
countUnread();

const mailOut = (item, withBody) => {
  const { id, subject, body, read, createdAt } = item;
  return { id, subject, preview: body.replace(/\s+/g, ' ').slice(0, 90), read, createdAt, from: ref(item.from), to: ref(item.to), ...(withBody && { body }) };
};
const myMail = (id) => {
  const item = byId(mail, id);
  return [item.from, item.to].includes(ME) && !item.hidden.includes(ME) ? item : fail('That message is not in your mailbox.');
};

// ───────── Court ─────────

const cases = [
  {
    id: 1, title: 'State v. Marcus Holt', hearingAt: t + 1 * DAY + 3 * HOUR, location: 'Courtroom 1, Rockford Hills', judge: 'Judge Eleanor Pike', status: 'scheduled', verdict: null,
    summary: 'Shooting outside a club in Vinewood. The court needs medical evidence on the victim\'s injuries, the time of treatment and the condition on arrival at the ER.',
    called: { 1: 'pending', 4: 'confirmed' },
    statements: [{ id: 1, who: 4, body: 'I arrived on scene at 21:14. The patient had one gunshot wound to the left shoulder and was conscious. I packed the wound and moved the patient to the ER by 21:32.', createdAt: t - 1 * DAY }],
  },
  {
    id: 2, title: 'Alvarez v. Redline Garage', hearingAt: t + 4 * DAY, location: 'Courtroom 3, Rockford Hills', judge: 'Judge Samuel Reyes', status: 'adjourned', verdict: null,
    summary: 'Civil claim for a workplace injury. A lift failed and broke the claimant\'s leg.',
    called: { 3: 'confirmed', 5: 'excused' }, statements: [],
  },
  {
    id: 3, title: 'State v. Dominic Shaw', hearingAt: t - 8 * DAY, location: 'Courtroom 1, Rockford Hills', judge: 'Judge Eleanor Pike', status: 'closed', verdict: 'Guilty of dangerous driving. The medical report was accepted as evidence.',
    summary: 'Hit and run on the Great Ocean Highway with two injured pedestrians.',
    called: { 1: 'confirmed', 6: 'confirmed' },
    statements: [{ id: 2, who: 1, body: 'Both patients had injuries consistent with a vehicle impact at high speed. One needed surgery the same night.', createdAt: t - 10 * DAY }],
  },
];

const caseOut = (item, full) => {
  const { id, title, hearingAt, location, judge, status, called, statements, summary, verdict } = item;
  return {
    id, title, hearingAt, location, judge, status,
    staff: Object.entries(called).map(([who, response]) => ({ ...ref(who), response })),
    statements: statements.length, mine: ME in called, response: called[ME] ?? null,
    ...(full && { summary, verdict, statementList: statements.map(({ who, ...entry }) => ({ ...entry, staff: ref(who) })) }),
  };
};

// ───────── Roster ─────────

const activity = { // minutes, calls, reports, rating, strikes
  1: [2140, 24, 11, 5, 0], 2: [3010, 31, 22, 4.8, 0], 3: [2780, 27, 19, 4.9, 0], 4: [2260, 21, 14, 4.6, 0], 5: [1690, 15, 12, 4.4, 0], 6: [1340, 12, 6, 4.1, 1],
  7: [1120, 9, 7, 4.7, 0], 8: [760, 5, 3, 3.6, 2], 9: [180, 0, 0, null, 0], 10: [0, 0, 0, null, 0], 11: [340, 2, 2, 4.5, 0],
};
const conduct = [
  { id: 1, who: 8, type: 'strike', reason: 'Left a patient on scene without a handover.', by: 2, active: true, createdAt: t - 6 * DAY },
  { id: 2, who: 8, type: 'strike', reason: 'No response on the radio for a full shift.', by: 1, active: true, createdAt: t - 14 * DAY },
  { id: 3, who: 6, type: 'strike', reason: 'Used sirens without a call.', by: 2, active: true, createdAt: t - 11 * DAY },
  { id: 4, who: 3, type: 'commendation', reason: 'Trained two new surgeons outside working hours.', by: 1, active: true, createdAt: t - 4 * DAY },
];
const sampleReports = [
  { id: 41, who: 4, type: 'treatment', patient: 'Lena Ortiz', summary: 'Gunshot wound to the left shoulder.', treatment: 'Packed the wound and moved the patient to the ER.', status: 'approved', createdAt: t - 1 * DAY },
  { id: 42, who: 3, type: 'surgery', patient: 'Omar Reid', summary: 'Ruptured spleen after a fall.', treatment: 'Splenectomy, stable afterwards.', status: 'approved', createdAt: t - 3 * DAY },
  { id: 43, who: 8, type: 'incident', patient: 'Unknown', summary: 'Patient had left before arrival.', treatment: 'None.', status: 'returned', createdAt: t - 5 * DAY },
];

const rosterRow = (member) => {
  const [dutyMinutes, calls, reports, rating, strikes] = activity[member.id];
  return {
    ...ref(member.id), online: member.online, status: member.status, cadet: member.cadet, dutyMinutes, calls, reports, rating, strikes,
    lastSeen: member.online ? now() : t - (member.id === 10 ? 12 * DAY : member.id * HOUR), joinedAt: t - (400 - member.id * 32) * DAY,
  };
};
const mustManage = (member) => {
  if (member.id === ME) fail('You cannot do this to your own record.');
  if (member.grade >= find(ME).grade) fail('You can only manage staff below your own rank.');
};

export default {
  'awards:list': () => {
    const all = [...awards].sort(newest).map(awardOut);
    return {
      mine: all.filter((award) => award.staff.id === ME), recent: all.slice(0, 30),
      leaderboard: leaderboard.map(([id, calls, reports]) => ({ staff: ref(id), calls, reports })),
    };
  },
  'awards:give': ({ staffId, type, citation }) => {
    if (Number(staffId) === ME) fail('You cannot give yourself an award.');
    if (!meta.awardTypes.some((entry) => entry.code === type)) fail('Award is not valid.');
    awards.push({ id: nextId(), type, to: find(staffId).id, by: ME, citation: text(citation, 'Reason'), createdAt: now() });
  },

  'leave:mine': () => ({ requests: leave.filter((request) => request.who === ME).sort(newest).map(leaveOut), used: 2, allowed: 6 }),
  'leave:request': ({ type, from, to, reason }) => {
    const days = Math.round((new Date(to) - new Date(from)) / (DAY * 1000)) + 1;
    if (!(days > 0)) fail('The last day must be on or after the first day.');
    if (from < dayString()) fail('Leave cannot start in the past.');
    const id = nextId();
    leave.push({ id, who: ME, type, from, to, days, reason: text(reason, 'Reason'), status: 'pending', by: null, note: null, createdAt: now() });
    return { id };
  },
  'leave:cancel': ({ id }) => {
    const request = byId(leave, id);
    if (request.who !== ME || request.status !== 'pending') fail('Only your own pending requests can be cancelled.');
    request.status = 'cancelled';
  },
  'leave:pending': () => ({
    pending: leave.filter((request) => request.status === 'pending').sort((a, b) => a.createdAt - b.createdAt).map(leaveOut),
    upcoming: leave.filter((request) => request.status === 'approved' && request.to >= dayString()).map(leaveOut),
  }),
  'leave:review': ({ id, decision, note }) => {
    const request = byId(leave, id);
    if (request.who === ME) fail('Another leader has to review your own leave.');
    if (request.status !== 'pending') fail('This request has already been reviewed.');
    Object.assign(request, { status: decision, note: note || null, by: ME });
  },

  'mail:list': ({ box }) => mail.filter((item) => item[box === 'sent' ? 'from' : 'to'] === ME && !item.hidden.includes(ME)).sort(newest).map((item) => mailOut(item)),
  'mail:get': ({ id }) => {
    const item = myMail(id);
    if (item.to === ME) item.read = true;
    countUnread();
    return mailOut(item, true);
  },
  'mail:send': ({ to, subject, body }) => {
    if (!to?.length) fail('Choose at least one person.');
    text(subject, 'Subject');
    text(body, 'Message');
    to.forEach((id) => mail.push({ id: nextId(), from: ME, to: find(id).id, subject, body, read: false, createdAt: now(), hidden: [] }));
    countUnread();
  },
  'mail:delete': ({ id }) => { myMail(id).hidden.push(ME); countUnread(); },

  'court:list': () => [...cases].sort((a, b) => (a.status === 'closed') - (b.status === 'closed') || a.hearingAt - b.hearingAt).map((item) => caseOut(item)),
  'court:get': ({ id }) => caseOut(byId(cases, id), true),
  'court:create': ({ staffIds, ...data }) => {
    const id = nextId();
    if (!staffIds?.length) fail('Call at least one staff member.');
    cases.push({ id, ...data, title: text(data.title, 'Title'), status: 'scheduled', verdict: null, statements: [], called: Object.fromEntries(staffIds.map((who) => [who, 'pending'])) });
    return { id };
  },
  'court:respond': ({ id, response }) => {
    const item = byId(cases, id);
    if (!(ME in item.called)) fail('You have not been called to this case.');
    item.called[ME] = response;
  },
  'court:statement': ({ id, body }) => { byId(cases, id).statements.push({ id: nextId(), who: ME, body: text(body, 'Statement'), createdAt: now() }); },
  'court:update': ({ id, status, hearingAt, verdict }) => { Object.assign(byId(cases, id), { status, hearingAt, verdict: verdict || null }); },

  'roster:list': () => staff.map(rosterRow),
  'roster:get': ({ id }) => {
    const member = find(id);
    return {
      ...rosterRow(member),
      canManage: member.id !== ME && member.grade < find(ME).grade,
      awards: awards.filter((award) => award.to === member.id).sort(newest).map(awardOut),
      conduct: conduct.filter((entry) => entry.who === member.id).map(({ who, by, ...entry }) => ({ ...entry, staff: ref(who), issuedBy: ref(by) })),
      reportsRecent: sampleReports.filter((report) => report.who === member.id).map(({ who, ...report }) => ({ ...report, author: ref(who) })),
      leave: leave.filter((request) => request.who === member.id).sort(newest).map(leaveOut),
    };
  },
  'roster:callsign': ({ id, callsign }) => {
    const member = find(id);
    if (member.id !== ME) mustManage(member);
    if (callsign && staff.some((other) => other.id !== member.id && other.callsign === callsign)) fail(`${callsign} is already in use.`);
    member.callsign = callsign || null;
  },
  'roster:grade': ({ id, grade }) => {
    const member = find(id);
    mustManage(member);
    if (grade >= find(ME).grade) fail('You can only set ranks below your own.');
    Object.assign(member, { grade, rank: grades[grade].label, cadet: grade === 0 });
  },
};

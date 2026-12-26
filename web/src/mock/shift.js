import dashboard from './dashboard.js';
import { DAY, HOUR, ME, fail, find, nextId, now, ref, staff, unread } from './db.js';
import { meta } from './meta.js';

const minutesAgo = (minutes) => now() - minutes * 60;
const responder = (id, state) => ({ staff: ref(id), state });

// ───────── Calls ─────────

// The dashboard reads this array too, so change it in place.
const calls = [
  {
    id: 231, code: '10-52', title: 'Unconscious person', priority: 1, status: 'open', createdBy: null, createdAt: minutesAgo(3),
    description: 'Distress signal from a downed citizen. No response on the phone.',
    location: 'Vespucci Boulevard, Legion Square', coords: { x: 215.8, y: -810.1, z: 30.7 }, caller: 'Kavin Raja', responders: [],
  },
  {
    id: 229, code: '10-50', title: 'Two-car collision', priority: 2, status: 'assigned', createdBy: null, createdAt: minutesAgo(14),
    description: 'Two cars at the junction, one driver trapped. Police are already on scene and holding traffic.',
    location: 'Great Ocean Highway, Chumash', coords: { x: -3022.2, y: 85.6, z: 11.6 }, caller: 'Officer Bharath',
    responders: [responder(4, 'on_scene'), responder(ME, 'en_route')],
  },
  {
    id: 230, code: '10-17', title: 'Medical check for a boxer', priority: 3, status: 'assigned', createdBy: 7, createdAt: minutesAgo(8),
    description: 'Fight club asks for a medic before the main bout.',
    location: 'Boxing club, Strawberry', coords: null, caller: 'Priya Nathan', responders: [responder(7, 'assigned')],
  },
];

const history = [
  { id: 228, code: '10-52', title: 'Gunshot wound', priority: 1, location: 'Grove Street, Davis', caller: 'Anonymous', outcome: 'transported', note: 'Two wounds to the left leg. Handed over to ER in stable condition.', createdAt: minutesAgo(95), closedAt: minutesAgo(71), closedBy: ref(ME), responders: [ref(ME), ref(5)], reportFiled: false },
  { id: 226, code: '10-52', title: 'Fall from a ladder', priority: 2, location: 'Mirror Park Boulevard', caller: 'Site foreman', outcome: 'treated', note: '', createdAt: now() - 5 * HOUR, closedAt: now() - 4.6 * HOUR, closedBy: ref(ME), responders: [ref(ME)], reportFiled: true },
  { id: 225, code: '10-50', title: 'Motorbike crash', priority: 1, location: 'Route 68, Harmony', caller: 'Passing driver', outcome: 'deceased', note: 'No pulse on arrival. Police took over the scene.', createdAt: now() - DAY, closedAt: now() - DAY + 1900, closedBy: ref(3), responders: [ref(3), ref(6)], reportFiled: true },
  { id: 223, code: '10-17', title: 'Smoke alarm at the pier', priority: 3, location: 'Del Perro Pier', caller: 'Pier security', outcome: 'false_alarm', note: 'Food stall smoke. Nobody hurt.', createdAt: now() - 2 * DAY, closedAt: now() - 2 * DAY + 700, closedBy: ref(8), responders: [ref(8)], reportFiled: false },
];

const liveCall = (id) => calls.find((call) => call.id === id) || fail('This call is already closed.');
const mineOn = (call) => call.responders.find((entry) => entry.staff.id === ME);
const sortedCalls = () => [...calls].sort((a, b) => a.priority - b.priority || a.createdAt - b.createdAt);

function attach(call, staffId) {
  if (call.responders.some((entry) => entry.staff.id === staffId)) fail(`${staffId === ME ? 'You are' : `${find(staffId).name} is`} already on this call.`);
  if (!find(staffId).online) fail(`${find(staffId).name} is not on duty.`);
  call.responders.push(responder(staffId, 'assigned'));
  call.status = 'assigned';
}

const dispatchHandlers = {
  'dispatch:list': () => ({ calls: sortedCalls() }),
  'dispatch:history': () => history,
  'dispatch:create': (data) => {
    if (!data.title?.trim()) fail('Title is required.');
    if (!data.here && !data.location?.trim()) fail('Enter a location, or use your current position.');
    const id = nextId();
    calls.push({
      id, code: data.code || '', title: data.title, description: data.description || '', priority: data.priority, status: 'open',
      location: data.location || 'Hawick Avenue, Hawick', coords: data.here ? { x: 304.3, y: -570.3, z: 43.2 } : null,
      caller: find(ME).name, createdBy: ME, createdAt: now(), responders: [],
    });
    return { id };
  },
  'dispatch:attach': ({ id }) => attach(liveCall(id), ME),
  'dispatch:assign': ({ id, staffId }) => attach(liveCall(id), staffId),
  'dispatch:detach': ({ id }) => {
    const call = liveCall(id);
    if (!mineOn(call)) fail('You are not on this call.');
    call.responders = call.responders.filter((entry) => entry.staff.id !== ME);
    call.status = call.responders.length ? 'assigned' : 'open';
  },
  'dispatch:state': ({ id, state }) => {
    (mineOn(liveCall(id)) || fail('Attach to this call first.')).state = state;
  },
  'dispatch:close': ({ id, outcome, note }) => {
    const call = liveCall(id);
    if (!outcome) fail('Outcome is required.');
    calls.splice(calls.indexOf(call), 1);
    history.unshift({
      id: call.id, code: call.code, title: call.title, priority: call.priority, location: call.location, caller: call.caller, outcome, note: note || '',
      createdAt: call.createdAt, closedAt: now(), closedBy: ref(ME), responders: call.responders.map((entry) => entry.staff), reportFiled: false,
    });
  },
  'assignments:mine': () => ({
    active: sortedCalls().filter(mineOn),
    history: history.filter((call) => call.responders.some((person) => person.id === ME)),
    week: { calls: 9, reports: 6 },
  }),
};

// ───────── Units ─────────

const units = [
  { id: 1, callsign: 'AMB-1', vehicle: 'Ambulance', members: [4, 6] },
  { id: 2, callsign: 'AIR-1', vehicle: 'Air ambulance', members: [3] },
];
const since = { 2: minutesAgo(48), 3: minutesAgo(12), 4: minutesAgo(9), 5: minutesAgo(33), 6: minutesAgo(9), 7: minutesAgo(8), 8: minutesAgo(5) };

function staffStatus(id) {
  const call = calls.find((entry) => entry.responders.some((item) => item.staff.id === id));
  return { ...ref(id), status: find(id).status, statusSince: since[id], unitId: units.find((unit) => unit.members.includes(id))?.id, callId: call?.id, callTitle: call?.title };
}

function leaveUnit() {
  const unit = units.find((entry) => entry.members.includes(ME));
  if (unit) {
    unit.members = unit.members.filter((id) => id !== ME);
    if (!unit.members.length) units.splice(units.indexOf(unit), 1);
  }
  find(ME).unitId = undefined;
}

const unitHandlers = {
  'units:list': () => ({
    units: units.map((unit) => ({ ...unit, members: unit.members.map(staffStatus) })),
    solo: staff.filter((member) => member.online && !units.some((unit) => unit.members.includes(member.id))).map((member) => staffStatus(member.id)),
  }),
  'units:status': ({ code }) => {
    find(ME).status = code ?? null;
    since[ME] = now();
  },
  'units:create': ({ callsign, vehicle }) => {
    if (units.some((unit) => unit.callsign.toLowerCase() === callsign.trim().toLowerCase())) fail('That call sign is already in use.');
    leaveUnit();
    const id = nextId();
    units.push({ id, callsign: callsign.trim(), vehicle, members: [ME] });
    find(ME).unitId = id;
    return { id };
  },
  'units:join': ({ id }) => {
    const unit = units.find((entry) => entry.id === id) || fail('This unit no longer exists.');
    leaveUnit();
    unit.members.push(ME);
    find(ME).unitId = id;
  },
  'units:leave': leaveUnit,
};

// ───────── Notifications ─────────

const notifications = [
  { id: 71, kind: 'dispatch', title: 'New critical call: Unconscious person', body: 'Vespucci Boulevard, Legion Square', page: 'dispatch', read: false, createdAt: minutesAgo(3) },
  { id: 70, kind: 'report', title: 'Report returned', body: 'Arul Selvan asked for more detail on the treatment you gave.', page: 'reports', read: false, createdAt: minutesAgo(52) },
  { id: 69, kind: 'court', title: 'You are called as a witness', body: 'State v. Marco Diaz. Confirm that you will attend.', page: 'court', read: false, createdAt: now() - 5 * HOUR },
  { id: 67, kind: 'notice', title: 'Ambulance bay closed until Friday', body: 'Park at the north entrance and keep the ramp clear for the helicopter crew.', read: true, createdAt: now() - DAY },
  { id: 66, kind: 'award', title: 'You received Life Saver', body: 'For the rescue at the pier fire.', page: 'awards', read: true, createdAt: now() - DAY - HOUR },
  { id: 64, kind: 'leave', title: 'Leave approved', body: '2 days, casual.', page: 'leave', read: true, createdAt: now() - 4 * DAY },
];
const countUnread = () => { unread.notifications = notifications.filter((note) => !note.read).length; };
countUnread();

const notificationHandlers = {
  'notifications:list': () => notifications,
  'notifications:read': ({ id }) => {
    notifications.forEach((note) => { if (!id || note.id === id) note.read = true; });
    countUnread();
  },
  'notifications:delete': ({ id }) => {
    const index = notifications.findIndex((note) => note.id === id);
    if (index >= 0) notifications.splice(index, 1);
    countUnread();
  },
  'notifications:broadcast': ({ title, body }) => {
    notifications.unshift({ id: nextId(), kind: 'notice', title, body, read: false, createdAt: now() });
    countUnread();
  },
};

// ───────── Missions ─────────

const mission = (key, kind, label, description, metric, target, progress) => ({ key, kind, label, description, metric, target, progress, done: progress >= target });
const missionHandlers = {
  'missions:list': () => ({
    tasks: !meta.tasks ? [] : [
      mission('task_calls', 'task', 'Answer the radio', 'Complete 3 dispatch calls today.', 'calls_completed', 3, 2),
      mission('task_revive', 'task', 'Back from the edge', 'Revive 2 patients today.', 'revives', 2, 2),
      mission('task_duty', 'task', 'Full shift', 'Stay on duty for 90 minutes today.', 'duty_minutes', 90, 50),
      mission('task_report', 'task', 'Keep the paperwork', 'File 2 medical reports today.', 'reports_filed', 2, 2),
    ],
    missions: [
      mission('mission_duty', 'mission', 'Always on call', 'Spend 20 hours on duty at your rank.', 'duty_minutes', 1200, 430),
      mission('mission_calls', 'mission', 'First responder', 'Complete 40 dispatch calls at your rank.', 'calls_completed', 40, 17),
      mission('mission_revives', 'mission', 'Life saver', 'Revive 30 patients at your rank.', 'revives', 30, 11),
      mission('mission_reports', 'mission', 'On the record', 'File 25 medical reports at your rank.', 'reports_filed', 25, 9),
    ],
    done: 0, total: 4, completion: 0,
  }),
};

// ───────── Reports ─────────

const reports = [
  { id: 118, author: ref(ME), type: 'treatment', patient: 'Site worker, name unknown', callId: 226, callTitle: 'Fall from a ladder', status: 'returned', reviewedBy: ref(2), note: 'Add which bandage you used and how the patient left the scene.', createdAt: now() - 4 * HOUR,
    summary: 'Male, about 40, fell roughly three metres from a ladder. Conscious and talking on arrival. Bruised left shoulder and a shallow cut on the forearm.', treatment: 'Cleaned and dressed the cut. Arm put in a sling.' },
  { id: 117, author: ref(3), type: 'death', patient: 'Dinesh Kumar', callId: 225, callTitle: 'Motorbike crash', status: 'submitted', createdAt: now() - DAY + 2 * HOUR,
    summary: 'Rider found 20 metres from the motorbike. No helmet. No pulse and no breathing on arrival.', treatment: 'CPR for 12 minutes without response. Time of death recorded at the scene with police present.' },
  { id: 114, author: ref(ME), type: 'surgery', patient: 'Asha Pillai', status: 'approved', reviewedBy: ref(2), createdAt: now() - 2 * DAY,
    summary: 'Bullet lodged in the right thigh, no artery damage on the scan.', treatment: 'Bullet removed under general anaesthetic. Wound closed with 9 stitches. Checkup in three days.' },
  { id: 109, author: ref(ME), type: 'transport', patient: 'Joseph Mathew', status: 'submitted', createdAt: now() - 3 * DAY,
    summary: 'Chest pain after a chase on foot. Moved from Sandy Shores to the city ER.', treatment: 'Oxygen on the way, pulse checked every five minutes. Stable at handover.' },
];

const reportHandlers = {
  'reports:list': ({ scope }) => reports.filter((report) => scope === 'all' || report.author.id === ME),
  'reports:create': (data) => {
    const call = data.callId && (history.find((entry) => entry.id === data.callId) || calls.find((entry) => entry.id === data.callId));
    if (call) call.reportFiled = true;
    const id = nextId();
    reports.unshift({ id, author: ref(ME), type: data.type, patient: data.patient, callId: call?.id, callTitle: call?.title, summary: data.summary, treatment: data.treatment, status: 'submitted', createdAt: now() });
    return { id };
  },
  'reports:update': ({ id, type, patient, summary, treatment }) => {
    const report = reports.find((entry) => entry.id === id && entry.author.id === ME) || fail('You can only change your own reports.');
    if (report.status !== 'returned') fail('Only a returned report can be changed.');
    Object.assign(report, { type, patient, summary, treatment, status: 'submitted' });
  },
  'reports:review': ({ id, decision, note }) => {
    Object.assign(reports.find((entry) => entry.id === id) || fail('This report no longer exists.'), { status: decision, note, reviewedBy: ref(ME) });
  },
};

// ───────── Training ─────────

const training = {
  radio: { status: 'passed', score: 92, signedBy: ref(2), updatedAt: now() - 20 * DAY },
  triage: { status: 'passed', score: 85, signedBy: ref(3), updatedAt: now() - 16 * DAY },
  cpr: { status: 'requested', updatedAt: now() - 3 * HOUR },
  trauma: { status: 'failed', score: 48, note: 'Practise the splint once more, then request again.', signedBy: ref(2), updatedAt: now() - 2 * DAY },
};

const trainingHandlers = {
  'training:mine': () => {
    const modules = meta.trainingModules.map((module) => ({ ...module, status: 'not_started', ...training[module.key] }));
    return { modules, passed: modules.filter((module) => module.status === 'passed').length, total: modules.length };
  },
  'training:request': ({ key }) => {
    if (['requested', 'passed'].includes(training[key]?.status)) fail('This module is already requested or passed.');
    training[key] = { status: 'requested', updatedAt: now() };
  },
};

export default {
  ...dashboard(calls), ...dispatchHandlers, ...unitHandlers, ...notificationHandlers, ...missionHandlers, ...reportHandlers, ...trainingHandlers,
};

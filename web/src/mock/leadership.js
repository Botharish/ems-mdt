import { DAY, HOUR, ME, fail, find, nextId, now, ref, staff } from './db.js';
import { openExamCount, requestedSignOffs } from './career.js';
import desk from './desk.js';
import shift from './shift.js';

const log = [];
const record = (actorId, action, targetId, detail = '', createdAt = now()) => log.push({ id: nextId(), actorId, action, targetId, detail, createdAt });

// ───────── Progression ─────────
const mission = (key, kind, label, description, metric, target, enabled = true) => ({ key, kind, label, description, metric, target, enabled });
const missions = [
  mission('mission_calls', 'mission', 'First responder', 'Complete 40 dispatch calls at your rank.', 'calls_completed', 40),
  mission('mission_reports', 'mission', 'On the record', 'File 25 medical reports at your rank.', 'reports_filed', 25),
  mission('mission_revives', 'mission', 'Life saver', 'Revive 30 patients at your rank.', 'revives', 30),
  mission('mission_duty', 'mission', 'Always on call', 'Spend 20 hours on duty at your rank.', 'duty_minutes', 1200),
];

const progress = {
  'progress:staff': () => staff.map(({ id }) => {
    const missionsTotal = missions.filter((entry) => entry.kind === 'mission' && entry.enabled).length;
    const missionsDone = id === ME ? 0 : Math.min((id * 3) % 5, missionsTotal);
    return {
      staff: ref(id), missionsDone, missionsTotal,
      missionCompletion: missionsTotal ? Math.round((missionsDone / missionsTotal) * 100) : 0,
      calls: (id * 17) % 43, reports: (id * 11) % 29,
    };
  }),
  'progress:missions': () => missions,
  'progress:saveMission': ({ key, kind, label, description, metric, target }) => {
    const existing = missions.find((entry) => entry.key === key);
    const values = { kind, label, description, metric, target };
    const saved = existing ? Object.assign(existing, values) : { key: `custom_${nextId()}`, enabled: true, ...values };
    if (!existing) missions.push(saved);
    record(ME, existing ? 'Edited a mission' : 'Created a mission', null, label);
    return { key: saved.key };
  },
  'progress:toggleMission': ({ key, enabled }) => {
    const entry = missions.find((item) => item.key === key) || fail('That mission no longer exists.');
    entry.enabled = enabled;
    record(ME, enabled ? 'Turned a mission on' : 'Turned a mission off', null, entry.label);
    return true;
  },
};

// ───────── Supervision ─────────
const entry = (staffId, type, reason, issuedById, daysAgo, active = true) => ({ id: nextId(), staffId, type, reason, issuedById, active, createdAt: now() - daysAgo * DAY });
const conduct = [
  entry(6, 'strike', 'Left an active scene without telling dispatch.', 2, 2),
  entry(3, 'commendation', 'Handled three critical patients alone during the bank robbery.', ME, 6),
  entry(8, 'warning', 'Parked the ambulance in front of a fire exit.', 3, 9),
  entry(7, 'warning', 'Late for shift twice in one week.', 2, 21, false),
];

const SAMPLE_LOG = [
  [2, 'Approved leave', 5, 'Vacation, 3 days'], [3, 'Returned a report', 7, 'Dosage is missing'], [ME, 'Gave an award', 3, 'Life Saver'], [2, 'Scheduled an exam', 5, 'Senior Doctor'],
  [ME, 'Added a commendation', 3, 'Three critical patients alone'], [2, 'Added a strike', 6, 'Left an active scene'], [3, 'Signed off a module', 9, 'Radio and dispatch, 90%'], [ME, 'Changed a callsign', 8, 'M-21'],
];
for (let index = 95; index >= 0; index -= 1) {
  const [actorId, action, targetId, detail] = SAMPLE_LOG[index % SAMPLE_LOG.length];
  record(actorId, action, targetId, detail, now() - index * 5 * HOUR - HOUR);
}

// Read from the other sample files, so decisions made on one page show up on the others.
const submittedReports = () => (shift['reports:list']?.({ scope: 'all' }) ?? []).filter((report) => report.status === 'submitted').sort((a, b) => a.createdAt - b.createdAt);

const supervision = {
  'supervision:overview': () => {
    const signOffs = requestedSignOffs();
    return {
      onDuty: staff.filter((member) => member.online).length,
      pendingLeave: desk['leave:pending']?.({}).pending.length ?? 0,
      pendingReports: submittedReports().length,
      pendingExams: openExamCount(),
      pendingTraining: signOffs.length,
      activeStrikes: conduct.filter((item) => item.type === 'strike' && item.active).length,
      training: signOffs,
    };
  },
  'supervision:reports': submittedReports,
  'supervision:conduct': () => conduct.map(({ staffId, issuedById, ...rest }) => ({ ...rest, staff: ref(staffId), issuedBy: ref(issuedById) })),
  'supervision:addConduct': ({ staffId, type, reason }) => {
    conduct.unshift(entry(find(staffId).id, type, reason, ME, 0));
    record(ME, `Added a ${type}`, staffId, reason);
    return true;
  },
  'supervision:removeConduct': ({ id }) => {
    const item = conduct.find((other) => other.id === id) || fail('That entry no longer exists.');
    item.active = false;
    record(ME, `Removed a ${item.type}`, item.staffId, item.reason);
    return true;
  },
  'supervision:log': ({ page = 1 }) => {
    const newest = [...log].reverse();
    return {
      rows: newest.slice((page - 1) * 40, page * 40).map(({ actorId, targetId, ...rest }) => ({ ...rest, actor: ref(actorId), target: targetId ? ref(targetId) : null })),
      hasMore: newest.length > page * 40,
    };
  },
};

export default { ...progress, ...supervision };

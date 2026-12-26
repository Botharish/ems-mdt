import { now, staff } from './db.js';
import { meta } from './meta.js';

// calls = the live call list from shift.js, so the dashboard counts match Active Dispatch.
export default function dashboard(calls) {
  const live = () => {
    const onDuty = staff.filter((member) => member.online);
    const count = (code) => onDuty.filter((member) => (member.status || 'none') === code).length;
    return {
      updatedAt: now(),
      onDuty: onDuty.length,
      openCalls: calls.length,
      uncovered: calls.filter((call) => !call.responders.length).length,
      statuses: [...meta.statuses, { code: 'none', label: 'No status', tag: '', tone: 'grey' }].map((status) => ({ ...status, count: count(status.code) })),
    };
  };
  return {
    'dashboard:live': live,
    'dashboard:get': () => ({
      missionCompletion: 0, missionsDone: 0, missionsTotal: 4, exam: null, live: live(), week: { calls: 9, reports: 6 },
      tasks: [
        { key: 'task_calls', kind: 'task', label: 'Answer the radio', progress: 2, target: 3, done: false },
        { key: 'task_revive', kind: 'task', label: 'Back from the edge', progress: 2, target: 2, done: true },
        { key: 'task_duty', kind: 'task', label: 'Full shift', progress: 50, target: 90, done: false },
        { key: 'task_report', kind: 'task', label: 'Keep the paperwork', progress: 2, target: 2, done: true },
      ],
      ratings: { average: 5, total: 44, days: 30, counts: [44, 0, 0, 0, 0] },
    }),
  };
}

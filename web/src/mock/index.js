// Answers UI requests from sample data in npm run dev.
// Each handler is 'request:name': (payload) => result. Throw an Error to test a failure.
import { ME, find, grades, ref, staff, unread } from './db.js';
import { meta } from './meta.js';
import shift from './shift.js';
import desk from './desk.js';
import career from './career.js';
import leadership from './leadership.js';

const profile = () => ({ me: { ...ref(ME), leader: true, cadet: false, status: find(ME).status, unitId: find(ME).unitId }, unread });

const handlers = {
  bootstrap: () => ({ ...profile(), meta: { ...meta, grades } }),
  me: profile,
  'staff:list': () => staff.map((member) => ref(member.id)),
  ...shift, ...desk, ...career, ...leadership,
};

export async function respond(event, body) {
  await new Promise((resolve) => setTimeout(resolve, 60));
  if (event !== 'api') return { ok: true, data: true };
  try {
    if (!handlers[body.name]) throw new Error(`No sample data for ${body.name}.`);
    // Copy both ways, like the real JSON transport.
    const result = handlers[body.name](JSON.parse(JSON.stringify(body.data ?? {})));
    return { ok: true, data: JSON.parse(JSON.stringify(result ?? true)) };
  } catch (error) {
    return { ok: false, error: error.message };
  }
}

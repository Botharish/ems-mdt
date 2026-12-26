// Talks to the FiveM client script. In a normal browser (npm run dev) it answers from sample data.

export const inGame = typeof window.GetParentResourceName === 'function';

async function send(event, body) {
  if (inGame) {
    const response = await fetch(`https://${window.GetParentResourceName()}/${event}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=UTF-8' },
      body: JSON.stringify(body),
    });
    return response.json();
  }
  if (import.meta.env.DEV) {
    const { respond } = await import('../mock/index.js');
    return respond(event, body);
  }
  return { ok: false, error: 'Open the tablet inside the game.' };
}

// Server request. Resolves with the data or throws an Error with a readable message.
export async function call(name, data = {}) {
  let answer;
  try {
    answer = await send('api', { name, data });
  } catch {
    throw new Error('The tablet lost its connection. Close it and open it again.');
  }
  if (!answer?.ok) throw new Error(answer?.error || 'The server did not answer. Try again.');
  return answer.data;
}

export const closeTablet = () => send('close', {});
export const setWaypoint = (coords) => send('waypoint', coords);

// ───────── Messages from the game ─────────
// { action: 'open' } | { action: 'close' } | { action: 'push', topic, data }

const listeners = new Set();

export function onMessage(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function emit(message) {
  listeners.forEach((fn) => fn(message));
}

window.addEventListener('message', (event) => {
  if (event.data?.action) emit(event.data);
});

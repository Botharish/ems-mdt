// Times from the server are unix seconds. Days are 'YYYY-MM-DD'.

const intl = (options) => new Intl.DateTimeFormat('en-GB', options);
const dateFormat = intl({ day: 'numeric', month: 'short', year: 'numeric' });
const timeFormat = intl({ hour: '2-digit', minute: '2-digit' });
const weekdayFormat = intl({ weekday: 'short' });
const toDate = (seconds) => new Date(seconds * 1000);
const dayToDate = (day) => new Date(`${day}T12:00:00`);

export const now = () => Math.floor(Date.now() / 1000);
export const num = (value) => Number(value || 0).toLocaleString('en-US');
export const date = (seconds) => dateFormat.format(toDate(seconds));
export const time = (seconds) => timeFormat.format(toDate(seconds));
export const dateTime = (seconds) => `${date(seconds)}, ${time(seconds)}`;
export const day = (value) => dateFormat.format(dayToDate(value));
export const weekday = (value) => weekdayFormat.format(dayToDate(value));
export const plural = (count, one, many = `${one}s`) => `${num(count)} ${count === 1 ? one : many}`;

export function duration(minutes) {
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
}

export function ago(seconds) {
  const passed = Math.max(0, now() - seconds);
  if (passed < 60) return 'Just now';
  if (passed < 3600) return `${Math.floor(passed / 60)} min ago`;
  if (passed < 86400) return `${Math.floor(passed / 3600)} h ago`;
  if (passed < 604800) return plural(Math.floor(passed / 86400), 'day') + ' ago';
  return date(seconds);
}

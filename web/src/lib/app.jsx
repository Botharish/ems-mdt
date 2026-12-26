import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { call, onMessage } from './nui.js';

// ───────── App state shared by every page ─────────
// { me, meta, unread, route: { page, child, params }, go(page, child, params), refreshMe(),
//   toast(message, 'good' | 'bad'), confirm({ title, body, action, danger }) -> Promise<boolean>,
//   form({ title, fields, action, wide, onSubmit(values), done }) }

export const AppContext = createContext(null);
export const useApp = () => useContext(AppContext);

// Runs fn(data) when the server pushes one of the topics.
export function usePush(topics, fn) {
  const latest = useRef(fn);
  latest.current = fn;
  const key = topics.join(',');
  useEffect(() => {
    if (!key) return undefined;
    const wanted = key.split(',');
    return onMessage((message) => {
      if (message.action === 'push' && wanted.includes(message.topic)) latest.current(message.data);
    });
  }, [key]);
}

// Loads a request and keeps it fresh. Pass name = null to load nothing.
//   const leave = useApi('leave:mine', undefined, ['leave']);
//   leave.data, leave.error, leave.reload()
export function useApi(name, payload, topics = []) {
  const key = JSON.stringify([name, payload]);
  const [state, setState] = useState({ key, data: null, error: null });
  const active = useRef(0);

  const reload = useCallback(async () => {
    const id = ++active.current;
    if (!name) return;
    try {
      const data = await call(name, payload);
      if (id === active.current) setState({ key, data, error: null });
    } catch (error) {
      if (id === active.current) setState({ key, data: null, error: error.message });
    }
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    reload();
    return () => { active.current++; };
  }, [reload]);
  usePush(topics, reload);

  // Never show the previous request's data under a new one.
  return state.key === key ? { ...state, reload } : { data: null, error: null, reload };
}

// Runs a request from a button: shows a toast, reports errors, blocks double clicks.
//   const [run, busy] = useAction();
//   run(() => call('leave:cancel', { id }), 'Request cancelled', leave.reload)
export function useAction() {
  const { toast } = useApp();
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const run = useCallback(async (request, success, after) => {
    if (running.current) return false;
    running.current = true;
    setBusy(true);
    try {
      const result = await request();
      if (success) toast(success);
      if (after) await after(result);
      return true;
    } catch (error) {
      toast(error.message, 'bad');
      return false;
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, [toast]);
  return [run, busy];
}

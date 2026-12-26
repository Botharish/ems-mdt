// The running exam lives outside React, so answers survive switching pages or closing the tablet.
import { useSyncExternalStore } from 'react';
import { call } from '../../lib/nui.js';

const EMPTY = { attempt: null, result: null, sending: false, error: null };
let state = EMPTY;
let timer;
const listeners = new Set();

function update(patch) {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn());
}

const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
export const useAttempt = () => useSyncExternalStore(subscribe, () => state);

export async function startAttempt(id, minutes) {
  const exam = await call('promotion:start', { id });
  // Counted on this computer's clock, which can differ from the server's.
  const deadline = Date.now() + minutes * 60000;
  update({ ...EMPTY, attempt: { id: exam.id, questions: exam.questions, answers: exam.questions.map(() => null), current: 0, deadline } });
  clearTimeout(timer);
  timer = setTimeout(submitAttempt, minutes * 60000);
}

export function answer(question, option) {
  const answers = [...state.attempt.answers];
  answers[question] = option;
  update({ attempt: { ...state.attempt, answers } });
}

export const showQuestion = (current) => update({ attempt: { ...state.attempt, current } });

export async function submitAttempt() {
  if (!state.attempt || state.sending) return;
  clearTimeout(timer);
  update({ sending: true, error: null });
  try {
    const { id, answers } = state.attempt;
    const result = await call('promotion:submit', { id, answers });
    update({ ...EMPTY, result });
  } catch (error) {
    update({ sending: false, error: error.message });
  }
}

export function clearAttempt() {
  clearTimeout(timer);
  update(EMPTY);
}

// Shared by Active Dispatch and My Assignments.
import { useEffect, useState } from 'react';
import { useAction, useApp } from '../lib/app.jsx';
import { call as request, setWaypoint } from '../lib/nui.js';
import './calls.css';

export const outcomeLabel = (meta, code) => meta.outcomes.find((outcome) => outcome.code === code)?.label || code;

// Redraws twice a minute so waiting times stay right.
export function useMinuteTick() {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 30000);
    return () => clearInterval(timer);
  }, []);
}

export function useCallActions(reload) {
  const { meta, form, toast } = useApp();
  const [run, busy] = useAction();
  const send = (name, message) => (call, extra) => run(() => request(name, { id: call.id, ...extra }), message, reload);
  return {
    busy,
    attach: send('dispatch:attach', 'You are on this call'),
    detach: send('dispatch:detach', 'You left the call'),
    setState: (call, state) => send('dispatch:state')(call, { state }),
    route: (call) => run(() => setWaypoint(call.coords), 'Route set on your map'),
    assign: (call) => form({
      title: 'Assign a medic',
      intro: `${call.title}, ${call.location}`,
      action: 'Assign medic',
      fields: [{ name: 'staffId', label: 'Medic', type: 'staff', required: true, hint: 'The medic must be on duty.', exclude: call.responders.map((entry) => entry.staff.id) }],
      onSubmit: async ({ staffId }) => {
        await request('dispatch:assign', { id: call.id, staffId });
        toast('Medic assigned');
        await reload();
      },
    }),
    close: (call, after) => form({
      title: 'Close call',
      intro: `${call.title}, ${call.location}`,
      action: 'Close call',
      fields: [
        { name: 'outcome', label: 'Outcome', type: 'select', required: true, options: meta.outcomes.map(({ code, label }) => ({ value: code, label })) },
        { name: 'note', label: 'Note', type: 'textarea', maxLength: 500, placeholder: 'What the next medic or a reviewer should know' },
      ],
      onSubmit: async (values) => {
        await request('dispatch:close', { id: call.id, ...values });
        toast('Call closed');
        await reload();
        after?.();
      },
    }),
  };
}

// My progress on a call. The four states happen in order, so they are drawn as steps.
export function StateSteps({ call, onChange, busy }) {
  const { me, meta } = useApp();
  const mine = call.responders.find((entry) => entry.staff.id === me.id);
  const current = meta.callStates.findIndex((state) => state.code === mine?.state);
  return (
    <ol className="call-steps" aria-label="My state on this call">
      {meta.callStates.map((state, index) => (
        <li key={state.code} className={index <= current ? 'reached' : ''}>
          <button type="button" disabled={busy} aria-current={index === current ? 'step' : undefined} onClick={() => index !== current && onChange(state.code)}>{state.label}</button>
        </li>
      ))}
    </ol>
  );
}

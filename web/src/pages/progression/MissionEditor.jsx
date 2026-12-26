import { Pencil, Plus } from 'lucide-react';
import { call } from '../../lib/nui.js';
import { useAction, useApi, useApp } from '../../lib/app.jsx';
import { Button, Chip, Load } from '../../lib/ui.jsx';
import PageHead from '../../lib/PageHead.jsx';
import { num } from '../../lib/format.js';

const KINDS = [
  { kind: 'mission', title: 'Missions', note: 'Count from the day a medic reaches their rank, and are needed for promotion.' },
  { kind: 'task', title: 'Daily tasks', note: 'Start again every day.' },
];

function MissionTable({ rows, busy, onEdit, onToggle }) {
  const { meta } = useApp();
  const metricLabel = (key) => meta.metrics.find((metric) => metric.key === key)?.label || key;
  if (!rows.length) return <p className="muted">None yet. Create one with the button above.</p>;
  return (
    <table className="table mission-table">
      <thead><tr><th>Name</th><th>Goal</th><th>In use</th><th aria-label="Actions" /></tr></thead>
      <tbody>
        {rows.map((mission) => (
          <tr key={mission.key} className={mission.enabled ? '' : 'off'}>
            <td><b>{mission.label}</b><div className="muted small">{mission.description}</div></td>
            <td>{metricLabel(mission.metric)}: <b>{num(mission.target)}</b></td>
            <td><label className="check"><input type="checkbox" role="switch" checked={mission.enabled} disabled={busy} onChange={() => onToggle(mission)} aria-label={`Use ${mission.label}`} />{mission.enabled ? 'On' : 'Off'}</label></td>
            <td className="num"><Button small icon={Pencil} label={`Edit ${mission.label}`} onClick={() => onEdit(mission)} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function MissionEditor() {
  const { meta, form, toast } = useApp();
  const missions = useApi('progress:missions');
  const [run, busy] = useAction();
  const kindField = { name: 'kind', label: 'Kind', type: 'select', required: true, options: [{ value: 'mission', label: 'Mission' }, { value: 'task', label: 'Daily task' }] };

  const edit = (mission) => form({
    title: mission ? `Edit ${mission.label}` : meta.tasks ? 'New task or mission' : 'New mission',
    action: mission ? 'Save changes' : 'Create',
    fields: [
      ...(meta.tasks ? [{ ...kindField, value: mission?.kind ?? 'mission' }] : []),
      { name: 'label', label: 'Name', required: true, maxLength: 80, value: mission?.label },
      { name: 'description', label: 'Description', type: 'textarea', required: true, maxLength: 255, value: mission?.description, placeholder: 'Tell medics exactly what to do.' },
      { name: 'metric', label: 'What it counts', type: 'select', required: true, half: true, value: mission?.metric ?? null, options: meta.metrics.map(({ key, label }) => ({ value: key, label })) },
      { name: 'target', label: 'Goal', type: 'number', required: true, half: true, min: 1, max: 100000, value: mission?.target },
    ],
    onSubmit: async (values) => {
      await call('progress:saveMission', { key: mission?.key, kind: mission?.kind ?? 'mission', ...values });
      toast(mission ? 'Changes saved' : 'Created');
      missions.reload();
    },
  });
  const toggle = (mission) => run(() => call('progress:toggleMission', { key: mission.key, enabled: !mission.enabled }), `${mission.label} turned ${mission.enabled ? 'off' : 'on'}`, missions.reload);

  return (
    <>
      <PageHead note="The goals medics work towards at their rank."><Button kind="primary" icon={Plus} onClick={() => edit(null)}>{meta.tasks ? 'New task or mission' : 'New mission'}</Button></PageHead>
      <div className="page">
        <Load from={missions}>
          {(all) => (
            <div className="stack mission-groups">
              {KINDS.map(({ kind, title, note }) => (kind === 'task' && !meta.tasks ? (
                <section key={kind} className="mission-soon row"><h2>{title}</h2><Chip tone="amber">Coming soon</Chip><p className="muted">Goals that start again every day.</p></section>
              ) : (
                <section key={kind}>
                  <div className="mission-head"><h2>{title}</h2><p className="muted">{note}</p></div>
                  <MissionTable rows={all.filter((mission) => mission.kind === kind)} busy={busy} onEdit={edit} onToggle={toggle} />
                </section>
              )))}
            </div>
          )}
        </Load>
      </div>
    </>
  );
}

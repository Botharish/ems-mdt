import { useState } from 'react';
import { ClipboardPen } from 'lucide-react';
import { call } from '../../lib/nui.js';
import { useApi, useApp } from '../../lib/app.jsx';
import { Button, Empty, Load, Person } from '../../lib/ui.jsx';
import PageHead from '../../lib/PageHead.jsx';
import { date } from '../../lib/format.js';
import { average, evaluationFields, Score, SCORES } from './shared.jsx';

export default function Evaluations() {
  const { me, form, toast } = useApp();
  const evaluations = useApi('cadets:evaluations', undefined, ['cadets']);
  const cadets = useApi(me.leader ? 'cadets:list' : null, undefined, ['cadets']);
  const [only, setOnly] = useState('');
  const options = (cadets.data || []).filter((row) => row.staff.id !== me.id).map((row) => ({ value: row.staff.id, label: row.staff.name }));

  const add = () => form({
    title: 'New evaluation',
    action: 'Save evaluation',
    fields: [{ name: 'id', label: 'Cadet', type: 'select', required: true, options, value: Number(only) || null }, ...evaluationFields],
    onSubmit: async (values) => { await call('cadets:evaluate', values); toast('Evaluation saved'); evaluations.reload(); },
  });

  return (
    <>
      <PageHead note={me.leader ? 'Supervisor feedback for every cadet.' : 'Feedback from your supervisors.'}>
        {me.leader && (
          <>
            <select className="input cadet-filter" aria-label="Filter by cadet" value={only} onChange={(event) => setOnly(event.target.value)}>
              <option value="">All cadets</option>
              {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
            <Button kind="primary" icon={ClipboardPen} disabled={!options.length} onClick={add}>New evaluation</Button>
          </>
        )}
      </PageHead>
      <div className="page">
        <Load from={evaluations}>
          {(all) => {
            const rows = all.filter((entry) => !only || entry.staff?.id === Number(only));
            if (!rows.length) return <Empty icon={ClipboardPen} title="No evaluations yet">{me.leader ? 'Ride along with a cadet, then score them here.' : 'Your supervisor adds one after a shift together.'}</Empty>;
            return (
              <table className="table">
                <thead><tr><th>Cadet</th>{SCORES.map(({ key, label }) => <th key={key}>{label}</th>)}<th className="num">Average</th><th>Feedback</th></tr></thead>
                <tbody>
                  {rows.map((entry) => (
                    <tr key={entry.id}>
                      <td><Person staff={entry.staff} detail={date(entry.createdAt)} /></td>
                      {SCORES.map(({ key, label }) => <td key={key}><Score value={entry[key]} label={label} /></td>)}
                      <td className="num strong">{average(entry).toFixed(1)}</td>
                      <td className="cadet-feedback">{entry.note}<div className="muted small">{entry.evaluator?.name || 'Former staff'}</div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            );
          }}
        </Load>
      </div>
    </>
  );
}

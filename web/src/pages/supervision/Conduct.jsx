import { useState } from 'react';
import { Plus, Scale, Trash2 } from 'lucide-react';
import { call } from '../../lib/nui.js';
import { useAction, useApi, useApp } from '../../lib/app.jsx';
import { Button, Chip, Empty, Load, Person, Segmented } from '../../lib/ui.jsx';
import PageHead from '../../lib/PageHead.jsx';
import { date } from '../../lib/format.js';

const TYPES = {
  commendation: { label: 'Commendation', tone: 'green' },
  warning: { label: 'Warning', tone: 'amber' },
  strike: { label: 'Strike', tone: 'red' },
};
const FILTERS = [{ value: '', label: 'All' }, { value: 'strike', label: 'Strikes' }, { value: 'warning', label: 'Warnings' }, { value: 'commendation', label: 'Commendations' }];

export default function Conduct() {
  const { me, form, confirm, toast } = useApp();
  const conduct = useApi('supervision:conduct');
  const [type, setType] = useState('');
  const [run, busy] = useAction();

  const add = () => form({
    title: 'New conduct entry',
    action: 'Add entry',
    fields: [
      { name: 'staffId', label: 'Staff member', type: 'staff', required: true, half: true, exclude: [me.id] },
      { name: 'type', label: 'Type', type: 'select', required: true, half: true, value: type || null, options: Object.entries(TYPES).map(([value, { label }]) => ({ value, label })), hint: 'An active strike blocks promotion.' },
      { name: 'reason', label: 'Reason', type: 'textarea', required: true, maxLength: 500, hint: 'The medic sees this.' },
    ],
    onSubmit: async (values) => { await call('supervision:addConduct', values); toast('Entry added'); conduct.reload(); },
  });
  const remove = async (entry) => {
    const sure = await confirm({
      title: `Remove this ${TYPES[entry.type].label.toLowerCase()}?`, action: 'Remove', danger: true,
      body: `It stops counting for ${entry.staff?.name || 'this medic'}, but stays in the list as removed.`,
    });
    if (sure) run(() => call('supervision:removeConduct', { id: entry.id }), 'Entry removed', conduct.reload);
  };

  return (
    <>
      <PageHead note="Praise, warnings and strikes on record."><Button kind="primary" icon={Plus} onClick={add}>New entry</Button></PageHead>
      <div className="page">
        <Load from={conduct}>
          {(all) => {
            const rows = all.filter((entry) => !type || entry.type === type);
            return (
              <div className="stack">
                <div><Segmented label="Show" options={FILTERS} value={type} onChange={setType} /></div>
                {rows.length === 0 ? <Empty icon={Scale} title="Nothing on record">Add an entry to praise good work or to warn a medic.</Empty> : (
                  <table className="table">
                    <thead><tr><th>Staff member</th><th>Type</th><th>Reason</th><th>Issued by</th><th aria-label="Actions" /></tr></thead>
                    <tbody>
                      {rows.map((entry) => (
                        <tr key={entry.id} className={entry.active ? '' : 'conduct-off'}>
                          <td><Person staff={entry.staff} /></td>
                          <td><Chip tone={entry.active ? TYPES[entry.type].tone : 'grey'}>{TYPES[entry.type].label}</Chip></td>
                          <td className="conduct-reason">{entry.reason}</td>
                          <td>{entry.issuedBy?.name || 'Former staff'}<div className="muted small">{date(entry.createdAt)}</div></td>
                          <td className="num">{entry.active ? <Button small kind="danger" icon={Trash2} label="Remove entry" disabled={busy} onClick={() => remove(entry)} /> : <span className="muted small">Removed</span>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            );
          }}
        </Load>
      </div>
    </>
  );
}

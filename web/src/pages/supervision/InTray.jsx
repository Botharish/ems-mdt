import { ChevronRight } from 'lucide-react';
import { useApi, useApp } from '../../lib/app.jsx';
import { Button, Load, Person } from '../../lib/ui.jsx';
import PageHead from '../../lib/PageHead.jsx';
import { ago, plural } from '../../lib/format.js';

const TRAYS = [
  { key: 'pendingLeave', label: 'Leave requests to decide', to: ['supervision', 'leave'] },
  { key: 'pendingReports', label: 'Medical reports to review', to: ['supervision', 'reports'] },
  { key: 'pendingExams', label: 'Promotion exams to handle', to: ['progression', 'promotions'] },
  { key: 'pendingTraining', label: 'Training modules to sign off', to: ['cadets', 'list'] },
  { key: 'activeStrikes', label: 'Active strikes', to: ['supervision', 'conduct'] },
];

export default function InTray() {
  const { go } = useApp();
  const overview = useApi('supervision:overview', undefined, ['leave', 'reports', 'promotion', 'cadets', 'units']);
  return (
    <>
      <PageHead note={overview.data ? `What is waiting for a decision. ${plural(overview.data.onDuty, 'medic')} on duty right now.` : 'What is waiting for a decision.'} />
      <div className="page">
        <Load from={overview}>
          {(data) => (
            <div className="cols-wide tray-page">
              <ul className="tray">
                {TRAYS.map(({ key, label, to }) => (
                  <li key={key}>
                    <button type="button" className={data[key] ? '' : 'clear'} onClick={() => go(...to)}><b className="num">{data[key]}</b><span>{label}</span><ChevronRight aria-hidden="true" /></button>
                  </li>
                ))}
              </ul>
              <section>
                <h2 className="tray-title">Requested sign-offs</h2>
                {data.training.length === 0 ? <p className="muted">No cadet is waiting for a sign-off.</p> : (
                  <div className="list">
                    {data.training.map((item) => (
                      <div key={`${item.staff.id}-${item.key}`} className="row">
                        <div className="grow"><Person staff={item.staff} detail={`${item.label}, ${ago(item.updatedAt).toLowerCase()}`} /></div>
                        <Button small onClick={() => go('cadets', 'list', { id: item.staff.id })}>Open file</Button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </Load>
      </div>
    </>
  );
}

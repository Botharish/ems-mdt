import { CalendarCheck } from 'lucide-react';
import { call } from '../../lib/nui.js';
import { useAction, useApi, useApp } from '../../lib/app.jsx';
import { Button, Empty, Load, Panel, Person } from '../../lib/ui.jsx';
import PageHead from '../../lib/PageHead.jsx';
import { ago, day, plural } from '../../lib/format.js';

const range = ({ from, to }) => (from === to ? day(from) : `${day(from)} to ${day(to)}`);

export default function LeaveRequests() {
  const { me, meta, form, toast } = useApp();
  const leave = useApi('leave:pending', undefined, ['leave']);
  const [run, busy] = useAction();
  const typeLabel = (code) => meta.leaveTypes.find((type) => type.code === code)?.label || code;
  const approve = (request) => run(() => call('leave:review', { id: request.id, decision: 'approved' }), 'Leave approved', leave.reload);
  const deny = (request) => form({
    title: `Deny leave for ${request.staff?.name || 'this medic'}`,
    action: 'Deny leave',
    fields: [{ name: 'note', label: 'Reason', type: 'textarea', required: true, maxLength: 255, hint: 'The medic sees this message.' }],
    onSubmit: async ({ note }) => { await call('leave:review', { id: request.id, decision: 'denied', note }); toast('Leave denied'); leave.reload(); },
  });

  return (
    <>
      <PageHead note="Decide on time off, and see who is already away." />
      <div className="page">
        <Load from={leave}>
          {({ pending, upcoming }) => (
            <div className="cols-wide">
              {pending.length === 0 ? <Empty icon={CalendarCheck} title="No requests waiting">New leave requests show up here for your decision.</Empty> : (
                <div className="list">
                  {pending.map((request) => {
                    const away = new Set(upcoming.filter((other) => other.staff && other.staff.id !== request.staff?.id && other.from <= request.to && other.to >= request.from).map((other) => other.staff.name));
                    return (
                      <article key={request.id} className="leave-request">
                        <div className="row between"><Person staff={request.staff} /><span className="muted small">{ago(request.createdAt)}</span></div>
                        <p><b>{range(request)}</b>, {plural(request.days, 'day')} of {typeLabel(request.type).toLowerCase()} leave</p>
                        {request.reason && <p className="prose">{request.reason}</p>}
                        {away.size > 0 && <p className="leave-clash small">Also away then: {[...away].join(', ')}</p>}
                        {request.staff?.id === me.id ? <p className="muted small">Another leader has to decide on your own leave.</p> : (
                          <div className="row"><Button small kind="primary" disabled={busy} onClick={() => approve(request)}>Approve</Button><Button small kind="danger" onClick={() => deny(request)}>Deny</Button></div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
              <Panel title="Approved leave" tint>
                {upcoming.length === 0 ? <p className="muted">Nobody has time off planned.</p>
                  : <div className="list">{upcoming.map((entry) => <Person key={entry.id} staff={entry.staff} detail={range(entry)} />)}</div>}
              </Panel>
            </div>
          )}
        </Load>
      </div>
    </>
  );
}

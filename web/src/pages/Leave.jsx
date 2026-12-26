import { CalendarPlus } from 'lucide-react';
import { useAction, useApi, useApp } from '../lib/app.jsx';
import { call } from '../lib/nui.js';
import { Button, Chip, Empty, Fields, Load, Panel, useForm } from '../lib/ui.jsx';
import PageHead from '../lib/PageHead.jsx';
import { ago, day, plural } from '../lib/format.js';
import './leave.css';

const STATUS = {
  pending: { label: 'Waiting for review', tone: 'amber' },
  approved: { label: 'Approved', tone: 'green' },
  denied: { label: 'Denied', tone: 'red' },
  cancelled: { label: 'Withdrawn', tone: 'grey' },
};

const today = () => {
  const date = new Date();
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

function RequestForm({ onSent }) {
  const { meta } = useApp();
  const [run, busy] = useAction();
  const form = useForm([
    { name: 'type', label: 'Type of leave', type: 'select', required: true, options: meta.leaveTypes.map((item) => ({ value: item.code, label: item.label })) },
    { name: 'from', label: 'First day', type: 'date', required: true, half: true, min: today() },
    { name: 'to', label: 'Last day', type: 'date', required: true, half: true, min: today() },
    { name: 'reason', label: 'Reason', type: 'textarea', required: true, maxLength: 500, hint: 'Only you and leadership can read this.' },
  ]);
  const send = () => {
    const values = form.check();
    if (values) run(() => call('leave:request', values), 'Leave request sent', () => { form.reset(); return onSent(); });
  };
  return (
    <Panel title="Request leave">
      <Fields form={form} />
      <Button kind="primary" icon={CalendarPlus} className="leave-send" disabled={busy} onClick={send}>Send request</Button>
    </Panel>
  );
}

function Balance({ used, allowed }) {
  const left = Math.max(0, allowed - used);
  const slots = Math.max(allowed, used);
  return (
    <section className="leave-balance" aria-label="Leave balance">
      <div className="stat"><b>{left}</b><span>{left === 1 ? 'day' : 'days'} left this month</span></div>
      <div className="grow">
        <div className="leave-days" aria-hidden="true">{Array.from({ length: slots }, (_, index) => <i key={index} className={index < used ? 'on' : ''} />)}</div>
        <span className="small muted">{plural(used, 'day')} used of {allowed}. Only approved leave counts.</span>
      </div>
    </section>
  );
}

function Request({ request, onChanged }) {
  const { meta, confirm } = useApp();
  const [run, busy] = useAction();
  const status = STATUS[request.status];
  const type = meta.leaveTypes.find((item) => item.code === request.type)?.label || 'Leave';
  const cancel = async () => {
    const sure = await confirm({ title: 'Withdraw this request?', body: 'Leadership will no longer see it. You can send a new request at any time.', action: 'Withdraw request', danger: true });
    if (sure) run(() => call('leave:cancel', { id: request.id }), 'Request withdrawn', onChanged);
  };
  return (
    <div className="leave-request">
      <div className="grow">
        <div className="row"><b>{request.from === request.to ? day(request.from) : `${day(request.from)} to ${day(request.to)}`}</b><Chip tone={status.tone}>{status.label}</Chip></div>
        <p>{type}, {plural(request.days, 'day')}. {request.reason}</p>
        {request.note && <p className="leave-note"><b>{request.reviewedBy?.name || 'Leadership'}:</b> {request.note}</p>}
        <small className="muted">Sent {ago(request.createdAt).replace('Just', 'just')}{!request.note && request.reviewedBy ? `, reviewed by ${request.reviewedBy.name}` : ''}</small>
      </div>
      {request.status === 'pending' && <Button small kind="danger" disabled={busy} onClick={cancel}>Withdraw</Button>}
    </div>
  );
}

export default function Leave() {
  const leave = useApi('leave:mine', undefined, ['leave']);
  return (
    <>
      <PageHead note="Ask for time off and follow your requests." />
      <div className="page">
        <div className="leave-grid">
          <RequestForm onSent={leave.reload} />
          <Load from={leave}>
            {({ requests, used, allowed }) => (
              <div className="stack">
                <Balance used={used} allowed={allowed} />
                <Panel title="My requests">
                  {requests.length === 0
                    ? <Empty icon={CalendarPlus} title="No leave requests yet">Fill in the form to ask for time off. The answer appears here.</Empty>
                    : <div className="list">{requests.map((request) => <Request key={request.id} request={request} onChanged={leave.reload} />)}</div>}
                </Panel>
              </div>
            )}
          </Load>
        </div>
      </div>
    </>
  );
}

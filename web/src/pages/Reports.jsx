import { useEffect, useState } from 'react';
import { FilePenLine, FileText, Plus } from 'lucide-react';
import { useAction, useApi, useApp } from '../lib/app.jsx';
import { call } from '../lib/nui.js';
import { Button, Chip, Empty, Fields, Load, Person, Segmented, useForm } from '../lib/ui.jsx';
import PageHead from '../lib/PageHead.jsx';
import { ago, dateTime } from '../lib/format.js';
import './reports.css';

const STATUS = { submitted: ['Waiting for review', 'blue'], approved: ['Approved', 'green'], returned: ['Returned', 'red'] };
const StatusChip = ({ status }) => <Chip tone={STATUS[status][1]}>{STATUS[status][0]}</Chip>;

// New report, or a returned one when `report` is given.
function ReportForm({ report, linked, calls, onSaved, onCancel }) {
  const { meta } = useApp();
  const [run, busy] = useAction();
  const choices = [...calls];
  if (linked?.callId && !choices.some((entry) => entry.id === linked.callId)) choices.unshift({ id: linked.callId, title: linked.callTitle });
  const form = useForm([
    { name: 'type', label: 'Type', type: 'select', required: true, half: true, value: report?.type, options: meta.reportTypes.map(({ code, label }) => ({ value: code, label })) },
    { name: 'patient', label: 'Patient', required: true, maxLength: 80, half: true, value: report?.patient, placeholder: 'Full name, or a short description' },
    ...(report ? [] : [{
      name: 'callId', label: 'Call', type: 'select', value: linked?.callId || 0, hint: 'Calls you are on, and closed calls that still need a report.',
      options: [{ value: 0, label: 'Not linked to a call' }, ...choices.map((entry) => ({ value: entry.id, label: `${entry.title}, call ${entry.id}` }))],
    }]),
    { name: 'summary', label: 'What you found', type: 'textarea', required: true, maxLength: 3000, value: report?.summary, placeholder: 'Condition on arrival, injuries, how it happened' },
    { name: 'treatment', label: 'Treatment', type: 'textarea', required: true, maxLength: 3000, value: report?.treatment, placeholder: 'What you did, medicine used, how the patient left' },
  ]);
  const save = () => {
    const values = form.check();
    if (!values) return;
    const { callId, ...rest } = values;
    if (report) run(() => call('reports:update', { id: report.id, ...rest }), 'Report sent again', () => onSaved(report.id));
    else run(() => call('reports:create', { ...rest, callId: callId || null }), 'Report filed', ({ id }) => onSaved(id));
  };
  return (
    <div className="reports-paper">
      <h2>{report ? `Fix report ${report.id}` : 'New report'}</h2>
      {report?.note && <p className="reports-note"><b>{report.reviewedBy?.name || 'Reviewer'} asked for changes</b>{report.note}</p>}
      <Fields form={form} />
      <div className="row"><Button kind="primary" disabled={busy} onClick={save}>{report ? 'Send again' : 'File report'}</Button><Button onClick={onCancel}>Cancel</Button></div>
    </div>
  );
}

function ReportView({ report, onFix }) {
  const { me, meta, go } = useApp();
  const mine = report.author?.id === me.id;
  const type = meta.reportTypes.find((entry) => entry.code === report.type)?.label || report.type;
  return (
    <article className="reports-paper">
      <header className="row between"><div><h2>{report.patient}</h2><p className="muted">{type} report {report.id}</p></div><StatusChip status={report.status} /></header>
      {report.note && (
        <div className="reports-note">
          <b>{report.status === 'returned' ? `${report.reviewedBy?.name || 'Reviewer'} asked for changes` : `Note from ${report.reviewedBy?.name || 'the reviewer'}`}</b>{report.note}
          {mine && report.status === 'returned' && <Button small icon={FilePenLine} onClick={onFix}>Fix this report</Button>}
        </div>
      )}
      <section><h3>What the medic found</h3><p className="prose">{report.summary}</p></section>
      <section><h3>Treatment</h3><p className="prose">{report.treatment}</p></section>
      <footer className="row between">
        <Person staff={report.author} detail={`Filed ${dateTime(report.createdAt)}`} />
        {report.callId && <span className="muted">Call {report.callId}{report.callTitle && `, ${report.callTitle}`}</span>}
      </footer>
      {me.leader && !mine && report.status === 'submitted' && <div><Button onClick={() => go('supervision', 'reports')}>Review in Supervision Desk</Button></div>}
    </article>
  );
}

const SCOPES = [{ value: 'mine', label: 'My reports' }, { value: 'all', label: 'All reports' }];

export default function Reports({ params }) {
  const { me } = useApp();
  const [scope, setScope] = useState('mine');
  const [selected, setSelected] = useState(null);
  const [mode, setMode] = useState(params?.create ? 'new' : 'view'); // view, new, fix
  const [linked, setLinked] = useState(params);
  const reports = useApi('reports:list', { scope }, ['reports']);
  const assignments = useApi(mode === 'new' ? 'assignments:mine' : null, undefined, ['dispatch', 'reports']);

  useEffect(() => {
    if (params?.create) { setLinked(params); setMode('new'); }
  }, [params]);

  const saved = async (id) => {
    setScope('mine');
    setSelected(id);
    setMode('view');
    await reports.reload();
  };
  const startNew = () => { setLinked(null); setMode('new'); };
  const pick = (id) => { setSelected(id); setMode('view'); };

  return (
    <>
      <PageHead note="Reports go to leadership for review.">
        {me.leader && <Segmented label="Show" options={SCOPES} value={scope} onChange={(value) => { setScope(value); setSelected(null); setMode('view'); }} />}
        <Button kind="primary" icon={Plus} disabled={mode === 'new'} onClick={startNew}>New report</Button>
      </PageHead>
      <div className="page">
        <Load from={reports}>
          {(list) => {
            const current = list.find((report) => report.id === selected) || list[0];
            if (!list.length && mode !== 'new') return <Empty icon={FileText} title="No reports yet" action={<Button kind="primary" onClick={startNew}>New report</Button>}>File one after each patient you treat.</Empty>;
            return (
              <div className="split">
                <div className="reports-list">
                  {list.length === 0 && <p className="muted">Your reports are listed here.</p>}
                  {list.map((report) => (
                    <button key={report.id} type="button" className="pick" aria-current={mode !== 'new' && report === current ? 'true' : undefined} onClick={() => pick(report.id)}>
                      <span className="row between"><b className="clip">{report.patient}</b><span className="small muted num">{ago(report.createdAt)}</span></span>
                      <span className="row between"><span className="small muted clip">{scope === 'all' ? report.author?.name || 'Former staff member' : report.callTitle || 'Not linked to a call'}</span><StatusChip status={report.status} /></span>
                    </button>
                  ))}
                </div>
                {mode === 'new' ? (
                  assignments.error || assignments.data
                    ? <ReportForm key={linked?.callId || 'new'} linked={linked} calls={[...(assignments.data?.active || []), ...(assignments.data?.history || []).filter((entry) => !entry.reportFiled)]} onSaved={saved} onCancel={() => setMode('view')} />
                    : <p className="muted" role="status">Loading…</p>
                ) : mode === 'fix'
                  ? <ReportForm key={`fix-${current.id}`} report={current} calls={[]} onSaved={saved} onCancel={() => setMode('view')} />
                  : <ReportView key={current.id} report={current} onFix={() => { setSelected(current.id); setMode('fix'); }} />}
              </div>
            );
          }}
        </Load>
      </div>
    </>
  );
}

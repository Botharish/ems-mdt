import { useState } from 'react';
import { ClipboardPen, GraduationCap, UserMinus, UserPlus } from 'lucide-react';
import { call } from '../../lib/nui.js';
import { useAction, useApi, useApp } from '../../lib/app.jsx';
import { Avatar, Bar, Button, Chip, Empty, Load, Person } from '../../lib/ui.jsx';
import PageHead from '../../lib/PageHead.jsx';
import { date } from '../../lib/format.js';
import { average, evaluationFields, ModuleChip, Score, SCORES } from './shared.jsx';

function ModuleRow({ module, canSign, onSign }) {
  return (
    <li className="cadet-module">
      <details>
        <summary><b>{module.label}</b><ModuleChip status={module.status} />{module.score != null && <span className="num muted">{module.score}%</span>}</summary>
        <ul>{module.steps.map((step) => <li key={step}>{step}</li>)}</ul>
        {module.signedBy && <p className="muted small">Signed by {module.signedBy.name} on {date(module.updatedAt)}{module.note && `: ${module.note}`}</p>}
      </details>
      {canSign && <Button small kind={module.status === 'requested' ? 'primary' : ''} onClick={onSign}>{module.status === 'passed' ? 'Change result' : 'Sign off'}</Button>}
    </li>
  );
}

function CadetDetail({ id, onChanged, onRemoved }) {
  const { me, form, confirm, toast } = useApp();
  const [run, busy] = useAction();
  const cadet = useApi('cadets:get', { id }, ['cadets']);
  const canManage = me.leader && id !== me.id;
  const refresh = () => { cadet.reload(); onChanged(); };

  const sign = (module) => form({
    title: `Sign off: ${module.label}`,
    intro: module.description,
    action: 'Save result',
    fields: [
      { name: 'status', label: 'Result', type: 'select', required: true, half: true, value: 'passed', options: [{ value: 'passed', label: 'Passed' }, { value: 'failed', label: 'Needs a retry' }] },
      { name: 'score', label: 'Score in percent', type: 'number', required: true, half: true, min: 0, max: 100, value: module.score },
      { name: 'note', label: 'Note for the cadet', type: 'textarea', maxLength: 255 },
    ],
    onSubmit: async (values) => { await call('cadets:signoff', { id, key: module.key, ...values }); toast('Result saved'); refresh(); },
  });
  const evaluate = (staff) => form({
    title: `Evaluate ${staff.name}`,
    action: 'Save evaluation',
    fields: evaluationFields,
    onSubmit: async (values) => { await call('cadets:evaluate', { id, ...values }); toast('Evaluation saved'); refresh(); },
  });
  const remove = async (staff) => {
    const sure = await confirm({ title: 'Remove from cadet training?', body: `${staff.name} leaves the cadet list. Results and evaluations are kept.`, action: 'Remove', danger: true });
    if (sure) run(() => call('cadets:enroll', { staffId: id, enrolled: false }), 'Removed from cadet training', onRemoved);
  };

  return (
    <Load from={cadet}>
      {({ staff, modules, evaluations }) => {
        const passed = modules.filter((module) => module.status === 'passed').length;
        return (
          <div className="stack cadet-detail">
            <div className="row">
              <Avatar staff={staff} large />
              <div className="grow"><h2>{staff.name}</h2><p className="muted">{staff.rank}, {passed} of {modules.length} modules passed</p></div>
              {canManage && <><Button icon={ClipboardPen} onClick={() => evaluate(staff)}>Evaluate</Button><Button kind="danger" icon={UserMinus} label="Remove from cadet training" disabled={busy} onClick={() => remove(staff)} /></>}
            </div>
            <section>
              <h3>Training modules</h3>
              <ul className="cadet-modules">{modules.map((module) => <ModuleRow key={module.key} module={module} canSign={canManage} onSign={() => sign(module)} />)}</ul>
            </section>
            <section>
              <h3>Evaluations</h3>
              {evaluations.length ? (
                <div className="list">
                  {evaluations.map((entry) => (
                    <div key={entry.id} className="cadet-evaluation">
                      <div><b className="cadet-average num">{average(entry).toFixed(1)}</b><span className="muted small">{date(entry.createdAt)}</span></div>
                      <dl>{SCORES.map(({ key, label }) => <div key={key}><dt>{label}</dt><dd><Score value={entry[key]} label={label} /></dd></div>)}</dl>
                      <div><p className="prose">{entry.note}</p><p className="muted small">{entry.evaluator?.name || 'Former staff'}</p></div>
                    </div>
                  ))}
                </div>
              ) : <p className="muted">No evaluations yet.</p>}
            </section>
          </div>
        );
      }}
    </Load>
  );
}

export default function CadetList({ params }) {
  const { me, form, toast } = useApp();
  const cadets = useApi('cadets:list', undefined, ['cadets']);
  const [picked, setPicked] = useState(params?.id ?? null);

  const enroll = () => form({
    title: 'Enrol a cadet',
    intro: 'They get every training module and show up in this list.',
    action: 'Enrol',
    fields: [{ name: 'staffId', label: 'Staff member', type: 'staff', required: true, exclude: [me.id, ...(cadets.data || []).map((row) => row.staff.id)] }],
    onSubmit: async ({ staffId }) => { await call('cadets:enroll', { staffId, enrolled: true }); toast('Cadet enrolled'); setPicked(staffId); cadets.reload(); },
  });

  return (
    <>
      <PageHead note="New medics in training and how far they have come.">
        {me.leader && <Button kind="primary" icon={UserPlus} onClick={enroll}>Enrol a cadet</Button>}
      </PageHead>
      <div className="page">
        <Load from={cadets}>
          {(list) => {
            if (!list.length) return <Empty icon={GraduationCap} title="No cadets in training">New recruits are added automatically. Leadership can also enrol someone by hand.</Empty>;
            // Everyone can see the list, but only leadership can open another medic's file.
            const canOpen = (row) => me.leader || row.staff.id === me.id;
            const id = picked ?? list.find(canOpen)?.staff.id;
            return (
              <div className="split">
                <div className="stack sm">
                  {list.map((row) => (
                    <button key={row.staff.id} type="button" className="pick cadet-pick" disabled={!canOpen(row)} aria-current={row.staff.id === id ? 'true' : undefined} onClick={() => setPicked(row.staff.id)}>
                      <Person staff={row.staff} />
                      <div className="row cadet-progress"><div className="grow"><Bar value={row.passed} max={row.total} label="Modules passed" /></div><span className="num small">{row.passed} of {row.total}</span></div>
                      {row.requested > 0 && <Chip tone="amber">{row.requested} to sign off</Chip>}
                    </button>
                  ))}
                </div>
                <div>
                  {id ? <CadetDetail key={id} id={id} onChanged={cadets.reload} onRemoved={() => { setPicked(null); return cadets.reload(); }} />
                    : <Empty icon={GraduationCap} title="Training files are private">Only leadership and the cadet can open a training file.</Empty>}
                </div>
              </div>
            );
          }}
        </Load>
      </div>
    </>
  );
}

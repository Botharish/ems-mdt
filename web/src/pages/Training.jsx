import { useAction, useApi, useApp } from '../lib/app.jsx';
import { call } from '../lib/nui.js';
import { Bar, Button, Chip, Load } from '../lib/ui.jsx';
import PageHead from '../lib/PageHead.jsx';
import { ago, date } from '../lib/format.js';
import './training.css';

const STATUS = { not_started: ['Not started', 'grey'], requested: ['Waiting for sign-off', 'blue'], passed: ['Passed', 'green'], failed: ['Try again', 'red'] };

function Module({ module, busy, onRequest }) {
  const [label, tone] = STATUS[module.status];
  const open = module.status === 'not_started' || module.status === 'failed';
  return (
    <li className="training-module">
      <div>
        <h2>{module.label}</h2>
        <p className="muted">{module.description}</p>
      </div>
      <ol>{module.steps.map((step) => <li key={step}>{step}</li>)}</ol>
      <div className="training-state">
        <Chip tone={tone}>{label}</Chip>
        {module.score != null && <span className="num">Score {module.score}%</span>}
        {module.signedBy && <span className="small muted">{module.signedBy.name}, {date(module.updatedAt)}</span>}
        {module.status === 'requested' && <span className="small muted">Requested {ago(module.updatedAt).toLowerCase()}</span>}
        {module.note && <p className="small">{module.note}</p>}
        {open && <Button small disabled={busy} onClick={onRequest}>{module.status === 'failed' ? 'Request again' : 'Request sign-off'}</Button>}
      </div>
    </li>
  );
}

export default function Training() {
  const training = useApi('training:mine', undefined, ['cadets']);
  const [run, busy] = useAction();
  const { go } = useApp();
  return (
    <>
      <PageHead note="Practise the steps, then ask leadership to watch you and sign the module off.">
        <Button onClick={() => go('cadets')}>Cadet Operations</Button>
      </PageHead>
      <div className="page">
        <Load from={training}>
          {({ modules, passed, total }) => (
            <>
              <div className="training-progress"><b>{passed} of {total} modules passed</b><Bar value={passed} max={total} label="Modules passed" /></div>
              <ul className="training-list">
                {modules.map((module) => (
                  <Module key={module.key} module={module} busy={busy} onRequest={() => run(() => call('training:request', { key: module.key }), 'Sign-off requested', training.reload)} />
                ))}
              </ul>
            </>
          )}
        </Load>
      </div>
    </>
  );
}

import { call } from '../../lib/nui.js';
import { useAction, useApi, useApp } from '../../lib/app.jsx';
import { Button } from '../../lib/ui.jsx';
import PageHead from '../../lib/PageHead.jsx';
import { ModuleChip } from './shared.jsx';

export default function Curriculum() {
  const { me, meta, go } = useApp();
  const mine = useApi(me.cadet ? 'training:mine' : null, undefined, ['cadets']);
  const [run, busy] = useAction();
  const request = (key) => run(() => call('training:request', { key }), 'Sign-off requested', mine.reload);
  return (
    <>
      <PageHead note="What every cadet has to master before going out alone.">
        {me.leader && <Button onClick={() => go('cadets', 'list')}>Sign off a cadet</Button>}
      </PageHead>
      <div className="page">
        {mine.error && <p className="form-error" role="alert">{mine.error}</p>}
        <div className={me.cadet ? 'curriculum own' : 'curriculum'}>
          {meta.trainingModules.map((module) => {
            const own = mine.data?.modules.find((entry) => entry.key === module.key);
            return (
              <section key={module.key}>
                <div><h2>{module.label}</h2><p className="muted">{module.description}</p></div>
                <ol>{module.steps.map((step) => <li key={step}>{step}</li>)}</ol>
                {own && (
                  <div className="curriculum-own">
                    <ModuleChip status={own.status} />
                    {['not_started', 'failed'].includes(own.status) && <Button small disabled={busy} onClick={() => request(module.key)}>Request sign-off</Button>}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      </div>
    </>
  );
}

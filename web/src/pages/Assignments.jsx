import { CircleCheck, ClipboardList, FilePenLine, LogOut, Route, Siren } from 'lucide-react';
import { useApi, useApp } from '../lib/app.jsx';
import { Button, Chip, Empty, Load, MetaChip, Panel, Stat } from '../lib/ui.jsx';
import PageHead from '../lib/PageHead.jsx';
import { ago, plural } from '../lib/format.js';
import { StateSteps, outcomeLabel, useCallActions, useMinuteTick } from './calls.jsx';

function ActiveCall({ call, actions }) {
  const { me, meta, go } = useApp();
  const others = call.responders.filter((entry) => entry.staff.id !== me.id);
  return (
    <article className="assignments-active">
      <header>
        <div className="row between">
          <div className="row"><MetaChip list={meta.priorities} field="value" value={call.priority} />{call.code && <Chip>{call.code}</Chip>}</div>
          <span className="small muted num">Received {ago(call.createdAt).toLowerCase()}</span>
        </div>
        <h2>{call.title}</h2>
        <p className="muted">{call.location || 'Location unknown'}</p>
      </header>
      {call.description && <p className="prose">{call.description}</p>}
      <StateSteps call={call} busy={actions.busy} onChange={(state) => actions.setState(call, state)} />
      <p className="small muted">{others.length ? `With you: ${others.map((entry) => entry.staff.name).join(', ')}` : 'You are the only medic on this call.'}</p>
      <div className="row wrap">
        <Button kind="primary" icon={CircleCheck} onClick={() => actions.close(call)}>Close call</Button>
        <Button icon={Route} disabled={!call.coords || actions.busy} title={call.coords ? undefined : 'This call has no map position'} onClick={() => actions.route(call)}>Set route</Button>
        <Button icon={Siren} onClick={() => go('dispatch', null, { id: call.id })}>Open in dispatch</Button>
        <Button kind="quiet" icon={LogOut} disabled={actions.busy} onClick={() => actions.detach(call)}>Detach</Button>
      </div>
    </article>
  );
}

export default function Assignments() {
  const { meta, go } = useApp();
  const mine = useApi('assignments:mine', undefined, ['dispatch', 'reports']);
  const actions = useCallActions(mine.reload);
  useMinuteTick();
  const fileReport = (call) => go('reports', null, { create: true, callId: call.id, callTitle: call.title });
  const needsReport = (call) => !call.reportFiled && meta.outcomes.find((outcome) => outcome.code === call.outcome)?.rewarded;
  return (
    <>
      <PageHead note="Calls you are on, and the paperwork that follows." />
      <div className="page">
        <Load from={mine}>
          {({ active, history, week }) => {
            const open = history.filter(needsReport);
            return (
              <div className="stack">
                <div className="cols-wide">
                  <div className="stack">
                    {active.length ? active.map((call) => <ActiveCall key={call.id} call={call} actions={actions} />) : (
                      <Panel><Empty icon={ClipboardList} title="You are not on a call" action={<Button kind="primary" onClick={() => go('dispatch')}>Open Active Dispatch</Button>}>Attach to a call there and it moves here, with your next steps.</Empty></Panel>
                    )}
                  </div>
                  <div className="stack">
                    <Panel title="This week" tint><div className="assignments-week"><Stat value={week.calls} label="Calls completed" /><Stat value={week.reports} label="Reports filed" /></div></Panel>
                    <Panel title="Reports to write" side={open.length > 0 && <Chip tone="amber">{open.length}</Chip>}>
                      {open.length ? (
                        <div className="list">
                          {open.map((call) => (
                            <div key={call.id} className="row between">
                              <div className="grow"><b className="clip" style={{ display: 'block' }}>{call.title}</b><span className="small muted">Closed {ago(call.closedAt).toLowerCase()}</span></div>
                              <Button small icon={FilePenLine} onClick={() => fileReport(call)}>File report</Button>
                            </div>
                          ))}
                        </div>
                      ) : <p className="muted">Every call you closed has a report.</p>}
                    </Panel>
                  </div>
                </div>
                <Panel title="My closed calls" side={history.length > 0 && <span className="small muted">Last {plural(history.length, 'call')}</span>}>
                  {history.length ? (
                    <table className="table">
                      <thead><tr><th>Call</th><th>Location</th><th>Outcome</th><th>Closed</th><th>Report</th></tr></thead>
                      <tbody>
                        {history.map((call) => (
                          <tr key={call.id}>
                            <td className="strong">{call.title}</td><td>{call.location}</td><td>{outcomeLabel(meta, call.outcome)}</td><td>{ago(call.closedAt)}</td>
                            <td>{call.reportFiled ? <Chip tone="green">Filed</Chip> : needsReport(call) ? <Chip tone="amber">Missing</Chip> : <span className="muted">Not needed</span>}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : <p className="muted">Calls you worked on are listed here after they are closed.</p>}
                </Panel>
              </div>
            );
          }}
        </Load>
      </div>
    </>
  );
}

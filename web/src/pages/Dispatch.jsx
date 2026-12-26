import { useState } from 'react';
import { LogOut, Plus, Route, Siren, UserPlus } from 'lucide-react';
import { useApi, useApp } from '../lib/app.jsx';
import { call as request } from '../lib/nui.js';
import { Button, Chip, Empty, Load, MetaChip, Modal, Person, Segmented } from '../lib/ui.jsx';
import PageHead from '../lib/PageHead.jsx';
import { ago, dateTime, plural, time } from '../lib/format.js';
import { StateSteps, outcomeLabel, useCallActions, useMinuteTick } from './calls.jsx';

function CallItem({ call, active, onPick }) {
  const { me, meta } = useApp();
  const mine = call.responders.some((entry) => entry.staff.id === me.id);
  return (
    <button type="button" className="pick dispatch-item" aria-current={active ? 'true' : undefined} onClick={onPick}>
      <span className="row between"><MetaChip list={meta.priorities} field="value" value={call.priority} /><span className="small muted num">{ago(call.createdAt)}</span></span>
      <b className="clip">{call.title}</b>
      <span className="small muted clip">{call.location}</span>
      <span className="small strong">{mine ? 'You are on this call' : call.responders.length ? `${plural(call.responders.length, 'medic')} responding` : 'No medic yet'}</span>
    </button>
  );
}

function CallDetail({ call, actions }) {
  const { me, meta } = useApp();
  const mine = call.responders.some((entry) => entry.staff.id === me.id);
  return (
    <article className="dispatch-detail">
      <header>
        <div className="row"><MetaChip list={meta.priorities} field="value" value={call.priority} />{call.code && <Chip>{call.code}</Chip>}<span className="muted small">Call {call.id}</span></div>
        <h2>{call.title}</h2>
      </header>
      {call.description && <p className="prose">{call.description}</p>}
      <dl className="dispatch-facts">
        <div><dt>Location</dt><dd>{call.location || 'Unknown'}</dd></div>
        <div><dt>Caller</dt><dd>{call.caller || 'Unknown'}</dd></div>
        <div><dt>Received</dt><dd className="num">{time(call.createdAt)}</dd></div>
      </dl>
      <div className="row wrap">
        {!mine && <Button kind="primary" icon={Siren} disabled={actions.busy} onClick={() => actions.attach(call)}>Attach to call</Button>}
        <Button icon={Route} disabled={!call.coords || actions.busy} title={call.coords ? undefined : 'This call has no map position'} onClick={() => actions.route(call)}>Set route</Button>
        {mine && <Button icon={LogOut} disabled={actions.busy} onClick={() => actions.detach(call)}>Detach</Button>}
        {(mine || me.leader) && <Button kind="danger" onClick={() => actions.close(call)}>Close call</Button>}
      </div>
      {mine && (
        <section className="dispatch-section">
          <h3>My state</h3>
          <StateSteps call={call} busy={actions.busy} onChange={(state) => actions.setState(call, state)} />
        </section>
      )}
      <section className="dispatch-section">
        <div className="row between"><h3>Responders</h3>{me.leader && <Button small icon={UserPlus} onClick={() => actions.assign(call)}>Assign medic</Button>}</div>
        {call.responders.length ? (
          <div className="list">
            {call.responders.map((entry) => <div key={entry.staff.id} className="row between"><Person staff={entry.staff} /><MetaChip list={meta.callStates} value={entry.state} /></div>)}
          </div>
        ) : <p className="muted">Nobody is on this call yet. Attach to it if you are free.</p>}
      </section>
    </article>
  );
}

function Live({ live, selected, onSelect }) {
  const actions = useCallActions(live.reload);
  useMinuteTick();
  return (
    <Load from={live}>
      {({ calls }) => {
        if (!calls.length) return <Empty icon={Siren} title="No live calls">New calls show up here as soon as they come in. Use Create call when someone asks for help over the radio.</Empty>;
        const current = calls.find((entry) => entry.id === selected) || calls[0];
        return (
          <div className="split">
            <div className="dispatch-list">{calls.map((entry) => <CallItem key={entry.id} call={entry} active={entry === current} onPick={() => onSelect(entry.id)} />)}</div>
            <CallDetail key={current.id} call={current} actions={actions} />
          </div>
        );
      }}
    </Load>
  );
}

function ClosedCall({ call, onClose }) {
  const { meta } = useApp();
  return (
    <Modal title={call.title} onClose={onClose}>
      <div className="stack">
        <div className="row"><MetaChip list={meta.priorities} field="value" value={call.priority} />{call.code && <Chip>{call.code}</Chip>}<span className="muted small">Call {call.id}</span></div>
        <dl className="kv">
          <dt>Outcome</dt><dd>{outcomeLabel(meta, call.outcome)}</dd>
          <dt>Location</dt><dd>{call.location || 'Unknown'}</dd>
          <dt>Caller</dt><dd>{call.caller || 'Unknown'}</dd>
          <dt>Received</dt><dd>{dateTime(call.createdAt)}</dd>
          <dt>Closed</dt><dd>{dateTime(call.closedAt)}{call.closedBy && ` by ${call.closedBy.name}`}</dd>
        </dl>
        {call.note && <p className="prose">{call.note}</p>}
        {call.responders.map((person) => <Person key={person.id} staff={person} />)}
      </div>
    </Modal>
  );
}

function History() {
  const { meta } = useApp();
  const history = useApi('dispatch:history', undefined, ['dispatch']);
  const [open, setOpen] = useState(null);
  return (
    <Load from={history}>
      {(calls) => (calls.length === 0 ? <Empty icon={Siren} title="No closed calls yet">Calls move here after someone closes them.</Empty> : (
        <>
          <table className="table">
            <thead><tr><th>Call</th><th>Priority</th><th>Outcome</th><th>Responders</th><th>Closed</th><th aria-label="Details" /></tr></thead>
            <tbody>
              {calls.map((entry) => (
                <tr key={entry.id}>
                  <td><b>{entry.title}</b><div className="small muted">{entry.location}</div></td>
                  <td><MetaChip list={meta.priorities} field="value" value={entry.priority} /></td>
                  <td>{outcomeLabel(meta, entry.outcome)}</td>
                  <td>{entry.responders.map((person) => person.name).join(', ') || 'None'}</td>
                  <td>{ago(entry.closedAt)}</td>
                  <td className="num"><Button small onClick={() => setOpen(entry)}>Details</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
          {open && <ClosedCall call={open} onClose={() => setOpen(null)} />}
        </>
      ))}
    </Load>
  );
}

const VIEWS = [{ value: 'live', label: 'Live calls' }, { value: 'history', label: 'Closed calls' }];

export default function Dispatch({ params }) {
  const { meta, form, toast } = useApp();
  const [view, setView] = useState('live');
  const [selected, setSelected] = useState(params?.id);
  const live = useApi('dispatch:list', undefined, ['dispatch']);

  const create = () => form({
    title: 'Create call',
    action: 'Create call',
    fields: [
      { name: 'title', label: 'What happened', required: true, maxLength: 120, placeholder: 'Unconscious person' },
      { name: 'priority', label: 'Priority', type: 'select', required: true, value: 2, half: true, options: meta.priorities },
      { name: 'code', label: 'Radio code', maxLength: 16, placeholder: '10-52', half: true },
      { name: 'description', label: 'Details', type: 'textarea', maxLength: 500, placeholder: 'Number of patients, dangers on scene, who is already there' },
      { name: 'location', label: 'Location', maxLength: 120, placeholder: 'Street and area' },
      { name: 'here', label: 'Use my current position, so medics can set a route to it', type: 'checkbox' },
    ],
    onSubmit: async (values) => {
      const { id } = await request('dispatch:create', values);
      setView('live');
      setSelected(id);
      toast('Call created');
      await live.reload();
    },
  });

  const waiting = live.data?.calls.filter((entry) => !entry.responders.length).length;
  const note = !live.data ? undefined : waiting ? `${plural(waiting, 'call')} waiting for a medic.` : live.data.calls.length ? 'Every live call has a medic.' : 'All quiet right now.';
  return (
    <>
      <PageHead note={note}>
        <Segmented label="Show" options={VIEWS} value={view} onChange={setView} />
        <Button kind="primary" icon={Plus} onClick={create}>Create call</Button>
      </PageHead>
      <div className="page">{view === 'live' ? <Live live={live} selected={selected} onSelect={setSelected} /> : <History />}</div>
    </>
  );
}

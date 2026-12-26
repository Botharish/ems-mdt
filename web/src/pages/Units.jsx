import { LogIn, LogOut, Plus, Siren } from 'lucide-react';
import { useAction, useApi, useApp } from '../lib/app.jsx';
import { call } from '../lib/nui.js';
import { Button, Chip, Load, MetaChip, Person } from '../lib/ui.jsx';
import PageHead from '../lib/PageHead.jsx';
import { ago, plural } from '../lib/format.js';
import { useMinuteTick } from './calls.jsx';
import './units.css';

// One button per status: shows how many medics have it and sets my own.
function StatusBoard({ everyone, busy, onPick }) {
  const { me, meta } = useApp();
  return (
    <section aria-label="Set my status" className="units-board">
      {meta.statuses.map((status) => (
        <button key={status.code} type="button" className={`t-${status.tone}`} aria-pressed={me.status === status.code} disabled={busy}
          onClick={() => onPick(me.status === status.code ? null : status.code)}>
          <b>{everyone.filter((medic) => medic.status === status.code).length}</b>
          <span><strong>{status.label}</strong><small>{status.tag}</small></span>
        </button>
      ))}
    </section>
  );
}

function Medic({ medic }) {
  const { me, meta, go } = useApp();
  return (
    <li>
      <Person staff={medic} detail={medic.id === me.id ? 'You' : undefined} />
      <div className="units-status">
        {medic.status ? <MetaChip list={meta.statuses} value={medic.status} /> : <Chip>No status</Chip>}
        {medic.status && medic.statusSince && <small className="muted num">{ago(medic.statusSince)}</small>}
      </div>
      {medic.callId ? <Button small icon={Siren} onClick={() => go('dispatch', null, { id: medic.callId })}><span className="clip">{medic.callTitle}</span></Button> : <span className="small muted">No call</span>}
    </li>
  );
}

export default function Units() {
  const { me, form, toast, refreshMe } = useApp();
  const list = useApi('units:list', undefined, ['units', 'dispatch']);
  const [run, busy] = useAction();
  useMinuteTick();
  const refresh = () => Promise.all([list.reload(), refreshMe()]);

  const create = () => form({
    title: 'Create a unit',
    intro: me.unitId ? 'You leave your current unit when you create a new one.' : undefined,
    action: 'Create unit',
    fields: [
      { name: 'callsign', label: 'Call sign', required: true, maxLength: 12, placeholder: 'AMB-2', half: true },
      { name: 'vehicle', label: 'Vehicle', required: true, maxLength: 40, placeholder: 'Ambulance', half: true },
    ],
    onSubmit: async (values) => {
      await call('units:create', values);
      toast('Unit created');
      await refresh();
    },
  });

  return (
    <>
      <PageHead note="Who is on duty, what they are doing and who they ride with.">
        <Button kind="primary" icon={Plus} onClick={create}>Create unit</Button>
      </PageHead>
      <div className="page">
        <Load from={list}>
          {({ units, solo }) => (
            <div className="stack">
              <StatusBoard everyone={[...units.flatMap((unit) => unit.members), ...solo]} busy={busy} onPick={(code) => run(() => call('units:status', { code }), null, refresh)} />
              <div className="units-list">
                {units.map((unit) => {
                  const mine = unit.members.some((medic) => medic.id === me.id);
                  return (
                    <section key={unit.id}>
                      <header>
                        <h2>{unit.callsign}</h2>
                        <p className="muted">{unit.vehicle}, {plural(unit.members.length, 'medic')}</p>
                        {mine
                          ? <Button small icon={LogOut} disabled={busy} onClick={() => run(() => call('units:leave'), `You left ${unit.callsign}`, refresh)}>Leave unit</Button>
                          : <Button small icon={LogIn} disabled={busy} onClick={() => run(() => call('units:join', { id: unit.id }), `You joined ${unit.callsign}`, refresh)}>Join unit</Button>}
                      </header>
                      <ul>{unit.members.map((medic) => <Medic key={medic.id} medic={medic} />)}</ul>
                    </section>
                  );
                })}
                <section>
                  <header><h2>No unit</h2><p className="muted">{units.length ? 'On duty without a unit' : 'Create a unit to ride together'}</p></header>
                  {solo.length ? <ul>{solo.map((medic) => <Medic key={medic.id} medic={medic} />)}</ul> : <p className="muted">Everyone on duty is in a unit.</p>}
                </section>
              </div>
            </div>
          )}
        </Load>
      </div>
    </>
  );
}

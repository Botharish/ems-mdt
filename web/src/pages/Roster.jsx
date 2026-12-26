import { useState } from 'react';
import { ArrowLeft, Search, Star, Users } from 'lucide-react';
import { useAction, useApi, useApp } from '../lib/app.jsx';
import { call } from '../lib/nui.js';
import { Avatar, Button, Chip, Empty, Load, MetaChip, Panel, Person, Segmented, Stat } from '../lib/ui.jsx';
import PageHead from '../lib/PageHead.jsx';
import { ago, date, day, duration, plural } from '../lib/format.js';
import './roster.css';

const SHOW = [{ value: 'all', label: 'Everyone' }, { value: 'on', label: 'On duty' }, { value: 'off', label: 'Off duty' }];
const CONDUCT = { commendation: { label: 'Commendation', tone: 'green' }, warning: { label: 'Warning', tone: 'amber' }, strike: { label: 'Strike', tone: 'red' } };
const REPORT = { submitted: { label: 'Waiting for review', tone: 'amber' }, approved: { label: 'Approved', tone: 'green' }, returned: { label: 'Returned', tone: 'red' } };
const LEAVE = { pending: { label: 'Waiting for review', tone: 'amber' }, approved: { label: 'Approved', tone: 'green' }, denied: { label: 'Denied', tone: 'red' }, cancelled: { label: 'Withdrawn', tone: 'grey' } };
const StateChip = ({ map, value }) => <Chip tone={map[value]?.tone}>{map[value]?.label || value}</Chip>;

function Presence({ member }) {
  const { meta } = useApp();
  if (!member.online) return <span className="muted">{member.lastSeen ? `Seen ${ago(member.lastSeen).replace('Just', 'just')}` : 'Never opened the tablet'}</span>;
  return member.status ? <MetaChip list={meta.statuses} value={member.status} /> : <Chip tone="green">On duty</Chip>;
}

const Rating = ({ value }) => (value == null ? <span className="muted">None</span> : <span className="roster-rating"><Star aria-hidden="true" />{Number(value).toFixed(1)}</span>);

// ───────── One staff member ─────────

function Manage({ member, onChanged }) {
  const { me, meta, confirm } = useApp();
  const [run, busy] = useAction();
  const [callsign, setCallsign] = useState(member.callsign || '');
  const [grade, setGrade] = useState(member.grade);
  const ranks = meta.grades.filter((entry) => entry.grade < me.grade);
  const next = ranks.find((entry) => entry.grade === grade);

  const saveCallsign = () => run(() => call('roster:callsign', { id: member.id, callsign: callsign.trim() }), 'Callsign saved', onChanged);
  const saveGrade = async () => {
    const up = grade > member.grade;
    const sure = await confirm({
      title: `${up ? 'Promote' : 'Demote'} ${member.name}?`,
      body: `They move from ${member.rank} to ${next.label}. Mission progress starts again at the new rank.`,
      action: up ? 'Promote' : 'Demote',
      danger: !up,
    });
    if (sure) run(() => call('roster:grade', { id: member.id, grade }), 'Rank changed', onChanged);
  };

  return (
    <Panel title="Manage record" tint>
      <div className="stack sm">
        <div className="field">
          <span>Callsign</span>
          <div className="row">
            <input className="input" aria-label="Callsign" value={callsign} maxLength={12} placeholder="M-24" onChange={(event) => setCallsign(event.target.value)} />
            <Button disabled={busy || callsign.trim() === (member.callsign || '')} onClick={saveCallsign}>Save</Button>
          </div>
        </div>
        {member.canManage && (
          <div className="field">
            <span>Rank</span>
            <div className="row">
              <select className="input" aria-label="Rank" value={grade} onChange={(event) => setGrade(Number(event.target.value))}>
                {ranks.map((entry) => <option key={entry.grade} value={entry.grade}>{entry.label}</option>)}
              </select>
              <Button disabled={busy || grade === member.grade || !next} onClick={saveGrade}>Change</Button>
            </div>
          </div>
        )}
      </div>
    </Panel>
  );
}

function History({ title, items, empty, children }) {
  return (
    <section className="roster-history">
      <h3>{title}</h3>
      {items.length === 0 ? <p className="muted">{empty}</p> : <ul>{items.map((item) => <li key={item.id}>{children(item)}</li>)}</ul>}
    </section>
  );
}

function Member({ id, onBack, onChanged }) {
  const { me, meta } = useApp();
  const record = useApi('roster:get', { id }, ['me']);
  const refresh = () => { onChanged(); return record.reload(); };
  const labelOf = (list, code) => list.find((item) => item.code === code)?.label || code;
  return (
    <>
      <Button small kind="quiet" icon={ArrowLeft} className="roster-back" onClick={onBack}>All staff</Button>
      <Load from={record}>
        {(member) => (
          <div className="roster-file">
            <aside className="stack">
              <div className="roster-id">
                <Avatar staff={member} large />
                <h2>{member.name}</h2>
                <p className="muted">{member.rank}, grade {member.grade}</p>
                <Presence member={member} />
              </div>
              <dl className="kv">
                <dt>Callsign</dt><dd>{member.callsign || 'None'}</dd>
                <dt>Joined</dt><dd>{date(member.joinedAt)}</dd>
                <dt>Cadet</dt><dd>{member.cadet ? 'Yes' : 'No'}</dd>
              </dl>
              {member.canManage || member.id === me.id
                ? <Manage key={`${member.callsign}|${member.grade}`} member={member} onChanged={refresh} />
                : <p className="small muted">You can only change records of staff below your rank.</p>}
            </aside>
            <div className="stack">
              <Panel title="Last 30 days">
                <div className="roster-stats">
                  <Stat value={duration(member.dutyMinutes)} label="On duty" />
                  <Stat value={member.calls} label="Calls" />
                  <Stat value={member.reports} label="Reports" />
                  {meta.ratings && <Stat value={member.rating == null ? 'None' : Number(member.rating).toFixed(1)} label="Patient rating" />}
                  <Stat value={member.strikes} label="Active strikes" />
                </div>
              </Panel>
              <div className="roster-histories">
                <History title="Conduct" items={member.conduct} empty="Nothing on record.">
                  {(entry) => <><div className="row"><StateChip map={CONDUCT} value={entry.type} />{!entry.active && <Chip>Removed</Chip>}<span className="small muted">{date(entry.createdAt)}</span></div><p>{entry.reason}</p></>}
                </History>
                <History title="Awards" items={member.awards} empty="No awards yet.">
                  {(award) => <><div className="row"><Chip tone={meta.awardTypes.find((item) => item.code === award.type)?.tone}>{labelOf(meta.awardTypes, award.type)}</Chip><span className="small muted">{date(award.createdAt)}</span></div><p>{award.citation}</p></>}
                </History>
                <History title="Medical reports" items={member.reportsRecent} empty="No reports filed yet.">
                  {(report) => <><div className="row"><b>{labelOf(meta.reportTypes, report.type)}, {report.patient}</b><StateChip map={REPORT} value={report.status} /></div><p className="muted">{report.summary}</p></>}
                </History>
                <History title="Leave" items={member.leave} empty="No leave requests.">
                  {(leave) => <><div className="row"><b>{labelOf(meta.leaveTypes, leave.type)}, {plural(leave.days, 'day')}</b><StateChip map={LEAVE} value={leave.status} /></div><p className="muted">{leave.from === leave.to ? day(leave.from) : `${day(leave.from)} to ${day(leave.to)}`}</p></>}
                </History>
              </div>
            </div>
          </div>
        )}
      </Load>
    </>
  );
}

// ───────── The full list ─────────

function StaffTable({ list, filters, setFilters, onOpen }) {
  const { meta } = useApp();
  const { text, grade, show } = filters;
  const set = (change) => setFilters({ ...filters, ...change });
  const wanted = text.trim().toLowerCase();
  const rows = list.filter((member) => (!wanted || `${member.name} ${member.callsign || ''}`.toLowerCase().includes(wanted))
    && (grade === '' || member.grade === Number(grade))
    && (show === 'all' || member.online === (show === 'on')));
  return (
    <>
      <div className="roster-filters">
        <div className="roster-search"><Search aria-hidden="true" /><input className="input" aria-label="Search by name or callsign" placeholder="Search by name or callsign" value={text} onChange={(event) => set({ text: event.target.value })} /></div>
        <select className="input" aria-label="Rank" value={grade} onChange={(event) => set({ grade: event.target.value })}>
          <option value="">All ranks</option>
          {[...meta.grades].reverse().map((entry) => <option key={entry.grade} value={entry.grade}>{entry.label}</option>)}
        </select>
        <Segmented label="Show" options={SHOW} value={show} onChange={(value) => set({ show: value })} />
        <span className="muted">{plural(rows.length, 'person', 'people')}</span>
      </div>
      {rows.length === 0 ? <Empty icon={Users} title="Nobody matches these filters">Try another name, or show all ranks.</Empty> : (
        <table className="table">
          <thead>
            <tr><th>Name</th><th>Status</th><th className="num">On duty</th><th className="num">Calls</th><th className="num">Reports</th>{meta.ratings && <th className="num">Rating</th>}<th className="num">Strikes</th></tr>
          </thead>
          <tbody>
            {rows.map((member) => (
              <tr key={member.id} className="link" onClick={() => onOpen(member.id)}>
                <td><button type="button" className="roster-open" onClick={(event) => { event.stopPropagation(); onOpen(member.id); }}><Person staff={member} /></button></td>
                <td><Presence member={member} /></td>
                <td className="num">{duration(member.dutyMinutes)}</td>
                <td className="num">{member.calls}</td>
                <td className="num">{member.reports}</td>
                {meta.ratings && <td className="num"><Rating value={member.rating} /></td>}
                <td className="num">{member.strikes > 0 ? <Chip tone="red">{member.strikes}</Chip> : <span className="muted">0</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

export default function Roster({ params }) {
  const [openId, setOpenId] = useState(params?.id ?? null);
  const [filters, setFilters] = useState({ text: '', grade: '', show: 'all' });
  const roster = useApi('roster:list', undefined, ['units']);
  return (
    <>
      <PageHead note={openId ? 'Staff record.' : 'Everyone in the department. Activity covers the last 30 days.'} />
      <div className="page">
        {openId
          ? <Member key={openId} id={openId} onBack={() => setOpenId(null)} onChanged={roster.reload} />
          : <Load from={roster}>{(list) => <StaffTable list={list} filters={filters} setFilters={setFilters} onOpen={setOpenId} />}</Load>}
      </div>
    </>
  );
}

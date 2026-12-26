import { useState } from 'react';
import { FilePenLine, Gavel, MapPin, Pencil, Scale } from 'lucide-react';
import { useAction, useApi, useApp } from '../lib/app.jsx';
import { call } from '../lib/nui.js';
import { Button, Chip, Empty, Load, MetaChip, Person } from '../lib/ui.jsx';
import PageHead from '../lib/PageHead.jsx';
import { dateTime, plural, time } from '../lib/format.js';
import './court.css';

const RESPONSE = {
  pending: { label: 'No answer yet', tone: 'amber' },
  confirmed: { label: 'Attending', tone: 'green' },
  excused: { label: 'Not attending', tone: 'grey' },
};

const dayNumber = new Intl.DateTimeFormat('en-GB', { day: 'numeric' });
const monthName = new Intl.DateTimeFormat('en-GB', { month: 'short' });

function DateBlock({ at }) {
  const when = new Date(at * 1000);
  return <span className="court-date"><b>{dayNumber.format(when)}</b><span>{monthName.format(when)}</span></span>;
}

function Attendance({ item, onChanged }) {
  const [run, busy] = useAction();
  const answer = (response, message) => run(() => call('court:respond', { id: item.id, response }), message, onChanged);
  const waiting = item.response === 'pending';
  return (
    <div className={`court-call t-${waiting ? 'amber' : RESPONSE[item.response].tone}`}>
      <div className="grow">
        <b>{waiting ? 'You are called to this hearing' : item.response === 'confirmed' ? 'You are attending this hearing' : 'You are not attending this hearing'}</b>
        <p>{waiting ? 'Tell the court whether you can attend.' : 'You can change your answer until the case is closed.'}</p>
      </div>
      {item.response !== 'excused' && <Button small disabled={busy} onClick={() => answer('excused', 'Marked as not attending')}>I cannot attend</Button>}
      {item.response !== 'confirmed' && <Button small kind="primary" disabled={busy} onClick={() => answer('confirmed', 'Attendance confirmed')}>I will attend</Button>}
    </div>
  );
}

function Case({ id, onChanged }) {
  const { me, meta, form, toast } = useApp();
  const detail = useApi('court:get', { id }, ['court']);
  const refresh = () => { detail.reload(); onChanged(); };

  const addStatement = () => form({
    title: 'Add a medical statement',
    action: 'Add statement',
    wide: true,
    intro: 'Write what you saw and did, with times. A statement cannot be changed after you add it.',
    fields: [{ name: 'body', label: 'Statement', type: 'textarea', required: true, maxLength: 4000 }],
    onSubmit: async (values) => {
      await call('court:statement', { id, ...values });
      toast('Statement added');
      refresh();
    },
  });

  const update = (item) => form({
    title: 'Update case',
    action: 'Save changes',
    fields: [
      { name: 'status', label: 'Status', type: 'select', required: true, value: item.status, half: true, options: meta.courtStatuses.map((status) => ({ value: status.code, label: status.label })) },
      { name: 'hearingAt', label: 'Hearing', type: 'datetime', required: true, value: item.hearingAt, half: true },
      { name: 'verdict', label: 'Verdict', type: 'textarea', maxLength: 500, value: item.verdict ?? undefined, hint: 'Leave empty until the court has decided.' },
    ],
    onSubmit: async (values) => {
      await call('court:update', { id, ...values });
      toast('Case updated');
      refresh();
    },
  });

  return (
    <Load from={detail}>
      {(item) => {
        const open = item.status !== 'closed';
        return (
          <article className="stack court-case">
            <header className="court-head">
              <div className="grow">
                <div className="row wrap"><h2>{item.title}</h2><MetaChip list={meta.courtStatuses} value={item.status} /></div>
                <p>{dateTime(item.hearingAt)}{item.judge && `, before ${item.judge}`}</p>
                {item.location && <p className="row muted"><MapPin aria-hidden="true" />{item.location}</p>}
              </div>
              {me.leader && <Button small icon={Pencil} onClick={() => update(item)}>Update case</Button>}
            </header>
            {item.mine && open && <Attendance item={item} onChanged={refresh} />}
            {item.verdict && <section className="court-verdict"><Gavel aria-hidden="true" /><div><h3>Verdict</h3><p className="prose">{item.verdict}</p></div></section>}
            <section><h3>What the court needs</h3><p className="prose">{item.summary}</p></section>
            <section>
              <h3>Called staff</h3>
              <ul className="court-staff">
                {item.staff.map((person) => <li key={person.id}><Person staff={person} /><Chip tone={RESPONSE[person.response].tone}>{RESPONSE[person.response].label}</Chip></li>)}
              </ul>
            </section>
            <section>
              <div className="row between court-statements-head">
                <h3>Medical statements</h3>
                {open && (item.mine || me.leader) && <Button small icon={FilePenLine} onClick={addStatement}>Add statement</Button>}
              </div>
              {item.statementList.length === 0
                ? <p className="muted">No statements yet. Called staff add theirs before the hearing.</p>
                : item.statementList.map((entry) => (
                  <blockquote key={entry.id} className="court-statement">
                    <p className="prose">{entry.body}</p>
                    <footer className="small muted">{entry.staff?.name || 'Former staff member'}, {dateTime(entry.createdAt)}</footer>
                  </blockquote>
                ))}
            </section>
          </article>
        );
      }}
    </Load>
  );
}

function CaseButton({ item, active, onOpen }) {
  const { meta } = useApp();
  return (
    <button type="button" className="pick court-item" aria-current={active ? 'true' : undefined} onClick={onOpen}>
      <DateBlock at={item.hearingAt} />
      <span className="grow">
        <b className="clip">{item.title}</b>
        <span className="small muted clip">{time(item.hearingAt)}, {plural(item.statements, 'statement')}</span>
        <span className="row wrap court-tags">
          <MetaChip list={meta.courtStatuses} value={item.status} />
          {item.mine && item.status !== 'closed' && <Chip tone={RESPONSE[item.response]?.tone}>{item.response === 'pending' ? 'Needs your answer' : RESPONSE[item.response]?.label}</Chip>}
        </span>
      </span>
    </button>
  );
}

export default function Court({ params }) {
  const { me, form, toast } = useApp();
  const [openId, setOpenId] = useState(params?.id ?? null);
  const cases = useApi('court:list', undefined, ['court']);

  const create = () => form({
    title: 'New court case',
    action: 'Create case',
    wide: true,
    fields: [
      { name: 'title', label: 'Case name', required: true, maxLength: 120, placeholder: 'State v. …', half: true },
      { name: 'hearingAt', label: 'Hearing', type: 'datetime', required: true, half: true },
      { name: 'judge', label: 'Judge', maxLength: 80, half: true },
      { name: 'location', label: 'Location', maxLength: 120, half: true },
      { name: 'summary', label: 'What the court needs', type: 'textarea', required: true, maxLength: 4000 },
      { name: 'staffIds', label: 'Staff to call', type: 'staffMany', required: true, hint: 'They are notified and asked to confirm.' },
    ],
    onSubmit: async (values) => {
      const { id } = await call('court:create', values);
      toast('Case created');
      setOpenId(id);
      cases.reload();
    },
  });

  return (
    <>
      <PageHead note="Hearings that need medical evidence.">
        {me.leader && <Button kind="primary" icon={Scale} onClick={create}>New case</Button>}
      </PageHead>
      <div className="page">
        <Load from={cases}>
          {(list) => {
            if (list.length === 0) return <Empty icon={Scale} title="No court cases">Leadership adds a case when the court asks for medical evidence.</Empty>;
            const groups = [
              { label: 'Open cases', items: list.filter((item) => item.status !== 'closed') },
              { label: 'Closed cases', items: list.filter((item) => item.status === 'closed') },
            ].filter((group) => group.items.length > 0);
            return (
              <div className="split">
                <div className="court-list">
                  {groups.map((group) => (
                    <section key={group.label}>
                      <h3>{group.label}</h3>
                      {group.items.map((item) => <CaseButton key={item.id} item={item} active={item.id === openId} onOpen={() => setOpenId(item.id)} />)}
                    </section>
                  ))}
                </div>
                <div className="panel">
                  {openId ? <Case key={openId} id={openId} onChanged={cases.reload} /> : <Empty icon={Scale} title="Choose a case to see the details" />}
                </div>
              </div>
            );
          }}
        </Load>
      </div>
    </>
  );
}

import { useState } from 'react';
import {
  Award, Bell, CalendarCheck, Check, CheckCheck, FileText, GraduationCap, Mail, Megaphone, Scale, ShieldAlert, Siren, Trash2, TrendingUp,
} from 'lucide-react';
import { useAction, useApi, useApp } from '../lib/app.jsx';
import { call } from '../lib/nui.js';
import { Button, Empty, Load, Segmented, cx } from '../lib/ui.jsx';
import PageHead from '../lib/PageHead.jsx';
import { ago, plural } from '../lib/format.js';
import './notifications.css';

const KINDS = {
  dispatch: [Siren, 'red'], mail: [Mail, 'blue'], leave: [CalendarCheck, 'blue'], award: [Award, 'amber'], court: [Scale, 'blue'], promotion: [TrendingUp, 'amber'],
  training: [GraduationCap, 'amber'], report: [FileText, 'green'], conduct: [ShieldAlert, 'plum'], notice: [Megaphone, 'plum'],
};

function groupByDay(notes) {
  const midnight = new Date().setHours(0, 0, 0, 0) / 1000;
  const groups = [['Today', []], ['Yesterday', []], ['Earlier', []]];
  for (const note of notes) groups[note.createdAt >= midnight ? 0 : note.createdAt >= midnight - 86400 ? 1 : 2][1].push(note);
  return groups.filter(([, list]) => list.length);
}

function Note({ note, onOpen, onRead, onDelete, busy }) {
  const [Icon, tone] = KINDS[note.kind] || [Bell, 'grey'];
  return (
    <li className={cx('notifications-item', `t-${tone}`, !note.read && 'unread')}>
      <span className="notifications-icon"><Icon aria-hidden="true" /></span>
      <div className="grow">
        <b>{note.title}{!note.read && <span className="notifications-new">New</span>}</b>
        {note.body && <p className="muted">{note.body}</p>}
      </div>
      <time className="small muted num">{ago(note.createdAt)}</time>
      <div className="row notifications-actions">
        {note.page && <Button small onClick={onOpen}>Open</Button>}
        {!note.read && <Button small kind="quiet" icon={Check} label="Mark as read" disabled={busy} onClick={onRead} />}
        <Button small kind="quiet" icon={Trash2} label="Delete" disabled={busy} onClick={onDelete} />
      </div>
    </li>
  );
}

const FILTERS = [{ value: 'all', label: 'All' }, { value: 'unread', label: 'Unread' }];

export default function Notifications() {
  const { me, meta, unread, go, form, toast, refreshMe } = useApp();
  const [filter, setFilter] = useState('all');
  const notes = useApi('notifications:list', undefined, ['notifications']);
  const [run, busy] = useAction();
  const refresh = () => Promise.all([notes.reload(), refreshMe()]);

  const open = async (note) => {
    if (!note.read) await run(() => call('notifications:read', { id: note.id }), null, refreshMe);
    go(note.page, note.child);
  };
  const broadcast = () => form({
    title: 'Send a notice',
    intro: `Everyone in ${meta.department.name} gets it, also medics who are off duty.`,
    action: 'Send notice',
    fields: [
      { name: 'title', label: 'Title', required: true, maxLength: 120 },
      { name: 'body', label: 'Message', type: 'textarea', required: true, maxLength: 500 },
    ],
    onSubmit: async (values) => {
      await call('notifications:broadcast', values);
      toast('Notice sent');
      await refresh();
    },
  });

  return (
    <>
      <PageHead note={unread.notifications ? `${plural(unread.notifications, 'unread notification')}.` : 'You are up to date.'}>
        <Segmented label="Show" options={FILTERS} value={filter} onChange={setFilter} />
        <Button icon={CheckCheck} disabled={busy || !unread.notifications} onClick={() => run(() => call('notifications:read'), 'All marked as read', refresh)}>Mark all as read</Button>
        {me.leader && <Button kind="primary" icon={Megaphone} onClick={broadcast}>Send a notice</Button>}
      </PageHead>
      <div className="page">
        <Load from={notes}>
          {(list) => {
            const shown = filter === 'unread' ? list.filter((note) => !note.read) : list;
            if (!shown.length) return <Empty icon={Bell} title={filter === 'unread' ? 'Nothing unread' : 'No notifications'}>Calls, mail, leave decisions and notices from leadership show up here.</Empty>;
            return groupByDay(shown).map(([label, group]) => (
              <section key={label} className="notifications-group">
                <h2>{label}</h2>
                <ul>
                  {group.map((note) => (
                    <Note key={note.id} note={note} busy={busy} onOpen={() => open(note)}
                      onRead={() => run(() => call('notifications:read', { id: note.id }), null, refresh)}
                      onDelete={() => run(() => call('notifications:delete', { id: note.id }), 'Notification deleted', refresh)} />
                  ))}
                </ul>
              </section>
            ));
          }}
        </Load>
      </div>
    </>
  );
}

import { useEffect, useState } from 'react';
import { MailOpen, PenLine, Reply, Send, Trash2 } from 'lucide-react';
import { useAction, useApi, useApp } from '../lib/app.jsx';
import { call } from '../lib/nui.js';
import { Button, Empty, Load, Person, Segmented } from '../lib/ui.jsx';
import PageHead from '../lib/PageHead.jsx';
import { ago, dateTime } from '../lib/format.js';
import './mail.css';

const BOXES = [{ value: 'inbox', label: 'Inbox' }, { value: 'sent', label: 'Sent' }];
const nameOf = (staff) => staff?.name || 'Former staff member';

function Message({ id, box, onRead, onReply, onDeleted }) {
  const { me, confirm } = useApp();
  const [run, busy] = useAction();
  const message = useApi('mail:get', { id });
  const loaded = message.data?.id;
  // Opening a message marks it as read on the server, so refresh the list and the counter.
  useEffect(() => { if (loaded && box === 'inbox') onRead(); }, [loaded]); // eslint-disable-line react-hooks/exhaustive-deps

  const remove = async () => {
    const sure = await confirm({ title: 'Delete this message?', body: `It is removed from your ${box === 'sent' ? 'sent mail' : 'inbox'} only. The other person keeps their copy.`, action: 'Delete message', danger: true });
    if (sure) run(() => call('mail:delete', { id }), 'Message deleted', onDeleted);
  };

  return (
    <Load from={message}>
      {(mail) => (
        <article className="mail-letter">
          <header>
            <h2>{mail.subject}</h2>
            <div className="row">
              {box === 'inbox' && mail.from && mail.from.id !== me.id && <Button small kind="primary" icon={Reply} onClick={() => onReply(mail)}>Reply</Button>}
              <Button small kind="danger" icon={Trash2} disabled={busy} onClick={remove}>Delete</Button>
            </div>
          </header>
          <div className="row between mail-parties">
            <Person staff={mail.from} detail={`To ${nameOf(mail.to)}`} />
            <time className="muted small">{dateTime(mail.createdAt)}</time>
          </div>
          <p className="prose">{mail.body}</p>
        </article>
      )}
    </Load>
  );
}

export default function Mail({ params }) {
  const { me, form, toast, refreshMe } = useApp();
  const [box, setBox] = useState('inbox');
  const [openId, setOpenId] = useState(params?.id ?? null);
  const list = useApi('mail:list', { box }, ['mail']);

  const refresh = () => { list.reload(); refreshMe(); };
  const show = (next) => { setBox(next); setOpenId(null); };

  const write = (reply) => form({
    title: reply ? `Reply to ${nameOf(reply.from)}` : 'New message',
    action: 'Send message',
    wide: true,
    fields: [
      ...(reply ? [] : [{ name: 'to', label: 'To', type: 'staffMany', required: true, exclude: [me.id], hint: 'Up to 25 people. Each person gets their own copy.' }]),
      { name: 'subject', label: 'Subject', required: true, maxLength: 120, value: reply ? `Re: ${reply.subject.replace(/^Re: /, '')}`.slice(0, 120) : undefined },
      { name: 'body', label: 'Message', type: 'textarea', required: true, maxLength: 4000 },
    ],
    onSubmit: async (values) => {
      await call('mail:send', { ...values, to: reply ? [reply.from.id] : values.to });
      toast('Message sent');
      list.reload();
    },
  });

  return (
    <>
      <PageHead note="Messages between department staff.">
        <Segmented label="Mailbox" options={BOXES} value={box} onChange={show} />
        <Button kind="primary" icon={PenLine} onClick={() => write()}>New message</Button>
      </PageHead>
      <div className="page">
        <div className="split">
          <div className="mail-list">
            <Load from={list}>
              {(items) => items.length === 0
                ? <Empty icon={box === 'sent' ? Send : undefined} title={box === 'sent' ? 'You have not sent any mail' : 'Your inbox is empty'}>{box === 'sent' ? 'Messages you send appear here.' : 'New messages from staff appear here.'}</Empty>
                : items.map((item) => {
                  const isNew = box === 'inbox' && !item.read;
                  return (
                    <button key={item.id} type="button" className={isNew ? 'pick mail-new' : 'pick'} aria-current={item.id === openId ? 'true' : undefined} onClick={() => setOpenId(item.id)}>
                      <span className="row between"><span className="clip mail-name">{box === 'sent' ? `To ${nameOf(item.to)}` : nameOf(item.from)}</span><small className="muted">{ago(item.createdAt)}</small></span>
                      <span className="row">{isNew && <span className="dot t-red" role="img" aria-label="Unread" />}<span className="clip grow mail-subject">{item.subject}</span></span>
                      <span className="clip muted small mail-preview">{item.preview}</span>
                    </button>
                  );
                })}
            </Load>
          </div>
          <div className="panel">
            {openId
              ? <Message key={openId} id={openId} box={box} onRead={refresh} onReply={write} onDeleted={() => { setOpenId(null); refresh(); }} />
              : <Empty icon={MailOpen} title="Choose a message to read" />}
          </div>
        </div>
      </div>
    </>
  );
}

import { call } from '../../lib/nui.js';
import { useAction, useApi, useApp } from '../../lib/app.jsx';
import { Button, Load, Person } from '../../lib/ui.jsx';
import PageHead from '../../lib/PageHead.jsx';
import { ago, date, dateTime, now } from '../../lib/format.js';
import { ExamChip } from '../promotion/shared.jsx';

function tomorrowEvening() {
  const day = new Date();
  day.setDate(day.getDate() + 1);
  day.setHours(20, 0, 0, 0);
  return Math.floor(day.getTime() / 1000);
}

function Column({ title, exams, empty, detail, actions }) {
  const { me } = useApp();
  return (
    <section className="pipe">
      <h2>{title}<span>{exams.length}</span></h2>
      {exams.length === 0 && <p className="muted">{empty}</p>}
      {exams.map((exam) => (
        <article key={exam.id}>
          <Person staff={exam.staff} detail={exam.staff.rank} />
          <p>For <b>{exam.targetLabel}</b><span className="muted small pipe-detail">{detail(exam)}</span></p>
          {exam.staff.id === me.id ? <p className="muted small">Another leader has to handle your own exam.</p> : <div className="row">{actions(exam)}</div>}
        </article>
      ))}
    </section>
  );
}

export default function Promotions() {
  const { me, form, confirm, toast } = useApp();
  const board = useApi('promotion:manage', undefined, ['promotion']);
  const [run, busy] = useAction();

  const schedule = (exam) => form({
    title: `Schedule an exam for ${exam.staff.name}`,
    action: 'Set the date',
    fields: [{ name: 'at', label: 'Date and time', type: 'datetime', required: true, value: tomorrowEvening(), hint: 'The medic can start the exam from this time on.' }],
    onSubmit: async ({ at }) => {
      if (at < now() - 60) throw new Error('Choose a time that has not passed yet.');
      await call('promotion:schedule', { id: exam.id, at });
      toast('Exam scheduled');
      board.reload();
    },
  });
  const reject = (exam) => {
    const booked = exam.status === 'scheduled';
    form({
      title: booked ? `Call off the exam for ${exam.staff.name}` : `Turn down the request from ${exam.staff.name}`,
      action: booked ? 'Call off' : 'Turn down',
      fields: [{ name: 'note', label: 'Reason', type: 'textarea', required: true, maxLength: 255, hint: 'The medic sees this message.' }],
      onSubmit: async ({ note }) => { await call('promotion:reject', { id: exam.id, note }); toast(booked ? 'Exam called off' : 'Request turned down'); board.reload(); },
    });
  };
  const promote = async (exam) => {
    const sure = await confirm({ title: `Promote ${exam.staff.name}?`, body: `Their rank changes from ${exam.staff.rank} to ${exam.targetLabel} right away.`, action: 'Promote' });
    if (sure) run(() => call('promotion:promote', { id: exam.id }), `${exam.staff.name} is now ${exam.targetLabel}`, board.reload);
  };

  return (
    <>
      <PageHead note="Move exam requests along until the promotion is confirmed." />
      <div className="page">
        <Load from={board}>
          {({ requested, scheduled, passed, recent }) => (
            <div className="stack">
              <div className="pipes">
                <Column title="Needs a date" exams={requested} empty="No open requests." detail={(exam) => `Requested ${ago(exam.createdAt).toLowerCase()}`}
                  actions={(exam) => <><Button small kind="primary" onClick={() => schedule(exam)}>Set a date</Button><Button small kind="danger" onClick={() => reject(exam)}>Turn down</Button></>} />
                <Column title="Scheduled" exams={scheduled} empty="No exams coming up." detail={(exam) => dateTime(exam.scheduledAt)}
                  actions={(exam) => (exam.status === 'in_progress' ? <ExamChip status={exam.status} /> : <Button small kind="danger" onClick={() => reject(exam)}>Call off</Button>)} />
                <Column title="Ready to promote" exams={passed} empty="Nobody has passed recently." detail={(exam) => `Passed with ${exam.score}%`}
                  actions={(exam) => (exam.targetGrade < me.grade
                    ? <Button small kind="primary" disabled={busy} onClick={() => promote(exam)}>Promote</Button>
                    : <span className="muted small">Needs a leader above {exam.targetLabel}.</span>)} />
              </div>
              <section>
                <h2 className="pipe-recent">Closed exams</h2>
                {recent.length === 0 ? <p className="muted">No finished exams yet.</p> : (
                  <table className="table">
                    <thead><tr><th>Staff member</th><th>Exam for</th><th>Result</th><th className="num">Score</th><th>Handled by</th><th>Date</th></tr></thead>
                    <tbody>
                      {recent.map((exam) => (
                        <tr key={exam.id}><td><Person staff={exam.staff} /></td><td>{exam.targetLabel}</td><td><ExamChip status={exam.status} /></td><td className="num">{exam.score == null ? '–' : `${exam.score}%`}</td><td>{exam.examiner?.name || '–'}</td><td>{date(exam.scheduledAt || exam.createdAt)}</td></tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>
            </div>
          )}
        </Load>
      </div>
    </>
  );
}

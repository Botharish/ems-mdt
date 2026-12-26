import { CalendarClock } from 'lucide-react';
import { useApi } from '../../lib/app.jsx';
import { Empty, Load, Panel, Person } from '../../lib/ui.jsx';
import PageHead from '../../lib/PageHead.jsx';
import { ago, date, time } from '../../lib/format.js';
import { ExamChip } from './shared.jsx';

function Agenda({ exams }) {
  if (!exams.length) return <Empty icon={CalendarClock} title="No exams on the calendar">New dates show up here once leadership sets them.</Empty>;
  return (
    <ol className="list board">
      {exams.map((exam) => (
        <li key={exam.id} className="board-slot">
          <div className="board-when"><b className="num">{time(exam.scheduledAt)}</b><span className="muted small">{date(exam.scheduledAt)}</span></div>
          <Person staff={exam.staff} detail={`Exam for ${exam.targetLabel}`} />
          <ExamChip status={exam.status} />
        </li>
      ))}
    </ol>
  );
}

function Queue({ title, exams, empty, detail }) {
  return (
    <Panel title={title} side={<span className="muted num">{exams.length}</span>}>
      {exams.length ? <div className="list">{exams.map((exam) => <Person key={exam.id} staff={exam.staff} detail={detail(exam)} />)}</div> : <p className="muted">{empty}</p>}
    </Panel>
  );
}

export default function Board() {
  const board = useApi('promotion:board', undefined, ['promotion']);
  return (
    <>
      <PageHead note="Everyone in the department who is up for promotion." />
      <div className="page">
        <Load from={board}>
          {(exams) => {
            const having = (...statuses) => exams.filter((exam) => statuses.includes(exam.status));
            return (
              <div className="cols-wide">
                <Panel title="Exam calendar"><Agenda exams={having('scheduled', 'in_progress').sort((a, b) => a.scheduledAt - b.scheduledAt)} /></Panel>
                <div className="stack">
                  <Queue title="Passed, promotion pending" exams={having('passed')} empty="Nobody is waiting for a promotion." detail={(exam) => `${exam.score}% in the exam for ${exam.targetLabel}`} />
                  <Queue title="Waiting for a date" exams={having('requested')} empty="No open exam requests." detail={(exam) => `${exam.targetLabel}, requested ${ago(exam.createdAt).toLowerCase()}`} />
                </div>
              </div>
            );
          }}
        </Load>
      </div>
    </>
  );
}

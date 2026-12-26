import { Check, CircleDashed } from 'lucide-react';
import { call } from '../../lib/nui.js';
import { useAction, useApi, useApp } from '../../lib/app.jsx';
import { Bar, Button, Load, Panel } from '../../lib/ui.jsx';
import PageHead from '../../lib/PageHead.jsx';
import { date, dateTime } from '../../lib/format.js';
import { ExamChip, useNow } from './shared.jsx';

function progressText({ key, current, target }) {
  if (key === 'missions') return `${current}% of ${target}%`;
  return current > 0 ? `${current} active` : 'None';
}

function Requirement({ item }) {
  const Icon = item.done ? Check : CircleDashed;
  return (
    <li className={item.done ? 'promo-req t-green' : 'promo-req t-grey'}>
      <span className="promo-mark"><Icon aria-label={item.done ? 'Done' : 'Not done yet'} /></span>
      <div className="grow">
        <div className="row between"><b>{item.label}</b><span className="num">{progressText(item)}</span></div>
        {item.target > 0 && <Bar value={item.current} max={item.target} tone={item.done ? 'green' : 'amber'} label={item.label} />}
      </div>
    </li>
  );
}

const STAGE = { requested: 2, scheduled: 3, in_progress: 3, passed: 4 };

function Stages({ data, children }) {
  const { exam } = data;
  const stage = exam ? STAGE[exam.status] : data.eligible ? 2 : 1;
  const steps = [
    ['Meet every requirement', 'Missions count from the day you reached your rank.'],
    ['Request an exam', exam?.status === 'requested' ? 'Requested. Leadership will set a date.' : 'Leadership sets the date and time.'],
    ['Sit the exam', exam?.status === 'scheduled' ? `Set for ${dateTime(exam.scheduledAt)}.` : 'You take it on this tablet.'],
    ['Get promoted', exam?.status === 'passed' ? `You passed with ${exam.score}%. Waiting for leadership.` : 'Leadership confirms your new rank.'],
  ];
  return (
    <Panel title="How it works" tint>
      <ol className="promo-stages">
        {steps.map(([title, text], index) => (
          <li key={title} className={index + 1 < stage ? 'done' : ''} aria-current={index + 1 === stage ? 'step' : undefined}>
            <span className="promo-number">{index + 1 < stage ? <Check aria-label="Done" /> : index + 1}</span>
            <div><b>{title}</b><p className="muted small">{text}</p></div>
          </li>
        ))}
      </ol>
      {children}
    </Panel>
  );
}

function NextMove({ data, reload }) {
  const { go } = useApp();
  const [run, busy] = useAction();
  const clock = useNow();
  if (data.exam) return data.exam.status === 'requested' ? null : <Button kind="primary" onClick={() => go('promotion', 'exam')}>Go to my exam</Button>;
  if (data.retryAt > clock) return <p className="promo-note">You can request another exam from {dateTime(data.retryAt)}.</p>;
  return (
    <div className="stack sm">
      <div><Button kind="primary" disabled={!data.eligible || busy} onClick={() => run(() => call('promotion:request'), 'Exam requested', reload)}>Request exam</Button></div>
      {!data.eligible && <p className="muted small">Finish the open requirements to request an exam.</p>}
    </div>
  );
}

function History({ exams }) {
  if (!exams.length) return <p className="muted">No exams yet. Your results will be kept here.</p>;
  return (
    <table className="table">
      <thead><tr><th>Exam for</th><th>Result</th><th className="num">Score</th><th>Examiner</th><th>Date</th></tr></thead>
      <tbody>
        {exams.map((exam) => (
          <tr key={exam.id}>
            <td><b>{exam.targetLabel}</b>{exam.note && <div className="muted small">{exam.note}</div>}</td>
            <td><ExamChip status={exam.status} /></td>
            <td className="num">{exam.score == null ? '–' : `${exam.score}%`}</td>
            <td>{exam.examiner?.name || '–'}</td>
            <td>{date(exam.scheduledAt || exam.createdAt)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function Overview() {
  const overview = useApi('promotion:overview', undefined, ['promotion', 'me']);
  return (
    <>
      <PageHead note="What you need for your next rank." />
      <div className="page">
        <Load from={overview}>
          {(data) => (
            <div className="stack">
              <div className={data.next ? 'promo-top' : ''}>
                <div className="stack">
                  <div className={data.next ? 'promo-climb' : 'promo-climb top'}>
                    <div><span className="muted">Your rank</span><h2>{data.current.label}</h2></div>
                    {data.next && <div className="promo-next"><span>Next rank</span><h2>{data.next.label}</h2></div>}
                  </div>
                  {data.next
                    ? <ul className="promo-reqs">{data.requirements.map((item) => <Requirement key={item.key} item={item} />)}</ul>
                    : <p>You hold the highest rank in the department, so there is no exam left to take.</p>}
                </div>
                {data.next && <Stages data={data}><NextMove data={data} reload={overview.reload} /></Stages>}
              </div>
              <Panel title="Exam history"><History exams={data.history} /></Panel>
            </div>
          )}
        </Load>
      </div>
    </>
  );
}

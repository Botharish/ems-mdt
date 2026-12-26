import { useEffect } from 'react';
import { CalendarClock, ChevronLeft, ChevronRight, CircleCheck, FileQuestion, Timer, TriangleAlert } from 'lucide-react';
import { useAction, useApi, useApp } from '../../lib/app.jsx';
import { Button, cx, Empty, Load } from '../../lib/ui.jsx';
import PageHead from '../../lib/PageHead.jsx';
import { dateTime, plural } from '../../lib/format.js';
import { answer, clearAttempt, showQuestion, startAttempt, submitAttempt, useAttempt } from './attempt.js';
import { useNow } from './shared.jsx';

function Countdown({ deadline }) {
  useNow();
  const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
  return (
    <span className={cx('exam-clock num', left <= 60 && 'low')} role="timer" aria-label="Time left">
      <Timer aria-hidden="true" />{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
    </span>
  );
}

function Paper({ attempt, sending, error }) {
  const { confirm } = useApp();
  const { questions, answers, current } = attempt;
  const open = answers.filter((option) => option == null).length;
  const submit = async () => {
    const sure = await confirm({
      title: open ? `${plural(open, 'question')} not answered` : 'Submit your exam?',
      body: open ? 'Unanswered questions count as wrong. You cannot come back to them after you submit.' : 'You cannot change your answers after you submit.',
      action: open ? 'Submit anyway' : 'Submit exam',
    });
    if (sure) submitAttempt();
  };
  return (
    <div className="exam">
      <aside className="exam-side">
        <Countdown deadline={attempt.deadline} />
        <p className="muted">{questions.length - open} of {questions.length} answered</p>
        <nav className="exam-map" aria-label="Questions">
          {questions.map((question, index) => (
            <button key={index} type="button" className={answers[index] == null ? '' : 'answered'} aria-current={index === current ? 'true' : undefined}
              aria-label={`Question ${index + 1}, ${answers[index] == null ? 'not answered' : 'answered'}`} onClick={() => showQuestion(index)}>{index + 1}</button>
          ))}
        </nav>
        <Button kind={open ? '' : 'primary'} disabled={sending} onClick={submit}>{sending ? 'Submitting…' : 'Submit exam'}</Button>
        {error && (
          <div className="form-error" role="alert">
            <p>{error}</p>
            <Button small kind="quiet" onClick={clearAttempt}>Leave this exam</Button>
          </div>
        )}
      </aside>
      <fieldset className="exam-question" disabled={sending}>
        <legend><span className="muted">Question {current + 1} of {questions.length}</span><h2>{questions[current].text}</h2></legend>
        {questions[current].options.map((option, index) => (
          <label key={`${current}-${index}`} className={answers[current] === index ? 'exam-option on' : 'exam-option'}>
            <input type="radio" name={`question-${current}`} checked={answers[current] === index} onChange={() => answer(current, index)} />
            {option}
          </label>
        ))}
        <div className="row between exam-steps">
          <Button icon={ChevronLeft} disabled={current === 0} onClick={() => showQuestion(current - 1)}>Previous</Button>
          <Button disabled={current === questions.length - 1} onClick={() => showQuestion(current + 1)}>Next<ChevronRight aria-hidden="true" /></Button>
        </div>
      </fieldset>
    </div>
  );
}

function Result({ result }) {
  const { go } = useApp();
  const leave = () => { clearAttempt(); go('promotion', 'overview'); };
  return (
    <div className={`exam-result ${result.passed ? 't-green' : 't-red'}`}>
      <b className="num">{result.score}%</b>
      <h2>{result.passed ? 'You passed the exam' : 'You did not pass this time'}</h2>
      <div className="exam-scale" role="img" aria-label={`Score ${result.score}%, pass mark ${result.passMark}%`}>
        <i style={{ width: `${result.score}%` }} />
        <span style={{ left: `${result.passMark}%` }}>Pass mark {result.passMark}%</span>
      </div>
      <p className="muted">{result.passed
        ? 'Leadership has your result. You move up as soon as they confirm the promotion.'
        : 'Read the job guide and your training modules, then request a new exam from the Requirements page.'}</p>
      <Button kind="primary" onClick={leave}>Back to requirements</Button>
    </div>
  );
}

function Ready({ exam, reload }) {
  const { meta, confirm } = useApp();
  const [run, busy] = useAction();
  const clock = useNow();
  const { QuestionsPerExam, MinutesPerExam, PassMark, RetryHours } = meta.promotion;
  const early = exam.scheduledAt > clock;
  const begin = async () => {
    const sure = await confirm({ title: 'Start the exam now?', body: `You get ${MinutesPerExam} minutes and one try. The clock keeps running if you close the tablet.`, action: 'Start exam' });
    if (sure) await run(() => startAttempt(exam.id, MinutesPerExam), null, reload);
  };
  return (
    <div className="exam-ready">
      <div>
        <span className="muted">Exam for</span>
        <h2>{exam.targetLabel}</h2>
        <p className="row"><CalendarClock aria-hidden="true" />{dateTime(exam.scheduledAt)}{exam.examiner && `, set by ${exam.examiner.name}`}</p>
      </div>
      <dl className="exam-facts">
        <div><dd>{QuestionsPerExam}</dd><dt>questions</dt></div>
        <div><dd>{MinutesPerExam}</dd><dt>minutes</dt></div>
        <div><dd>{PassMark}%</dd><dt>to pass</dt></div>
      </dl>
      <ul>
        <li>Pick one answer for each question. You can go back and change it until you submit.</li>
        <li>Your answers are sent automatically when the time runs out.</li>
        <li>If you do not pass, you can request another exam after {RetryHours} hours.</li>
      </ul>
      <div className="row">
        <Button kind="primary" disabled={early || busy} onClick={begin}>Start exam</Button>
        {early && <span className="muted">Opens on {dateTime(exam.scheduledAt)}.</span>}
      </div>
    </div>
  );
}

function Waiting({ exam, reload }) {
  const { go } = useApp();
  const toRequirements = <Button onClick={() => go('promotion', 'overview')}>See requirements</Button>;
  if (!exam) return <Empty icon={FileQuestion} title="No exam booked" action={toRequirements}>Request an exam once you meet every requirement for your next rank.</Empty>;
  if (exam.status === 'scheduled') return <Ready exam={exam} reload={reload} />;
  if (exam.status === 'requested') return <Empty icon={CalendarClock} title="Your request is with leadership" action={toRequirements}>You get a notification as soon as the exam for {exam.targetLabel} has a date.</Empty>;
  if (exam.status === 'passed') return <Empty icon={CircleCheck} title={`You passed with ${exam.score}%`} action={toRequirements}>Leadership still has to confirm your promotion to {exam.targetLabel}.</Empty>;
  return <Empty icon={TriangleAlert} title="This exam was interrupted" action={toRequirements}>The game or the tablet restarted while it was running, so it cannot be continued. It counts as failed when its time runs out.</Empty>;
}

export default function ExamRoom() {
  const overview = useApi('promotion:overview', undefined, ['promotion']);
  const { attempt, result, sending, error } = useAttempt();
  const { reload } = overview;
  useEffect(() => { if (result) reload(); }, [result, reload]);
  return (
    <>
      <PageHead note={attempt ? 'Read every question twice before you answer.' : 'Take your promotion exam here.'} />
      <div className="page">
        {attempt ? <Paper attempt={attempt} sending={sending} error={error} />
          : result ? <Result result={result} />
            : <Load from={overview}>{(data) => <Waiting exam={data.exam} reload={reload} />}</Load>}
      </div>
    </>
  );
}

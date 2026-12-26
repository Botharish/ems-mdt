import { BookOpen, Circle, CircleCheck, Dumbbell, FilePenLine, Flag, ListChecks, Star } from 'lucide-react';
import { useApi, useApp, usePush } from '../lib/app.jsx';
import { Avatar, Bar, Button, Empty, Load, Panel, Stat, Stars } from '../lib/ui.jsx';
import PageHead from '../lib/PageHead.jsx';
import { num, plural, time } from '../lib/format.js';
import './dashboard.css';

const EXAM_LABEL = { requested: 'Requested', scheduled: 'Scheduled', in_progress: 'In progress', passed: 'Passed' };

function MissionRing({ percent }) {
  const length = 2 * Math.PI * 52;
  return (
    <svg className="ring" viewBox="0 0 120 120" role="img" aria-label={`Mission completion ${percent}%`}>
      <circle cx="60" cy="60" r="52" />
      {percent > 0 && <circle cx="60" cy="60" r="52" className="ring-value" strokeDasharray={length} strokeDashoffset={length * (1 - percent / 100)} />}
      <text x="60" y="71">{percent}%</text>
    </svg>
  );
}

function Standing({ data }) {
  const { me } = useApp();
  const exam = data.exam && EXAM_LABEL[data.exam.status];
  return (
    <Panel className="standing">
      <MissionRing percent={data.missionCompletion} />
      <div className="standing-main">
        <div className="row">
          <Avatar staff={me} />
          <div><h2>{me.name}</h2><span className="muted">{me.rank}, grade {me.grade}</span></div>
        </div>
        <Stat value={data.missionsDone} unit={`/ ${data.missionsTotal}`} label="Missions completed at this rank" />
      </div>
      <dl className="standing-facts">
        <div><dt>Calls this week</dt><dd>{num(data.week.calls)}</dd></div>
        <div><dt>Reports this week</dt><dd>{num(data.week.reports)}</dd></div>
        <div><dt>Promotion exam</dt><dd>{exam || 'None'}</dd></div>
      </dl>
    </Panel>
  );
}

function LiveService({ live }) {
  const shown = live.statuses.filter((status) => status.count > 0);
  return (
    <Panel title="Live service" side={<span className="small muted num">Updated {time(live.updatedAt)}</span>}>
      <div className="live-stats">
        <Stat value={live.onDuty} label="EMS on duty" />
        <Stat value={live.openCalls} label="Open calls" />
        <div className={live.uncovered ? 'stat t-red live-cover' : 'stat t-green live-cover'}>
          <b>{live.uncovered}</b><span>{live.uncovered ? 'Calls not covered' : 'All calls covered'}</span>
        </div>
      </div>
      <div className="segments" aria-hidden="true">
        {shown.map((status) => <i key={status.code} className={`t-${status.tone}`} style={{ flexGrow: status.count }} title={`${status.label}: ${status.count}`} />)}
      </div>
      <ul className="legend">
        {shown.map((status) => (
          <li key={status.code} className={`t-${status.tone}`}><span className="dot" />{status.label}<span className="muted small">{status.tag}</span><b className="num">{status.count}</b></li>
        ))}
      </ul>
    </Panel>
  );
}

function Tasks({ tasks }) {
  const { go } = useApp();
  const done = tasks.filter((task) => task.done).length;
  return (
    <Panel title="Today's tasks" side={<Button small onClick={() => go('missions')}>View all</Button>}>
      {tasks.length === 0 ? <Empty icon={ListChecks} title="No tasks today">Leadership can add daily tasks in Manage Progression.</Empty> : (
        <>
          <p className="muted">{done} of {tasks.length} done. Tasks reset at midnight.</p>
          <ul className="tasks">
            {tasks.map((task) => (
              <li key={task.key}>
                {task.done ? <CircleCheck className="task-done" aria-label="Done" /> : <Circle className="task-open" aria-label="Not done" />}
                <div className="grow">
                  <div className="row between"><b className="clip">{task.label}</b><span className="small muted num">{num(task.progress)} of {num(task.target)}</span></div>
                  <Bar value={task.progress} max={task.target} label={task.label} />
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}

function Ratings({ ratings }) {
  return (
    <Panel title="Patient ratings" side={<span className="small muted">{ratings.days} days</span>}>
      {ratings.total === 0 ? <p className="muted">No ratings yet. Patients can rate you after you revive them.</p> : (
        <>
          <div className="row rating-head"><b>{ratings.average.toFixed(1)}</b><div><Stars value={ratings.average} /><div className="muted small">{plural(ratings.total, 'rating')}</div></div></div>
          <ul className="rating-rows">
            {ratings.counts.map((count, index) => (
              <li key={index}><span className="num">{5 - index}</span><Star aria-label="stars" /><div className="bar t-amber"><i style={{ width: `${(count / ratings.total) * 100}%` }} /></div><span className="num">{count}</span></li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}

const Soon = ({ title, icon, children }) => <Panel title={title}><Empty icon={icon} title="Coming soon">{children}</Empty></Panel>;

export default function Dashboard() {
  const { go, meta } = useApp();
  const board = useApi('dashboard:get', undefined, ['me', 'promotion']);
  const live = useApi('dashboard:live', undefined, ['dispatch']);
  usePush(['units'], live.reload);
  return (
    <>
      <PageHead note="Your current standing and quick actions.">
        <Button icon={Flag} onClick={() => go('missions')}>View missions</Button>
        <Button icon={FilePenLine} onClick={() => go('reports', null, { create: true })}>File report</Button>
        <Button icon={Dumbbell} onClick={() => go('training')}>Training</Button>
        <Button icon={BookOpen} onClick={() => go('guide')}>Job guide</Button>
      </PageHead>
      <div className="page">
        <Load from={board}>
          {(data) => (
            <div className="dash">
              <Standing data={data} />
              <LiveService live={live.data || data.live} />
              {meta.tasks
                ? <Tasks tasks={data.tasks} />
                : <Soon title="Today's tasks" icon={ListChecks}>Daily goals for your shift will show here.</Soon>}
              {meta.ratings
                ? <Ratings ratings={data.ratings} />
                : <Soon title="Patient ratings" icon={Star}>Patients will be able to rate the care they get.</Soon>}
            </div>
          )}
        </Load>
      </div>
    </>
  );
}

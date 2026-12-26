import { CircleCheck, Flag } from 'lucide-react';
import { useApi, useApp } from '../lib/app.jsx';
import { Bar, Button, Empty, Load, cx } from '../lib/ui.jsx';
import PageHead from '../lib/PageHead.jsx';
import { duration, num } from '../lib/format.js';
import './missions.css';

const amount = (mission, value) => (mission.metric === 'duty_minutes' ? duration(value) : num(value));

function Mission({ mission, tone }) {
  return (
    <li className={cx('missions-item', mission.done && 'done')}>
      <h3>{mission.label}{mission.done && <span className="missions-done"><CircleCheck aria-hidden="true" />Done</span>}</h3>
      <p className="muted">{mission.description}</p>
      <div className="missions-progress">
        <Bar value={mission.progress} max={mission.target} tone={mission.done ? 'green' : tone} label={mission.label} />
        <span className="small num">{amount(mission, mission.progress)} of {amount(mission, mission.target)}</span>
      </div>
    </li>
  );
}

function DailyTasks({ tasks }) {
  return (
    <section>
      <header><h2>Today</h2><p className="muted">{tasks.filter((task) => task.done).length} of {tasks.length} tasks done. New tasks start at midnight.</p></header>
      {tasks.length ? <ul>{tasks.map((task) => <Mission key={task.key} mission={task} tone="blue" />)}</ul> : <Empty icon={Flag} title="No daily tasks">Leadership has turned off all daily tasks.</Empty>}
    </section>
  );
}

export default function Missions() {
  const { me, meta, go } = useApp();
  const state = useApi('missions:list', undefined, ['me', 'notifications', 'dispatch', 'reports']);
  const needed = meta.promotion.MissionCompletion;
  return (
    <>
      <PageHead note="Progress counts by itself while you work." />
      <div className="page">
        <Load from={state}>
          {({ tasks, missions, done, total, completion }) => (
            <div className={cx('missions', !meta.tasks && 'solo')}>
              {meta.tasks && <DailyTasks tasks={tasks} />}
              <section>
                <header><h2>As {me.rank}</h2><p className="muted">These count from the day you got this rank.</p></header>
                <div className="missions-rank">
                  <div className="row between"><span><b>{completion}%</b> complete, {done} of {total} missions</span><Button small onClick={() => go('promotion')}>Promotion requirements</Button></div>
                  <div className="missions-goal"><Bar value={completion} tone="amber" label="Mission completion" /><i style={{ left: `${needed}%` }} /></div>
                  <p className="small">You need {needed}% for a promotion exam.</p>
                </div>
                {missions.length ? <ul>{missions.map((mission) => <Mission key={mission.key} mission={mission} tone="amber" />)}</ul> : <Empty icon={Flag} title="No missions for your rank">Leadership has not set any missions yet.</Empty>}
              </section>
              {!meta.tasks && <p className="missions-soon">Daily tasks are coming soon.</p>}
            </div>
          )}
        </Load>
      </div>
    </>
  );
}

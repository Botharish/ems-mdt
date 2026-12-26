import { Award as AwardIcon, Clock, HeartPulse, Medal, Stethoscope, Users } from 'lucide-react';
import { useApi, useApp } from '../lib/app.jsx';
import { call } from '../lib/nui.js';
import { Button, Empty, Load, Panel, Person } from '../lib/ui.jsx';
import PageHead from '../lib/PageHead.jsx';
import { ago, date, plural } from '../lib/format.js';
import './awards.css';

const ICONS = { life_saver: HeartPulse, medic_month: Medal, excellence: Stethoscope, team_player: Users, long_service: Clock };

function Badge({ type }) {
  const { meta } = useApp();
  const entry = meta.awardTypes.find((item) => item.code === type);
  const Icon = ICONS[type] || AwardIcon;
  return <span className={`awards-badge t-${entry?.tone || 'grey'}`}><Icon aria-hidden="true" /></span>;
}

const awardLabel = (meta, type) => meta.awardTypes.find((item) => item.code === type)?.label || 'Award';

export default function Awards() {
  const { me, meta, form, toast } = useApp();
  const awards = useApi('awards:list', undefined, ['notifications']);

  const give = () => form({
    title: 'Give an award',
    action: 'Give award',
    fields: [
      { name: 'staffId', label: 'Staff member', type: 'staff', required: true, exclude: [me.id] },
      { name: 'type', label: 'Award', type: 'select', required: true, options: meta.awardTypes.map((item) => ({ value: item.code, label: item.label })) },
      { name: 'citation', label: 'Reason', type: 'textarea', required: true, maxLength: 500, placeholder: 'What did they do?', hint: 'Everyone in the department can read this.' },
    ],
    onSubmit: async (values) => {
      await call('awards:give', values);
      toast('Award given');
      awards.reload();
    },
  });

  return (
    <>
      <PageHead note="Recognition across the department.">
        {me.leader && <Button kind="primary" icon={AwardIcon} onClick={give}>Give award</Button>}
      </PageHead>
      <div className="page">
        <Load from={awards}>
          {({ mine, recent, leaderboard }) => (
            <div className="stack">
              <section className="awards-shelf" aria-label="My awards">
                <h2>My awards</h2>
                {mine.length === 0
                  ? <p className="muted">You have no awards yet. Leadership gives them for work that stands out.</p>
                  : (
                    <ul>
                      {mine.map((award) => (
                        <li key={award.id}>
                          <Badge type={award.type} />
                          <div>
                            <b>{awardLabel(meta, award.type)}</b>
                            <p>{award.citation}</p>
                            <small className="muted">From {award.givenBy?.name || 'leadership'} on {date(award.createdAt)}</small>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
              </section>
              <div className="cols-wide">
                <Panel title="Recent awards">
                  {recent.length === 0 ? <Empty icon={AwardIcon} title="No awards have been given yet" /> : (
                    <div className="list">
                      {recent.map((award) => (
                        <div key={award.id} className="awards-recent">
                          <Badge type={award.type} />
                          <div className="grow">
                            <div className="row between"><span><b>{award.staff?.name || 'Former staff member'}</b> received {awardLabel(meta, award.type)}</span><span className="small muted">{ago(award.createdAt)}</span></div>
                            <p className="muted">{award.citation}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Panel>
                <Panel title="This month's leaderboard">
                  {leaderboard.length === 0 ? <Empty title="No calls completed this month">Completed calls and filed reports count here.</Empty> : (
                    <ol className="awards-board">
                      {leaderboard.map((entry, index) => (
                        <li key={entry.staff?.id ?? index} className={entry.staff?.id === me.id ? 'awards-me' : undefined}>
                          <span className="awards-place num">{index + 1}</span>
                          <Person staff={entry.staff} />
                          <span className="awards-score"><b className="num">{plural(entry.calls, 'call')}</b><small className="muted num">{plural(entry.reports, 'report')}</small></span>
                        </li>
                      ))}
                    </ol>
                  )}
                </Panel>
              </div>
            </div>
          )}
        </Load>
      </div>
    </>
  );
}

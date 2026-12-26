import { Activity, BookOpen, Clock, Radio, ShieldCheck, Siren, TrendingUp } from 'lucide-react';
import { useApp } from '../lib/app.jsx';
import { Empty } from '../lib/ui.jsx';
import PageHead from '../lib/PageHead.jsx';
import './guide.css';

const ICONS = { clock: Clock, siren: Siren, radio: Radio, pulse: Activity, trend: TrendingUp, shield: ShieldCheck };
const CODE = /^(\d+-\d+):\s*(.+)$/; // "10-4: message received"

function Topic({ topic }) {
  const Icon = ICONS[topic.icon] || BookOpen;
  const codes = topic.points.map((point) => point.match(CODE));
  return (
    <section className="guide-topic">
      <h2><Icon aria-hidden="true" />{topic.title}</h2>
      {codes.every(Boolean)
        ? <dl>{codes.map(([, code, meaning]) => <div key={code}><dt>{code}</dt><dd>{meaning}</dd></div>)}</dl>
        : <ul>{topic.points.map((point) => <li key={point}>{point}</li>)}</ul>}
    </section>
  );
}

export default function Guide() {
  const { meta } = useApp();
  return (
    <>
      <PageHead note={`How we work at ${meta.department.name}.`} />
      <div className="page">
        {meta.jobGuide.length ? <div className="guide">{meta.jobGuide.map((topic) => <Topic key={topic.title} topic={topic} />)}</div> : <Empty icon={BookOpen} title="The guide is empty" />}
      </div>
    </>
  );
}

import { Chip } from '../../lib/ui.jsx';

export const SCORES = [
  { key: 'medical', label: 'Medical skill' },
  { key: 'driving', label: 'Driving' },
  { key: 'communication', label: 'Communication' },
  { key: 'conduct', label: 'Conduct' },
];

const MODULE_STATUS = {
  not_started: { label: 'Not started', tone: 'grey' },
  requested: { label: 'Sign-off requested', tone: 'amber' },
  passed: { label: 'Passed', tone: 'green' },
  failed: { label: 'Needs a retry', tone: 'red' },
};

export function ModuleChip({ status }) {
  const { label, tone } = MODULE_STATUS[status] || MODULE_STATUS.not_started;
  return <Chip tone={tone}>{label}</Chip>;
}

export const average = (entry) => SCORES.reduce((sum, { key }) => sum + entry[key], 0) / SCORES.length;

// Five small steps, filled up to the score.
export function Score({ value, label }) {
  return (
    <span className="cadet-score" role="img" aria-label={`${label}: ${value} of 5`} title={`${value} of 5`}>
      {[1, 2, 3, 4, 5].map((step) => <i key={step} className={step <= value ? 'on' : ''} />)}
    </span>
  );
}

export const evaluationFields = [
  ...SCORES.map(({ key, label }) => ({ name: key, label, type: 'stars', required: true, half: true })),
  { name: 'note', label: 'Feedback', type: 'textarea', required: true, maxLength: 500, placeholder: 'What went well, and what should they practise next?' },
];

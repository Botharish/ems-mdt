import { useEffect, useState } from 'react';
import { Chip } from '../../lib/ui.jsx';
import { now } from '../../lib/format.js';

const EXAM_STATUS = {
  requested: { label: 'Waiting for a date', tone: 'amber' },
  scheduled: { label: 'Scheduled', tone: 'blue' },
  in_progress: { label: 'In progress', tone: 'plum' },
  passed: { label: 'Passed', tone: 'green' },
  failed: { label: 'Failed', tone: 'red' },
  rejected: { label: 'Turned down', tone: 'red' },
  promoted: { label: 'Promoted', tone: 'green' },
};

export function ExamChip({ status }) {
  const entry = EXAM_STATUS[status];
  return entry ? <Chip tone={entry.tone}>{entry.label}</Chip> : null;
}

// Current unix time, updated every second.
export function useNow() {
  const [value, setValue] = useState(now);
  useEffect(() => {
    const timer = setInterval(() => setValue(now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return value;
}

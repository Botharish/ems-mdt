import { useState } from 'react';
import { SearchX } from 'lucide-react';
import { useApi } from '../../lib/app.jsx';
import { Bar, Empty, Load, Person, Segmented } from '../../lib/ui.jsx';
import PageHead from '../../lib/PageHead.jsx';
import { num } from '../../lib/format.js';

const SORTS = [
  { value: 'rank', label: 'Rank', by: (row) => row.staff.grade },
  { value: 'missions', label: 'Missions', by: (row) => row.missionCompletion },
  { value: 'calls', label: 'Calls', by: (row) => row.calls },
  { value: 'reports', label: 'Reports', by: (row) => row.reports },
];

export default function StaffProgress() {
  const staff = useApi('progress:staff', undefined, ['me', 'reports', 'dispatch']);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('rank');
  return (
    <>
      <PageHead note="Who is on track for their next rank.">
        <input className="input progress-search" type="search" aria-label="Search staff" placeholder="Search name or rank" value={search} onChange={(event) => setSearch(event.target.value)} />
        <Segmented label="Sort by" options={SORTS} value={sort} onChange={setSort} />
      </PageHead>
      <div className="page">
        <Load from={staff}>
          {(all) => {
            const { by } = SORTS.find((option) => option.value === sort);
            const text = search.trim().toLowerCase();
            const rows = all.filter(({ staff: { name, rank, callsign } }) => `${name} ${rank} ${callsign || ''}`.toLowerCase().includes(text)).sort((a, b) => by(b) - by(a));
            if (!rows.length) return <Empty icon={SearchX} title="Nobody matches that search">Check the spelling, or search by rank.</Empty>;
            return (
              <table className="table">
                <thead><tr><th>Staff member</th><th>Missions at this rank</th><th className="num">Completed</th><th className="num">Calls this month</th><th className="num">Reports this month</th></tr></thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.staff.id}>
                      <td><Person staff={row.staff} /></td>
                      <td className="progress-bar"><div className="progress-line"><Bar value={row.missionCompletion} label={`Missions completed by ${row.staff.name}`} /><b className="num">{row.missionCompletion}%</b></div></td>
                      <td className="num">{row.missionsDone} of {row.missionsTotal}</td>
                      <td className="num">{num(row.calls)}</td>
                      <td className="num">{num(row.reports)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            );
          }}
        </Load>
      </div>
    </>
  );
}

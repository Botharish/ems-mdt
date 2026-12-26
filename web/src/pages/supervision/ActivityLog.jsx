import { Fragment, useState } from 'react';
import { ChevronLeft, ChevronRight, ScrollText } from 'lucide-react';
import { useApi } from '../../lib/app.jsx';
import { Button, Empty, Load } from '../../lib/ui.jsx';
import PageHead from '../../lib/PageHead.jsx';
import { date, time } from '../../lib/format.js';

export default function ActivityLog() {
  const [page, setPage] = useState(1);
  const log = useApi('supervision:log', { page });
  return (
    <>
      <PageHead note="Everything leadership has changed, newest first.">
        <Button icon={ChevronLeft} label="Newer entries" disabled={page === 1} onClick={() => setPage(page - 1)} />
        <span>Page {page}</span>
        <Button icon={ChevronRight} label="Older entries" disabled={!log.data?.hasMore} onClick={() => setPage(page + 1)} />
      </PageHead>
      <div className="page" key={page}>
        <Load from={log}>
          {({ rows }) => (rows.length === 0 ? <Empty icon={ScrollText} title="Nothing logged yet">Promotions, conduct entries and decisions are recorded here.</Empty> : (
            <table className="table log">
              <tbody>
                {rows.map((row, index) => {
                  const day = date(row.createdAt);
                  return (
                    <Fragment key={row.id}>
                      {(index === 0 || date(rows[index - 1].createdAt) !== day) && <tr className="log-day"><th colSpan={4} scope="colgroup">{day}</th></tr>}
                      <tr><td className="muted">{time(row.createdAt)}</td><td><b>{row.actor?.name || 'Former staff'}</b></td><td>{row.action}{row.target && <>, <b>{row.target.name}</b></>}</td><td className="muted">{row.detail}</td></tr>
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          ))}
        </Load>
      </div>
    </>
  );
}

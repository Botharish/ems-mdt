import { useState } from 'react';
import { FileCheck2 } from 'lucide-react';
import { call } from '../../lib/nui.js';
import { useAction, useApi, useApp } from '../../lib/app.jsx';
import { Button, Empty, Load, Person } from '../../lib/ui.jsx';
import PageHead from '../../lib/PageHead.jsx';
import { ago, dateTime } from '../../lib/format.js';

export default function ReportReview() {
  const { me, meta, form, toast } = useApp();
  const reports = useApi('supervision:reports', undefined, ['reports']);
  const [picked, setPicked] = useState(null);
  const [run, busy] = useAction();
  const typeLabel = (code) => meta.reportTypes.find((type) => type.code === code)?.label || code;
  const approve = (report) => run(() => call('reports:review', { id: report.id, decision: 'approved' }), 'Report approved', reports.reload);
  const sendBack = (report) => form({
    title: 'Return this report',
    action: 'Return report',
    fields: [{ name: 'note', label: 'What needs to change?', type: 'textarea', required: true, maxLength: 255, hint: 'The author gets this note and can correct the report.' }],
    onSubmit: async ({ note }) => { await call('reports:review', { id: report.id, decision: 'returned', note }); toast('Report returned'); reports.reload(); },
  });

  return (
    <>
      <PageHead note="Read each report, then approve it or send it back with a note." />
      <div className="page">
        <Load from={reports}>
          {(list) => {
            if (!list.length) return <Empty icon={FileCheck2} title="Every report is reviewed">New reports show up here as soon as a medic files them.</Empty>;
            const report = list.find((entry) => entry.id === picked) || list[0];
            return (
              <div className="split">
                <div className="stack sm">
                  {list.map((entry) => (
                    <button key={entry.id} type="button" className="pick" aria-current={entry.id === report.id ? 'true' : undefined} onClick={() => setPicked(entry.id)}>
                      <b className="clip review-line">{entry.patient}</b>
                      <span className="muted small">{typeLabel(entry.type)} by {entry.author?.name || 'former staff'}, {ago(entry.createdAt).toLowerCase()}</span>
                    </button>
                  ))}
                </div>
                <article className="review">
                  <div className="row between"><Person staff={report.author} /><span className="muted small">{dateTime(report.createdAt)}</span></div>
                  <h2>{typeLabel(report.type)} report for {report.patient}</h2>
                  {report.callTitle && <p className="muted">Filed for the call "{report.callTitle}"</p>}
                  <h3>What happened</h3><p className="prose">{report.summary}</p>
                  <h3>Treatment given</h3><p className="prose">{report.treatment}</p>
                  {report.author?.id === me.id ? <p className="muted review-actions">Another leader has to review your own report.</p> : (
                    <div className="row review-actions"><Button kind="primary" disabled={busy} onClick={() => approve(report)}>Approve report</Button><Button onClick={() => sendBack(report)}>Return with a note</Button></div>
                  )}
                </article>
              </div>
            );
          }}
        </Load>
      </div>
    </>
  );
}

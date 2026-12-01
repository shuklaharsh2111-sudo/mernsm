import { useEffect, useState } from 'react';
import api from '../api';
import { errMsg } from '../sopUtils';
import { C, Card, Empty, Legend, Donut, Bars, Rows, Line, sum } from '../components/DashCharts';

/* Graphs + bar data for the admin / operation manager dashboard. Data: /admin/dashboard-stats. */

const creativeParts = [
  { key: 'approved', label: 'Approved', color: C.approved },
  { key: 'pending', label: 'Pending', color: C.pending },
  { key: 'rejected', label: 'Rejected', color: C.rejected }
];
const momParts = [
  { key: 'approved', label: 'Approved', color: C.approved },
  { key: 'pending', label: 'Pending', color: C.pending },
  { key: 'sent_back', label: 'Sent back', color: C.redo },
  { key: 'rejected', label: 'Rejected', color: C.rejected },
  { key: 'none', label: 'Not sent', color: C.neu }
];

const AdminDashboardCharts = () => {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    api.get('/admin/dashboard-stats')
      .then((res) => !cancelled && setStats(res.data))
      .catch((err) => !cancelled && setError(errMsg(err)));
    return () => { cancelled = true; };
  }, []);

  if (error) return <p className="error-message" role="alert">{error}</p>;
  if (!stats) return <div className="glass-panel sc-card"><p className="muted">Loading charts…</p></div>;

  const ct = stats.creativeTotals;
  const creativeTotal = ct.approved + ct.pending + ct.rejected;
  const ts = stats.taskStatus;
  const taskTotal = ts.new + ts['in-progress'] + ts.completed;
  const taskPct = taskTotal ? Math.round((ts.completed / taskTotal) * 100) : 0;
  const openTasks = sum(stats.taskPriority, ['Critical', 'High', 'Low']);
  const meetingsTotal = stats.meetingsByMonth.reduce((a, m) => a + m.value, 0);
  const momTotal = sum(stats.momStatus, Object.keys(stats.momStatus));
  const taskParts = [
    { label: 'New', color: C.neu, value: ts.new },
    { label: 'In progress', color: C.prog, value: ts['in-progress'] },
    { label: 'Completed', color: C.done, value: ts.completed }
  ];
  const priorityRows = [
    { label: 'Critical', critical: stats.taskPriority.Critical },
    { label: 'High', high: stats.taskPriority.High },
    { label: 'Low', low: stats.taskPriority.Low }
  ];
  const teamRows = stats.team.map((t) => ({ label: t.label, team: t.value }));

  return (
    <>
      <div className="dash-section-title">Analytics</div>
      <div className="sc-grid-wrap">
        <Card title="Creatives by month" sub="Last 6 months, by planned date" wide>
          {creativeTotal === 0 ? <Empty /> : (
            <>
              <Bars groups={stats.creativesByMonth} parts={creativeParts} />
              <Legend items={creativeParts.map((p) => ({ label: p.label, color: p.color }))} />
            </>
          )}
        </Card>

        <Card title="Creative status" sub="All creatives">
          {creativeTotal === 0 ? <Empty /> : (
            <div className="sc-donut-row">
              <Donut slices={creativeParts.map((p) => ({ label: p.label, color: p.color, value: ct[p.key] }))} center={creativeTotal} sub="creatives" />
              <Legend items={[...creativeParts.map((p) => ({ label: p.label, color: p.color, value: ct[p.key] })), { label: 'Waiting for redo', color: C.redo, value: ct.redo }]} />
            </div>
          )}
        </Card>

        <Card title="Creatives per SME" sub="Top 8 by volume" wide>
          {stats.creativesBySme.length === 0 ? <Empty /> : (
            <>
              <Rows rows={stats.creativesBySme} parts={creativeParts} />
              <Legend items={creativeParts.map((p) => ({ label: p.label, color: p.color }))} />
            </>
          )}
        </Card>

        <Card title="Team" sub="People in the system">
          <Rows rows={teamRows} parts={[{ key: 'team', label: 'People', color: C.orange }]} />
        </Card>

        <Card title="Creatives per company" sub="Top 8 by volume" wide>
          {stats.creativesByCompany.length === 0 ? <Empty /> : <Rows rows={stats.creativesByCompany} parts={creativeParts} />}
        </Card>

        <Card title="Task progress" sub="All SME tasks">
          {taskTotal === 0 ? <Empty text="No tasks yet" /> : (
            <div className="sc-donut-row">
              <Donut slices={taskParts} center={`${taskPct}%`} sub="completed" />
              <Legend items={taskParts} />
            </div>
          )}
        </Card>

        <Card title="Meetings per month" sub="Last 6 months" wide>
          {meetingsTotal === 0 ? <Empty text="No meetings yet" /> : <Line points={stats.meetingsByMonth} />}
        </Card>

        <Card title="MOM status" sub="Meetings in the last 6 months">
          {momTotal === 0 ? <Empty text="No meetings yet" /> : (
            <div className="sc-donut-row">
              <Donut slices={momParts.map((p) => ({ label: p.label, color: p.color, value: stats.momStatus[p.key] }))} center={momTotal} sub="meetings" />
              <Legend items={momParts.map((p) => ({ label: p.label, color: p.color, value: stats.momStatus[p.key] }))} />
            </div>
          )}
        </Card>

        <Card title="Open tasks by priority" sub="Not completed yet" wide>
          {openTasks === 0 ? <Empty text="No open tasks" /> : (
            <Rows
              rows={priorityRows}
              parts={[{ key: 'critical', label: 'Critical', color: C.critical }, { key: 'high', label: 'High', color: C.high }, { key: 'low', label: 'Low', color: C.low }]}
            />
          )}
        </Card>
      </div>
    </>
  );
};

export default AdminDashboardCharts;

import { useEffect, useState } from 'react';
import api from '../api';
import { errMsg } from '../sopUtils';
import { C, Empty, Legend, Donut, Bars, Rows } from '../components/DashCharts';
import '../styles/admindash.css';

/* Graphs + bar data for the admin / operation manager dashboard. Data: /admin/dashboard-stats.
   Kept to one row of three charts so the whole dashboard fits on one screen. */

const creativeParts = [
  { key: 'approved', label: 'Approved', color: C.approved },
  { key: 'pending', label: 'Pending', color: C.pending },
  { key: 'rejected', label: 'Rejected', color: C.rejected }
];

const AdCard = ({ title, sub, children }) => (
  <div className="glass-panel sc-card">
    <h3>{title}</h3>
    {sub && <p className="sc-sub">{sub}</p>}
    {children}
  </div>
);

const AdminDashboardCharts = ({ extra = null }) => {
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
  if (!stats) return <div className="glass-panel sc-card" style={{ marginBottom: 14 }}><p className="muted">Loading charts…</p></div>;

  const ct = stats.creativeTotals;
  const creativeTotal = ct.approved + ct.pending + ct.rejected;
  const creativeLegend = creativeParts.map((p) => ({ label: p.label, color: p.color }));
  const smeRows = stats.creativesBySme.slice(0, 5);

  return (
    <div className="ad-analytics">
      <div className={`ad-grid${extra ? ' four' : ''}`}>
        <AdCard title="Creatives by month" sub="Last 6 months, by planned date">
          {creativeTotal === 0 ? <Empty /> : (
            <>
              <Bars groups={stats.creativesByMonth} parts={creativeParts} />
              <Legend items={creativeLegend} />
            </>
          )}
        </AdCard>

        <AdCard title="Creative status" sub="All creatives">
          {creativeTotal === 0 ? <Empty /> : (
            <div className="sc-donut-row">
              <Donut slices={creativeParts.map((p) => ({ label: p.label, color: p.color, value: ct[p.key] }))} center={creativeTotal} sub="creatives" />
              <Legend items={[...creativeParts.map((p) => ({ label: p.label, color: p.color, value: ct[p.key] })), { label: 'Waiting for redo', color: C.redo, value: ct.redo }]} />
            </div>
          )}
        </AdCard>

        <AdCard title="Creatives per SME" sub="Top 5 by volume">
          {smeRows.length === 0 ? <Empty /> : <Rows rows={smeRows} parts={creativeParts} />}
        </AdCard>

        {extra}
      </div>
    </div>
  );
};

export default AdminDashboardCharts;

import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Receipt, IndianRupee, Percent, AlertCircle, RefreshCw, ArrowRight, Wallet } from 'lucide-react';
import api from '../api';
import { useAuth } from '../AuthContext';
import { errMsg } from '../sopUtils';
import { inr, fmtDay, summarize, TYPE_LABELS } from './financeUtils';
import '../style.css';
import '../styles/dashboard-glass.css';
import '../styles/admindash.css';
import '../styles/finance.css';

/* Finance dashboard: same layout as the other panels (greeting bar -> KPI strip -> panels). */
export default function FinanceDashboard() {
  const { user } = useAuth();
  const [invoices, setInvoices] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    api.get('/invoices')
      .then((res) => { if (!cancelled) { setInvoices(res.data.invoices || []); setError(''); } })
      .catch((err) => { if (!cancelled) setError(errMsg(err)); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [reloadKey]);

  const s = useMemo(() => summarize(invoices || []), [invoices]);
  const val = (v) => (invoices ? v : '–');
  const recent = (invoices || []).slice(0, 6);
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  return (
    <div className="dashboard-content dash-glass admin-dash">
      <div className="ad-topbar">
        <div className="ad-greet">
          <strong>{greeting}, {user?.name?.split(' ')[0] || 'Finance'}</strong>
          <span>Invoices and billing at a glance</span>
        </div>
        <button type="button" className="ad-link" onClick={() => { setLoading(true); setReloadKey((k) => k + 1); }} disabled={loading} title="Refresh">
          <RefreshCw size={13} /> {loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>

      {error && <p className="error-message" role="alert">{error}</p>}

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-top"><span className="kpi-label">Invoices raised</span><span className="kpi-icon"><Receipt size={17} /></span></div>
          <strong className="kpi-value">{val(s.count)}</strong>
          <span className="kpi-sub">Proforma, tax and late-interest</span>
        </div>
        <div className="kpi-card green">
          <div className="kpi-top"><span className="kpi-label">Total invoiced</span><span className="kpi-icon"><IndianRupee size={17} /></span></div>
          <strong className="kpi-value">{val(inr(s.total))}</strong>
          <span className="kpi-sub">Including GST</span>
        </div>
        <div className="kpi-card amber">
          <div className="kpi-top"><span className="kpi-label">GST charged</span><span className="kpi-icon"><Percent size={17} /></span></div>
          <strong className="kpi-value">{val(inr(s.gst))}</strong>
          <span className="kpi-sub">Across all invoices</span>
        </div>
        <div className="kpi-card red">
          <div className="kpi-top"><span className="kpi-label">Past due date</span><span className="kpi-icon"><AlertCircle size={17} /></span></div>
          <strong className="kpi-value">{val(s.overdue)}</strong>
          <span className="kpi-sub">Invoices whose due date has passed</span>
        </div>
      </div>

      <div className="fin-grid">
        <div className="glass-panel sc-card">
          <div className="fin-panel-head">
            <div><h3>Recent invoices</h3><p className="sc-sub">Your latest six</p></div>
            <Link to="/finance/invoices" className="ad-link">All invoices <ArrowRight size={13} /></Link>
          </div>
          {!invoices ? <p className="fin-empty">{loading ? 'Loading…' : 'Nothing to show'}</p>
            : recent.length === 0 ? <p className="fin-empty">No invoices yet. Create one from the Invoices page.</p>
            : (
              <div className="fin-list">
                {recent.map((i) => (
                  <div className="fin-row" key={i._id}>
                    <span className="fin-row-main"><strong>{i.billTo}</strong><small>{i.invoiceNumber} · {TYPE_LABELS[i.invoiceType] || i.invoiceType} · {fmtDay(i.issueDate)}</small></span>
                    <span className="fin-amt">{inr(i.totalAmount)}</span>
                  </div>
                ))}
              </div>
            )}
        </div>

        <div className="glass-panel sc-card">
          <h3>Invoice mix</h3>
          <p className="sc-sub">How many of each type</p>
          {!invoices || s.count === 0 ? <p className="fin-empty">{loading ? 'Loading…' : 'No data yet'}</p> : (
            <div className="fin-list">
              {Object.entries(TYPE_LABELS).map(([k, label]) => {
                const n = s.byType[k] || 0;
                return (
                  <div className="fin-bar" key={k}>
                    <span>{label}</span>
                    <div className="fin-bar-track"><i style={{ width: `${(n / s.count) * 100}%` }} /></div>
                    <strong>{n}</strong>
                  </div>
                );
              })}
            </div>
          )}
          <Link to="/finance/reports" className="ad-link fin-more"><Wallet size={13} /> Open reports</Link>
        </div>
      </div>
    </div>
  );
}

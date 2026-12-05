import { useEffect, useMemo, useState } from 'react';
import { BarChart3, Receipt, IndianRupee, Percent, RefreshCw } from 'lucide-react';
import api from '../api';
import { errMsg } from '../sopUtils';
import { inr, summarize, TYPE_LABELS } from './financeUtils';
import '../style.css';
import '../styles/dashboard-glass.css';
import '../styles/finance.css';

// Monthly totals worked out from the invoices the finance user has raised.
export default function FinanceReports() {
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
  const months = useMemo(() => {
    const map = new Map();
    (invoices || []).forEach((i) => {
      const d = new Date(i.issueDate || i.createdAt);
      if (Number.isNaN(d.getTime())) return;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const m = map.get(key) || { key, label: d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }), count: 0, total: 0, gst: 0 };
      m.count += 1; m.total += Number(i.totalAmount) || 0; m.gst += Number(i.gstAmount) || 0;
      map.set(key, m);
    });
    return [...map.values()].sort((a, b) => b.key.localeCompare(a.key));
  }, [invoices]);
  const val = (v) => (invoices ? v : '–');

  return (
    <div className="dashboard-content scrollable dash-glass">
      <div className="page-header">
        <div><p>Month-by-month totals from the invoices you have raised.</p></div>
        <button type="button" className="btn-ghost" disabled={loading} onClick={() => { setLoading(true); setReloadKey((k) => k + 1); }}>
          <RefreshCw size={15} /> Refresh
        </button>
      </div>
      {error && <p className="error-message" role="alert">{error}</p>}

      <div className="kpi-grid">
        <div className="kpi-card"><div className="kpi-top"><span className="kpi-label">Invoices</span><span className="kpi-icon"><Receipt size={17} /></span></div><strong className="kpi-value">{val(s.count)}</strong></div>
        <div className="kpi-card green"><div className="kpi-top"><span className="kpi-label">Total invoiced</span><span className="kpi-icon"><IndianRupee size={17} /></span></div><strong className="kpi-value">{val(inr(s.total))}</strong></div>
        <div className="kpi-card amber"><div className="kpi-top"><span className="kpi-label">GST charged</span><span className="kpi-icon"><Percent size={17} /></span></div><strong className="kpi-value">{val(inr(s.gst))}</strong></div>
      </div>

      <div className="glass-panel sc-card">
        <h3><BarChart3 size={15} /> Monthly summary</h3>
        {!invoices ? <p className="fin-empty">{loading ? 'Loading…' : 'Nothing to show'}</p>
          : months.length === 0 ? <p className="fin-empty">No invoices yet, so there is nothing to report.</p> : (
            <div className="fin-table-wrap">
              <table className="fin-table">
                <thead><tr><th>Month</th><th className="num">Invoices</th><th className="num">GST</th><th className="num">Total</th></tr></thead>
                <tbody>
                  {months.map((m) => (
                    <tr key={m.key}><td>{m.label}</td><td className="num">{m.count}</td><td className="num">{inr(m.gst)}</td><td className="num">{inr(m.total)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        {invoices && s.count > 0 && (
          <p className="sc-sub fin-foot">{Object.entries(TYPE_LABELS).map(([k, l]) => `${l}: ${s.byType[k] || 0}`).join('  ·  ')}</p>
        )}
      </div>
    </div>
  );
}

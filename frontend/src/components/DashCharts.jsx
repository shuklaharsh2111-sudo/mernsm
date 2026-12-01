import '../styles/dashcharts.css';

/*
  Shared dashboard charts: hand-drawn SVG (same approach as the Analytics page, no chart library).
  Used by the admin dashboard (and any other dashboard that wants graphs).
*/

export const C = {
  approved: '#22c55e', pending: '#ffb04d', rejected: '#ef4444', redo: '#a78bfa',
  orange: '#f26b0f', blue: '#38bdf8', critical: '#ef4444', high: '#f26b0f', low: '#38bdf8',
  neu: '#8f8883', prog: '#ffb04d', done: '#22c55e'
};

export const niceMax = (max) => {
  if (max <= 0) return 4;
  const pow = 10 ** Math.floor(Math.log10(max));
  const n = max / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow;
};
const clip = (t, n) => (String(t).length > n ? `${String(t).slice(0, n - 1)}…` : String(t));
export const sum = (obj, keys) => keys.reduce((a, k) => a + (obj[k] || 0), 0);

export const Legend = ({ items }) => (
  <ul className="sc-legend">
    {items.map((i) => (
      <li key={i.label}><i style={{ background: i.color }} />{i.label}{i.value !== undefined && <strong>{i.value}</strong>}</li>
    ))}
  </ul>
);

export const Card = ({ title, sub, wide, children }) => (
  <div className={`glass-panel sc-card ${wide ? 'wide' : ''}`}>
    <h3>{title}</h3>
    {sub && <p className="sc-sub">{sub}</p>}
    {children}
  </div>
);
export const Empty = ({ text = 'No data yet' }) => <div className="sc-empty">{text}</div>;

/* ---- donut ---- */
export const Donut = ({ slices, center, sub }) => {
  const total = slices.reduce((a, s) => a + s.value, 0);
  const R = 52, W = 20, CIRC = 2 * Math.PI * R;
  let off = 0;
  return (
    <svg viewBox="0 0 150 150" className="sc-donut" role="img" aria-label={sub}>
      <circle cx="75" cy="75" r={R} fill="none" className="sc-track" strokeWidth={W} />
      {total > 0 && slices.filter((s) => s.value > 0).map((s) => {
        const len = (s.value / total) * CIRC;
        const el = (
          <circle key={s.label} cx="75" cy="75" r={R} fill="none" stroke={s.color} strokeWidth={W}
            strokeDasharray={`${len} ${CIRC - len}`} strokeDashoffset={-off} transform="rotate(-90 75 75)">
            <title>{`${s.label}: ${s.value}`}</title>
          </circle>
        );
        off += len;
        return el;
      })}
      <text x="75" y="78" textAnchor="middle" className="sc-donut-num">{center}</text>
      <text x="75" y="94" textAnchor="middle" className="sc-donut-sub">{sub}</text>
    </svg>
  );
};

/* ---- vertical bars; each group can be stacked (parts) or a single value ---- */
export const Bars = ({ groups, parts }) => {
  const W = 460, H = 220, L = 30, R = 8, T = 14, B = 30;
  const totals = groups.map((g) => sum(g, parts.map((p) => p.key)));
  const max = niceMax(Math.max(0, ...totals));
  const y = (v) => T + (H - T - B) * (1 - v / max);
  const slot = (W - L - R) / groups.length;
  const bw = Math.min(34, slot * 0.58);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="sc-svg" role="img">
      {[0, 1, 2, 3, 4].map((i) => {
        const v = (max / 4) * i;
        return (
          <g key={i}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className="sc-grid" />
            <text x={L - 6} y={y(v) + 3} textAnchor="end" className="sc-ax">{Math.round(v)}</text>
          </g>
        );
      })}
      {groups.map((g, gi) => {
        const cx = L + slot * gi + slot / 2;
        let acc = 0;
        return (
          <g key={g.label}>
            {parts.map((p) => {
              const v = g[p.key] || 0;
              if (!v) return null;
              const top = y(acc + v);
              const h = y(acc) - top;
              acc += v;
              return (
                <rect key={p.key} x={cx - bw / 2} y={top} width={bw} height={Math.max(0, h)} fill={p.color} rx="2">
                  <title>{`${g.label} · ${p.label}: ${v}`}</title>
                </rect>
              );
            })}
            {totals[gi] > 0 && <text x={cx} y={y(totals[gi]) - 5} textAnchor="middle" className="sc-val">{totals[gi]}</text>}
            <text x={cx} y={H - B + 16} textAnchor="middle" className="sc-ax">{g.label}</text>
          </g>
        );
      })}
    </svg>
  );
};

/* ---- horizontal rows: stacked bars with a label (company / SOP type / priority) ---- */
export const Rows = ({ rows, parts, suffix = '' }) => {
  const LABEL = 112, W = 420, RIGHT = 40, ROW = 30;
  const H = rows.length * ROW + 6;
  const max = niceMax(Math.max(1, ...rows.map((r) => sum(r, parts.map((p) => p.key)))));
  const scale = (W - LABEL - RIGHT) / max;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="sc-svg" role="img">
      {rows.map((r, i) => {
        let x = LABEL;
        const total = sum(r, parts.map((p) => p.key));
        return (
          <g key={r.label} transform={`translate(0 ${i * ROW + 4})`}>
            <text x={LABEL - 8} y="14" textAnchor="end" className="sc-ax sc-ink">{clip(r.label, 17)}</text>
            <rect x={LABEL} y="3" width={W - LABEL - RIGHT} height="16" rx="4" className="sc-track-fill" />
            {parts.map((p) => {
              const w = (r[p.key] || 0) * scale;
              if (!w) return null;
              const el = (
                <rect key={p.key} x={x} y="3" width={w} height="16" rx="3" fill={p.color}>
                  <title>{`${r.label} · ${p.label}: ${r[p.key]}${suffix}`}</title>
                </rect>
              );
              x += w;
              return el;
            })}
            <text x={W - RIGHT + 8} y="15" className="sc-val sc-left">{r.display !== undefined ? r.display : `${total}${suffix}`}</text>
          </g>
        );
      })}
    </svg>
  );
};

/* ---- simple line + area for meetings per month ---- */
export const Line = ({ points }) => {
  const W = 460, H = 200, L = 30, R = 14, T = 16, B = 30;
  const max = niceMax(Math.max(0, ...points.map((p) => p.value)));
  const step = (W - L - R) / Math.max(1, points.length - 1);
  const x = (i) => L + step * i;
  const y = (v) => T + (H - T - B) * (1 - v / max);
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i)} ${y(p.value)}`).join(' ');
  const area = `${path} L${x(points.length - 1)} ${y(0)} L${x(0)} ${y(0)} Z`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="sc-svg" role="img">
      <defs>
        <linearGradient id="scLineFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={C.orange} stopOpacity=".4" />
          <stop offset="100%" stopColor={C.orange} stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0, 1, 2, 3, 4].map((i) => {
        const v = (max / 4) * i;
        return (
          <g key={i}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className="sc-grid" />
            <text x={L - 6} y={y(v) + 3} textAnchor="end" className="sc-ax">{Math.round(v)}</text>
          </g>
        );
      })}
      <path d={area} fill="url(#scLineFill)" />
      <path d={path} fill="none" stroke={C.orange} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {points.map((p, i) => (
        <g key={p.label}>
          <circle cx={x(i)} cy={y(p.value)} r="4" fill={C.orange} className="sc-dot"><title>{`${p.label}: ${p.value} meetings`}</title></circle>
          <text x={x(i)} y={y(p.value) - 10} textAnchor="middle" className="sc-val">{p.value}</text>
          <text x={x(i)} y={H - B + 16} textAnchor="middle" className="sc-ax">{p.label}</text>
        </g>
      ))}
    </svg>
  );
};

export const Kpi = ({ label, value, sub, pct, color }) => (
  <div className="glass-panel sc-kpi">
    <span className="sc-kpi-label">{label}</span>
    <strong className="sc-kpi-value">{value}</strong>
    {sub && <span className="sc-kpi-sub">{sub}</span>}
    {pct !== undefined && <div className="kpi-bar"><i style={{ width: `${pct}%`, background: color || undefined }} /></div>}
  </div>
);


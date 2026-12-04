import { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2, X, ListChecks, Layers, Zap, Target, Sparkles, Check, CheckCheck } from 'lucide-react';
import api from '../api';
import { ROLE_PRESETS, presetFor } from './rolePresets';
import { errMsg } from '../sopUtils';
import '../style.css';
import '../styles/dashboard-glass.css';
import '../styles/hr.css';

const emptyForm = { role: '', skills: [], minMatch: 60, autoShortlist: true };

const splitSkills = (text) => String(text || '').split(/[,;\n]/).map((x) => x.trim()).filter(Boolean);

// Type a skill, press Enter (or comma) and it turns into a badge. Pasting "a, b, c" makes three badges.
const SkillBadgeInput = ({ skills, onChange, placeholder = 'Type a skill and press Enter', minOne = false }) => {
  const [draft, setDraft] = useState('');
  const commit = () => {
    const extra = splitSkills(draft);
    setDraft('');
    if (!extra.length) return;
    const have = new Set(skills.map((x) => x.toLowerCase()));
    const fresh = extra.filter((x) => !have.has(x.toLowerCase()) && have.add(x.toLowerCase()));
    if (fresh.length) onChange([...skills, ...fresh]);
  };
  const removeAt = (i) => onChange(skills.filter((_, idx) => idx !== i));
  return (
    <div className="hr-chipbox">
      {skills.map((sk, i) => (
        <span key={sk} className="hr-skill-chip">
          {sk}
          <button
            type="button"
            aria-label={`Remove ${sk}`}
            disabled={minOne && skills.length === 1}
            title={minOne && skills.length === 1 ? 'A role needs at least one skill' : ''}
            onClick={() => removeAt(i)}
          ><X size={11} /></button>
        </span>
      ))}
      <input
        className="hr-chip-input"
        value={draft}
        placeholder={skills.length ? 'Add another skill…' : placeholder}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); commit(); }
          else if (e.key === 'Backspace' && !draft && skills.length && !(minOne && skills.length === 1)) removeAt(skills.length - 1);
        }}
        onPaste={(e) => {
          const text = e.clipboardData.getData('text');
          if (/[,;\n]/.test(text)) { e.preventDefault(); setDraft((d) => d + text); setTimeout(() => e.target.blur(), 0); }
        }}
        onBlur={commit}
      />
    </div>
  );
};

// Smallest number of matching skills that reaches the percentage (same rounding as the server)
const neededCount = (total, pct) => {
  for (let k = 0; k <= total; k += 1) if (Math.round((k / total) * 100) >= pct) return k;
  return total;
};
const initials = (name) => String(name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join('');
const hue = (name) => String(name || '').split('').reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 360, 0);

// Percentage slider: moves freely, saves when released
const MatchSlider = ({ value, total, onCommit }) => {
  const [v, setV] = useState(value);
  const commit = () => v !== value && onCommit(v);
  return (
    <div className="hr-rule">
      <div className="hr-rule-top">
        <span className="hr-field-label">Shortlist when</span>
        <strong className="hr-rule-val">{v}%</strong>
      </div>
      <input
        type="range" min={10} max={100} step={5} value={v} className="hr-range"
        style={{ '--fill': `${((v - 10) / 90) * 100}%` }}
        aria-label="Minimum skill match percentage"
        onChange={(e) => setV(Number(e.target.value))}
        onPointerUp={commit} onKeyUp={commit} onBlur={commit}
      />
      <small className="hr-rule-hint">At least <b>{neededCount(total, v)}</b> of the {total} base skill{total === 1 ? '' : 's'} must be on the resume.</small>
    </div>
  );
};

const CUSTOM = '__custom__';

// Bottom section: the skills of the active role. Every skill that is usually asked for is shown;
// click to select / unselect. Everything saves as soon as it changes.
const RoleSkills = ({ item, onSave, onRemove }) => {
  const [name, setName] = useState(item.role);
  const preset = presetFor(item.role);
  const chosen = new Set(item.skills.map((x) => x.toLowerCase()));
  // suggestions first, then any extra skill HR typed for this role
  const pool = [...(preset?.skills || [])];
  item.skills.forEach((sk) => { if (!pool.some((x) => x.toLowerCase() === sk.toLowerCase())) pool.push(sk); });
  const allSelected = pool.every((sk) => chosen.has(sk.toLowerCase()));

  const toggle = (sk) => {
    const on = chosen.has(sk.toLowerCase());
    if (on && item.skills.length === 1) return; // a role needs at least one skill
    onSave(item.id, { skills: on ? item.skills.filter((x) => x.toLowerCase() !== sk.toLowerCase()) : [...item.skills, sk] });
  };

  return (
    <section className="hr-card bs-sec" aria-labelledby="bs-skills-title">
      <header className="bs-sec-head">
        <span className="bs-step">2</span>
        <div className="bs-sec-title">
          <h3 id="bs-skills-title">Skills for</h3>
          <input
            className="hr-edit hr-role-name"
            value={name}
            maxLength={80}
            aria-label="Role name"
            onChange={(e) => setName(e.target.value)}
            onBlur={async () => {
              const next = name.trim();
              if (next === item.role) return;
              if (!next || !(await onSave(item.id, { role: next }))) setName(item.role);
            }}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          />
          <small>{item.skills.length} of {pool.length} selected · a resume is scored on the selected skills</small>
        </div>
        <div className="bs-sec-actions">
          {preset && !allSelected && (
            <button type="button" className="btn-ghost" onClick={() => onSave(item.id, { skills: pool })}><CheckCheck size={14} /> Select all</button>
          )}
          <button type="button" className="btn-ghost danger" onClick={() => onRemove(item)} aria-label={`Remove ${item.role}`}><Trash2 size={15} /></button>
        </div>
      </header>

      <div className="bs-chips" role="group" aria-label={`Skills for ${item.role}`}>
        {pool.map((sk) => {
          const on = chosen.has(sk.toLowerCase());
          return (
            <button
              key={sk}
              type="button"
              className={`bs-chip${on ? ' on' : ''}`}
              aria-pressed={on}
              disabled={on && item.skills.length === 1}
              title={on && item.skills.length === 1 ? 'A role needs at least one skill' : on ? 'Click to remove' : 'Click to add'}
              onClick={() => toggle(sk)}
            >
              {on && <Check size={12} strokeWidth={3} />}{sk}
            </button>
          );
        })}
      </div>

      <div className="x-field bs-extra">
        <span>Need a skill that is not listed? Type it and press Enter</span>
        <SkillBadgeInput skills={[]} onChange={(next) => onSave(item.id, { skills: [...item.skills, ...next.filter((x) => !chosen.has(x.toLowerCase()))] })} placeholder="e.g. Blender, then Enter…" />
      </div>

      <footer className="hr-role-foot">
        <MatchSlider key={`${item.id}-${item.minMatch}-${item.skills.length}`} value={item.minMatch} total={item.skills.length} onCommit={(v) => onSave(item.id, { minMatch: v })} />
        <div className="hr-rule">
          <span className="hr-field-label">Auto-shortlist</span>
          <label className="hr-switch-row">
            <input type="checkbox" className="hr-switch" checked={item.autoShortlist} onChange={(e) => onSave(item.id, { autoShortlist: e.target.checked })} aria-label={`Shortlist automatically for ${item.role}`} />
            <span>{item.autoShortlist ? 'On' : 'Off'}</span>
          </label>
          <small className="hr-rule-hint">{item.autoShortlist ? 'Matching resumes get “CV shortlisted” ticked.' : 'Resumes are only scored, never shortlisted.'}</small>
        </div>
      </footer>
    </section>
  );
};

const HrBaseSkills = () => {
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [activeId, setActiveId] = useState('');
  const [adding, setAdding] = useState(false);   // "Other" role typed by hand
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api.get('/hr/role-skills')
      .then((res) => {
        if (cancelled) return;
        const list = res.data.roles || [];
        setRoles(list);
        setActiveId((cur) => cur || list[0]?.id || '');
      })
      .catch((err) => !cancelled && setError(errMsg(err)))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, []);

  const stats = useMemo(() => ({
    roles: roles.length,
    auto: roles.filter((r) => r.autoShortlist).length,
    skills: roles.reduce((n, r) => n + r.skills.length, 0),
    avg: roles.length ? Math.round(roles.reduce((n, r) => n + r.minMatch, 0) / roles.length) : 0,
  }), [roles]);

  const active = roles.find((r) => r.id === activeId) || null;
  // dropdown lists only the ready-made roles that are not added yet
  const available = ROLE_PRESETS.filter((p) => !roles.some((r) => r.role.toLowerCase() === p.role.toLowerCase()));

  const create = async (payload) => {
    setSaving(true); setError(''); setNotice('');
    try {
      const res = await api.post('/hr/role-skills', payload);
      const made = res.data.role;
      setRoles((list) => [...list, made].sort((a, b) => a.role.localeCompare(b.role)));
      setActiveId(made.id);
      setNotice(`${made.role} added. Tick or untick its skills below.`);
      return true;
    } catch (err) {
      setError(err.response?.data?.message || errMsg(err));
      return false;
    } finally {
      setSaving(false);
    }
  };

  const onPick = async (e) => {
    const value = e.target.value;
    if (!value) return;
    if (value === CUSTOM) { setAdding(true); return; }
    const preset = ROLE_PRESETS.find((p) => p.role === value);
    if (preset) await create({ role: preset.role, skills: preset.skills, minMatch: 60, autoShortlist: true });
  };

  const addCustom = async (e) => {
    e.preventDefault();
    if (!form.role.trim()) { setError('Role name is required.'); return; }
    if (!form.skills.length) { setError('Add at least one base skill — type it and press Enter.'); return; }
    if (await create({ ...form, minMatch: Number(form.minMatch) })) { setForm(emptyForm); setAdding(false); }
  };

  const save = async (id, patch) => {
    setError(''); setNotice('');
    try {
      const res = await api.put(`/hr/role-skills/${id}`, patch);
      setRoles((list) => list.map((r) => (r.id === id ? res.data.role : r)).sort((a, b) => a.role.localeCompare(b.role)));
      return true;
    } catch (err) {
      setError(err.response?.data?.message || errMsg(err));
      return false;
    }
  };

  const remove = async (r) => {
    if (!window.confirm(`Remove the base skills for ${r.role}? Resumes for this role will no longer be compared.`)) return;
    try {
      await api.delete(`/hr/role-skills/${r.id}`);
      const rest = roles.filter((x) => x.id !== r.id);
      setRoles(rest);
      if (activeId === r.id) setActiveId(rest[0]?.id || '');
    } catch (err) {
      setError(err.response?.data?.message || errMsg(err));
    }
  };

  return (
    <div className="dashboard-content scrollable dash-glass hr-page">
      <div className="page-header">
        <div>
          <span className="page-label">HUMAN RESOURCES</span>
          <h1>Base Skills</h1>
          <p>Pick a role, then choose the skills it needs. Every resume uploaded in Recruitment is compared with them, and the CV is shortlisted on its own when enough skills match.</p>
        </div>
      </div>
      {error && <p className="error-message" role="alert">{error}</p>}
      {notice && <p className="success-message" role="status">{notice}</p>}

      <div className="kpi-grid">
        <div className="kpi-card"><div className="kpi-top"><span className="kpi-label">Roles</span><span className="kpi-icon"><Layers size={17} /></span></div><div className="kpi-value">{stats.roles}</div></div>
        <div className="kpi-card green"><div className="kpi-top"><span className="kpi-label">Auto-shortlist on</span><span className="kpi-icon"><Zap size={17} /></span></div><div className="kpi-value">{stats.auto}</div></div>
        <div className="kpi-card amber"><div className="kpi-top"><span className="kpi-label">Base skills</span><span className="kpi-icon"><ListChecks size={17} /></span></div><div className="kpi-value">{stats.skills}</div></div>
        <div className="kpi-card"><div className="kpi-top"><span className="kpi-label">Avg. match needed</span><span className="kpi-icon"><Target size={17} /></span></div><div className="kpi-value">{stats.avg}%</div></div>
      </div>

      {/* 1 · roles (upper) */}
      <section className="hr-card bs-sec" aria-labelledby="bs-role-title">
        <header className="bs-sec-head">
          <span className="bs-step">1</span>
          <div className="bs-sec-title">
            <h3 id="bs-role-title">Role</h3>
            <small>Add a role from the list, then click a role to make it active</small>
          </div>
          <select className="bs-select" value="" onChange={onPick} disabled={saving} aria-label="Add a role">
            <option value="">+ Add a role…</option>
            {available.map((p) => <option key={p.role} value={p.role}>{p.role}</option>)}
            <option value={CUSTOM}>Other — type my own role</option>
          </select>
        </header>

        {adding && (
          <form onSubmit={addCustom} className="bs-custom">
            <div className="hr-newrole-grid">
              <label className="x-field"><span>Role / position *</span><input value={form.role} maxLength={80} autoFocus onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))} placeholder="Use the same name as on resumes" /></label>
              <div className="x-field hr-newrole-wide">
                <span>Base skills * — type each skill and press Enter</span>
                <SkillBadgeInput skills={form.skills} onChange={(next) => setForm((f) => ({ ...f, skills: next }))} placeholder="Photoshop, then Enter…" />
              </div>
            </div>
            <div className="hr-form-actions">
              <button type="button" className="btn-ghost" onClick={() => { setAdding(false); setForm(emptyForm); }}>Cancel</button>
              <button type="submit" className="btn-primary" disabled={saving}><Plus size={14} /> {saving ? 'Saving…' : 'Save role'}</button>
            </div>
          </form>
        )}

        {loading ? (
          <p className="muted">Loading…</p>
        ) : roles.length === 0 ? (
          <div className="hr-empty-state">
            <span className="hr-empty-icon"><Sparkles size={22} /></span>
            <h3>No roles yet</h3>
            <p>Choose a role from “Add a role” above. Its usual skills are filled in for you — you only select the ones you need.</p>
          </div>
        ) : (
          <div className="bs-tabs" role="tablist" aria-label="Roles">
            {roles.map((r) => (
              <button
                key={r.id}
                type="button"
                role="tab"
                aria-selected={r.id === activeId}
                className={`bs-tab${r.id === activeId ? ' active' : ''}`}
                onClick={() => setActiveId(r.id)}
              >
                <span className="hr-role-icon" style={{ background: `hsl(${hue(r.role)} 45% 32%)` }} aria-hidden="true">{initials(r.role)}</span>
                <span className="bs-tab-text"><b>{r.role}</b><small>{r.skills.length} skill{r.skills.length === 1 ? '' : 's'} · {r.minMatch}%</small></span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* 2 · skills of the active role (bottom) */}
      {active ? (
        <RoleSkills key={active.id} item={active} onSave={save} onRemove={remove} />
      ) : (
        !loading && roles.length > 0 && <p className="hr-empty">Select a role above to see its skills.</p>
      )}
    </div>
  );
};
export default HrBaseSkills;

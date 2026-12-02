import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Palette, Search, RefreshCw, CalendarDays, Building2, UserRound, ExternalLink, Clock3, CheckCircle2,
  AlertCircle, LoaderCircle, Hourglass, FileText, Copy, Check, ArrowRight, ArrowLeft, ChevronRight, ChevronDown
} from 'lucide-react';
import api from '../api';
import { workflowOf, byPriority, countByWorkflow } from './desWorkflow';
import DesignUpload from './DesignUpload';
import DueDateBadge, { dueState } from '../components/DueDateBadge';
import '../style.css';
import '../styles/dashboard-glass.css';
import '../styles/desdashboard.css';
import '../styles/desdashboard-clean.css';
import '../styles/desdashboard-fit.css';

const formatDate = (date) => {
  if (!date) return 'Not specified';
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

// reference files are shown as thumbnails when the browser can draw them
const fileKind = (upload) => {
  const name = `${upload.originalName || ''} ${upload.url || ''}`.toLowerCase();
  if (/\.(jpe?g|png|webp|gif|avif|svg)(\?|\s|$)/.test(name)) return 'image';
  if (/\.(mp4|webm|mov)(\?|\s|$)/.test(name)) return 'video';
  return 'file';
};

// The page is read top to bottom: what to fix first, what to start, what is waiting, what is done.
const STAGES = [
  { key: 'redo', title: 'Redo requested', hint: 'Changes were asked for. Fix these first.', tone: 'redo' },
  { key: 'todo', title: 'To do', hint: 'Nothing delivered yet. Upload the finished design.', tone: 'todo' },
  { key: 'review', title: 'Waiting for review', hint: 'Delivered. The SME will approve it or ask for changes.', tone: 'review' },
  { key: 'approved', title: 'Approved', hint: 'Final. Nothing more to do.', tone: 'approved' }
];

// One plain sentence per stage: what the designer should do with this creative right now.
const nextStep = (creative, flow) => {
  const out = creative.designOutput;
  if (flow.key === 'redo') {
    const who = out?.redoBy === 'client' ? 'The client' : 'The SME';
    return { text: `${who} asked for changes. Read the feedback, then upload version ${(out?.version || 1) + 1}.`, tone: 'redo' };
  }
  if (flow.key === 'todo') return { text: 'Read the brief, then upload your finished design.', tone: 'todo' };
  if (flow.key === 'review') return { text: 'Your file is delivered. Waiting for the SME to review it.', tone: 'review' };
  return { text: 'Approved by the SME. This design is final.', tone: 'approved' };
};

function CopyButton({ text }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      setTimeout(() => setDone(false), 1500);
    } catch { /* clipboard blocked: nothing to do */ }
  };
  return (
    <button type="button" className="dcc-copy" onClick={copy}>
      {done ? <><Check size={12} /> Copied</> : <><Copy size={12} /> Copy</>}
    </button>
  );
}

// Everything the designer needs to read before designing.
function Brief({ creative }) {
  const pillar = creative.contentPillar || {};
  const hashtags = (pillar.hashtags || []).map((t) => `#${t.replace(/^#/, '')}`);
  const refs = creative.uploads || [];
  const links = creative.referenceLinks || [];
  const by = creative.user?.name || creative.user?.fullname || creative.user?.email || 'SME';

  return (
    <div className="dcc-brief">
      <dl className="dcc-facts">
        <div><dt><CalendarDays size={13} /> Post date</dt><dd>{formatDate(creative.date)}</dd></div>
        {dueState({ ...creative, assignedDesigner: true }) && (
          <div><dt><Clock3 size={13} /> Delivery</dt><dd><DueDateBadge creative={{ ...creative, assignedDesigner: true }} chipOnly detail /></dd></div>
        )}
        <div><dt><UserRound size={13} /> Assigned by</dt><dd>{by}</dd></div>
        <div><dt><Clock3 size={13} /> Assigned on</dt><dd>{creative.assignedAt ? formatDate(creative.assignedAt) : 'Not specified'}</dd></div>
      </dl>

      <section className="dcc-section">
        <div className="dcc-section-head">
          <h5>Caption</h5>
          {pillar.caption && <CopyButton text={pillar.caption} />}
        </div>
        <p className="dcc-caption">{pillar.caption || 'No caption provided.'}</p>
      </section>

      {(hashtags.length > 0 || pillar.keywords?.length > 0) && (
        <section className="dcc-section">
          {hashtags.length > 0 && (
            <>
              <h5>Hashtags</h5>
              <div className="dcc-chips">{hashtags.map((t) => <span key={t}>{t}</span>)}</div>
            </>
          )}
          {pillar.keywords?.length > 0 && (
            <>
              <h5>Keywords</h5>
              <div className="dcc-chips plain">{pillar.keywords.map((w) => <span key={w}>{w}</span>)}</div>
            </>
          )}
        </section>
      )}

      {(refs.length > 0 || links.length > 0) && (
        <section className="dcc-section">
          <h5>References</h5>
          {refs.length > 0 && (
            <div className="dcc-refs">
              {refs.map((upload, i) => {
                const label = upload.originalName || `Reference ${i + 1}`;
                const kind = fileKind(upload);
                return (
                  <a key={`${upload.publicId || upload.url}-${i}`} className="dcc-ref" href={upload.url} target="_blank" rel="noopener noreferrer" title={label}>
                    <span className="dcc-ref-media">
                      {kind === 'image' && <img src={upload.url} alt="" loading="lazy" />}
                      {kind === 'video' && <video src={upload.url} muted preload="metadata" />}
                      {kind === 'file' && <FileText size={22} />}
                    </span>
                    <small>{label}</small>
                  </a>
                );
              })}
            </div>
          )}
          {links.length > 0 && (
            <div className="dcc-links">
              {links.map((link, i) => (
                <a href={link} target="_blank" rel="noopener noreferrer" key={`${link}-${i}`}><ExternalLink size={13} /> Reference link {i + 1}</a>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

// One badge (tile) in the grid.
function CreativeBadge({ creative, onOpen }) {
  const pillar = creative.contentPillar || {};
  const flow = workflowOf(creative);
  const platforms = pillar.platforms || [];
  return (
    <button type="button" className={`dfit-badge ${flow.key}`} onClick={onOpen} aria-label={`Open ${pillar.title || 'creative'}`}>
      <span className="dfit-badge-top">
        <span className="dfit-logo">{creative.company?.logo ? <img src={creative.company.logo} alt="" /> : <Building2 size={15} />}</span>
        <span className="dfit-badge-co">{creative.company?.name || 'Company'}</span>
        <span className={`des-status ${flow.badge}`}>{flow.label}</span>
      </span>
      <b className="dfit-badge-title">{pillar.title || 'Untitled Creative'}</b>
      {platforms.length > 0 && <span className="dfit-badge-plat">{platforms.map((p) => <i key={p}>{p}</i>)}</span>}
      <span className="dfit-badge-foot">
        <small><CalendarDays size={12} /> {formatDate(creative.date)}</small>
        <ChevronRight size={15} className="dfit-badge-go" aria-hidden="true" />
      </span>
      <span className="dfit-badge-due"><DueDateBadge creative={{ ...creative, assignedDesigner: true }} chipOnly /></span>
    </button>
  );
}

// The whole page for one creative: the brief on the left, the design delivery on the right,
// everything visible at once. Each column scrolls inside its own box, so the page stays one screen.
function FullDetail({ creative, onChange, onBack }) {
  const pillar = creative.contentPillar || {};
  const flow = workflowOf(creative);
  const step = nextStep(creative, flow);
  const platforms = pillar.platforms || [];

  return (
    <article className={`dfit-full ${flow.key}`}>
      <header className="dfit-full-head">
        <button type="button" className="dfit-back" onClick={onBack}><ArrowLeft size={16} /> All creatives</button>
        <span className="dfit-logo big">{creative.company?.logo ? <img src={creative.company.logo} alt="" /> : <Building2 size={18} />}</span>
        <div className="dfit-detail-title">
          <h3>{pillar.title || 'Untitled Creative'}</h3>
          <small>
            {creative.company?.name || 'Company'} · Post date {formatDate(creative.date)}
            {platforms.length > 0 && <> · {platforms.join(', ')}</>}
          </small>
        </div>
        <div className="dfit-detail-badges">
          <DueDateBadge creative={{ ...creative, assignedDesigner: true }} chipOnly />
          <span className={`des-status ${flow.badge}`}>{flow.label}</span>
        </div>
      </header>

      <div className={`dcc-next dfit-next ${step.tone}`} role="status">
        <ArrowRight size={14} aria-hidden="true" />
        <span><b>Next step:</b> {step.text}</span>
      </div>

      {creative.reviewNote && (
        <div className="des-review-note dfit-note">
          <AlertCircle size={15} />
          <span>{creative.reviewNote}</span>
        </div>
      )}

      <div className="dfit-cols">
        <section className="dfit-col" aria-label="The brief">
          <h4 className="dfit-col-title">The brief</h4>
          <div className="dfit-col-scroll"><Brief creative={creative} /></div>
        </section>
        <section className="dfit-col" aria-label="My design">
          <h4 className="dfit-col-title">My design</h4>
          <div className="dfit-col-scroll"><DesignUpload creative={creative} onChange={onChange} /></div>
        </section>
      </div>
    </article>
  );
}

const STATS = [
  { key: 'redo', label: 'Redo requested', icon: AlertCircle, tone: 'rejected' },
  { key: 'todo', label: 'To do', icon: Clock3, tone: 'pending' },
  { key: 'review', label: 'Waiting for review', icon: Hourglass, tone: 'total' },
  { key: 'approved', label: 'Approved', icon: CheckCircle2, tone: 'approved' }
];

const DesDashboard = () => {
  const [creatives, setCreatives] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [showApproved, setShowApproved] = useState(false);
  const [openId, setOpenId] = useState('');
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = searchParams.get('filter');
  const activeStatus = ['all', 'todo', 'redo', 'review', 'approved'].includes(requested) ? requested : 'all';
  const setActiveStatus = (value) => setSearchParams(value === 'all' ? {} : { filter: value }, { replace: true });

  const fetchCreatives = async (refresh = false) => {
    try {
      setError('');
      if (refresh) setRefreshing(true);
      else setLoading(true);
      const response = await api.get('/des/creatives');
      setCreatives(response.data?.creatives || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load assigned creatives');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };
  useEffect(() => { fetchCreatives(); }, []);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return creatives
      .filter((creative) => {
        const companyName = creative.company?.name || '';
        const title = creative.contentPillar?.title || '';
        const platforms = creative.contentPillar?.platforms || [];
        const matchesStatus = activeStatus === 'all' || workflowOf(creative).key === activeStatus;
        const matchesSearch = !query
          || title.toLowerCase().includes(query)
          || companyName.toLowerCase().includes(query)
          || platforms.some((platform) => platform.toLowerCase().includes(query));
        return matchesStatus && matchesSearch;
      })
      .sort(byPriority);
  }, [creatives, activeStatus, search]);

  const counts = useMemo(() => countByWorkflow(creatives), [creatives]);
  const needsAction = counts.redo + counts.todo;
  const canFoldApproved = activeStatus === 'all' && !search.trim();

  const groups = STAGES.map((stage) => {
    const list = filtered.filter((c) => workflowOf(c).key === stage.key);
    const folded = stage.key === 'approved' && canFoldApproved && !showApproved;
    return { stage, list, folded };
  }).filter((g) => g.list.length > 0);

  const opened = openId ? creatives.find((c) => c._id === openId) : null;
  const updateOutput = (id) => (designOutput) => setCreatives((prev) => prev.map((c) => (c._id === id ? { ...c, designOutput } : c)));

  if (loading) {
    return (
      <div className="des-loading">
        <LoaderCircle className="des-spinner" size={35} />
        <p>Loading assigned creatives...</p>
      </div>
    );
  }

  // one creative open: it takes the whole page
  if (opened) {
    return (
      <div className="dashboard-content dash-glass des-fit">
        <FullDetail key={opened._id} creative={opened} onChange={updateOutput(opened._id)} onBack={() => setOpenId('')} />
      </div>
    );
  }

  return (
    <div className="dashboard-content dash-glass des-fit">
      <div className="dfit-top">
        <div className="dfit-title">
          <span className="page-label">DESIGN WORKSPACE</span>
          <h1>My Creatives</h1>
          <p>
            {creatives.length === 0
              ? 'Everything assigned to you will show up here.'
              : needsAction > 0
                ? `${needsAction} creative${needsAction === 1 ? '' : 's'} need${needsAction === 1 ? 's' : ''} your work. Redo requests come first. Click one to open it.`
                : 'You are all caught up. Nothing needs your work right now.'}
          </p>
        </div>
        <div className="dfit-stats">
          {STATS.map(({ key, label, icon: Icon, tone }) => (
            <button
              type="button"
              key={key}
              className={`dfit-stat ${activeStatus === key ? 'selected' : ''}`}
              onClick={() => setActiveStatus(activeStatus === key ? 'all' : key)}
              aria-pressed={activeStatus === key}
            >
              <span className={`des-stat-icon ${tone}`}><Icon size={15} /></span>
              <span className="dfit-stat-text"><small>{label}</small><b>{counts[key]}</b></span>
            </button>
          ))}
        </div>
        <div className="dfit-tools">
          <div className="des-search">
            <Search size={16} />
            <input type="text" placeholder="Search company, creative or platform..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <button className="des-refresh" onClick={() => fetchCreatives(true)} disabled={refreshing}>
            <RefreshCw size={15} className={refreshing ? 'des-spin' : ''} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="des-error">
          <AlertCircle size={18} />
          <span>{error}</span>
          <button onClick={() => fetchCreatives()}>Retry</button>
        </div>
      )}

      {!error && filtered.length === 0 ? (
        <div className="des-empty dfit-empty">
          <div className="des-empty-icon"><Palette size={35} /></div>
          <h3>{creatives.length === 0 ? 'No Creatives Assigned' : 'No Matching Creatives'}</h3>
          <p>
            {creatives.length === 0
              ? 'Your assigned creatives will appear here once an SME assigns them to you.'
              : 'Try changing your search or the stage you picked.'}
          </p>
          {activeStatus !== 'all' && <button type="button" className="dcc-clear" onClick={() => setActiveStatus('all')}>Show all stages</button>}
        </div>
      ) : (
        <div className="dfit-badges-area">
          {groups.map(({ stage, list, folded }) => (
            <section className={`dfit-group ${stage.tone}`} key={stage.key} aria-label={stage.title}>
              {stage.key === 'approved' && canFoldApproved ? (
                <button type="button" className="dfit-group-head fold" onClick={() => setShowApproved((v) => !v)} aria-expanded={!folded}>
                  {folded ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                  <span>{stage.title}</span><i>{list.length}</i><em>{stage.hint}</em>
                </button>
              ) : (
                <div className="dfit-group-head"><span>{stage.title}</span><i>{list.length}</i><em>{stage.hint}</em></div>
              )}
              {!folded && (
                <div className="dfit-badge-grid">
                  {list.map((creative) => (
                    <CreativeBadge key={creative._id} creative={creative} onOpen={() => setOpenId(creative._id)} />
                  ))}
                </div>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
};
export default DesDashboard;

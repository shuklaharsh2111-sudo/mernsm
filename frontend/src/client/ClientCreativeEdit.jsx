import { useState } from 'react';
import { Plus, X, Save } from 'lucide-react';
import api from '../api';
import TagInput from '../components/TagInput';
import { errMsg } from '../sopUtils';

const MAX_LINKS = 5;
const LINK_RE = /^https?:\/\/\S+\.\S+$/i;

// Edit view of a final creative: ONLY its written details (caption, hashtags, keywords, reference links).
export default function ClientCreativeEdit({ creative, onCancel, onSaved }) {
  const [caption, setCaption] = useState(creative.contentPillar.caption || '');
  const [hashtags, setHashtags] = useState(creative.contentPillar.hashtags || []);
  const [keywords, setKeywords] = useState(creative.contentPillar.keywords || []);
  const [links, setLinks] = useState((creative.referenceLinks || []).length ? creative.referenceLinks : []);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const setLink = (i, v) => setLinks((l) => l.map((x, n) => (n === i ? v : x)));
  const badLink = (l) => l.trim() && !LINK_RE.test(l.trim());

  const save = async () => {
    if (saving) return;
    const cleanLinks = links.map((l) => l.trim()).filter(Boolean);
    if (cleanLinks.some((l) => !LINK_RE.test(l))) return setError('Links must start with http:// or https://');
    setSaving(true);
    setError('');
    try {
      const { data } = await api.patch(`/client/creatives/${creative.id}/details`, { caption, hashtags, keywords, referenceLinks: cleanLinks });
      onSaved(data);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="modal-body cce-body">
        <label className="x-field">
          <span>Caption <small className="creative-opt">({caption.length}/2200)</small></span>
          <textarea rows={6} value={caption} maxLength={2200} placeholder="Write the caption for the post" onChange={(e) => setCaption(e.target.value)} />
        </label>

        <div className="x-field">
          <span>Hashtags <small className="creative-opt">(press Enter or space to add)</small></span>
          <TagInput value={hashtags} onChange={setHashtags} prefix="#" max={30} placeholder="#launch #newarrival" ariaLabel="Hashtags" />
        </div>

        <div className="x-field">
          <span>Keywords <small className="creative-opt">(press Enter or comma to add)</small></span>
          <TagInput value={keywords} onChange={setKeywords} max={20} placeholder="e.g. summer sale" ariaLabel="Keywords" />
        </div>

        <div className="x-field">
          <span className="creative-links-head">
            Reference links <small className="creative-opt">(optional · up to {MAX_LINKS})</small>
            <button type="button" className="attendee-add" title="Add link" aria-label="Add link" disabled={links.length >= MAX_LINKS} onClick={() => setLinks((l) => [...l, ''])}><Plus size={16} /></button>
          </span>
          {links.map((l, i) => (
            <div key={i} className="creative-link-row">
              <input type="url" className={badLink(l) ? 'invalid' : ''} value={l} maxLength={500} placeholder="https://…" aria-label={`Reference link ${i + 1}`} onChange={(e) => setLink(i, e.target.value)} />
              <button type="button" className="attendee-remove" aria-label={`Remove link ${i + 1}`} onClick={() => setLinks((x) => x.filter((_, n) => n !== i))}><X size={14} /></button>
              {badLink(l) && <small className="field-error">Start with http:// or https://</small>}
            </div>
          ))}
        </div>

        {error && <p className="error-message" role="alert">{error}</p>}
      </div>

      <div className="modal-foot">
        <button type="button" className="btn-ghost" disabled={saving} onClick={onCancel}>Cancel</button>
        <button type="button" className="btn-primary cce-save" disabled={saving} onClick={save}><Save size={14} /> {saving ? 'Saving…' : 'Save changes'}</button>
      </div>
    </>
  );
}

// Compares a candidate (position + skills) with the base skills HR saved for roles.
import RoleSkill from './RoleSkill.js';
import Candidate from './Candidate.js';

const SENIORITY = new Set(['senior', 'junior', 'sr', 'jr', 'lead', 'head', 'intern', 'trainee', 'fresher', 'executive', 'associate', 'assistant', 'manager', 'freelance', 'freelancer', 'full', 'time', 'part']);
const stem = (w) => (w.length > 5 ? w.replace(/(ers|er|ors|or|ing|s)$/, '') : w);
const roleTokens = (s) =>
  String(s || '').toLowerCase().replace(/[^a-z0-9+#\s]/g, ' ').split(/\s+/)
    .filter((w) => w && !SENIORITY.has(w)).map(stem);

// How close is a candidate's position to a saved role? 0 = unrelated, 100 = same
const roleScore = (position, role) => {
  const a = roleTokens(position);
  const b = roleTokens(role);
  if (!a.length || !b.length) return 0;
  const A = a.join(' ');
  const B = b.join(' ');
  if (A === B) return 100;
  if (A.includes(B) || B.includes(A)) return 85;
  const common = a.filter((w) => b.includes(w)).length;
  const jaccard = common / new Set([...a, ...b]).size;
  return jaccard >= 0.5 ? Math.round(jaccard * 70) : 0;
};

export const findRole = (roles, position) => {
  let best = null;
  let bestScore = 0;
  roles.forEach((r) => {
    const s = roleScore(position, r.role);
    if (s > bestScore) { best = r; bestScore = s; }
  });
  return best;
};

// "Adobe Photoshop" = "Photoshop", "Node.js" = "NodeJS" = "Node", "JS" = "JavaScript", "HTML5" = "HTML"
const ALIAS = { js: 'javascript', ts: 'typescript', nodejs: 'node', reactjs: 'react', vuejs: 'vue', nextjs: 'next', expressjs: 'express', angularjs: 'angular' };
const wordsOf = (s) => {
  const t = String(s || '').toLowerCase().trim()
    .replace(/^(?:adobe|ms|microsoft|google)\s+/, '')
    .replace(/\.js\b/g, '');
  return t.split(/[^a-z0-9+#]+/).filter(Boolean)
    .map((w) => ALIAS[w] || w)
    .map((w) => w.replace(/^([a-z]{3,})\d+$/, '$1'));      // html5 -> html, css3 -> css
};
const skillKey = (s) => {
  const words = wordsOf(s);
  return { words, key: words.join('') };
};
// Two skills are the same when they are written alike, or one is the other plus extra words
// ("Premiere" ~ "Premiere Pro", "Analytics" ~ "Google Analytics"). "Java" is NOT "JavaScript".
const sameSkill = (a, b) => {
  if (!a.key || !b.key) return false;
  if (a.key === b.key) return true;
  const [short, long] = a.words.length <= b.words.length ? [a, b] : [b, a];
  return short.words.length > 0 && short.words.every((w) => long.words.includes(w));
};

export const splitSkills = (value) =>
  (Array.isArray(value) ? value : String(value || '').split(/[,;\n]/)).map((s) => String(s).trim()).filter(Boolean);

// Compare one candidate's skills with one role's base skills
const compareWithRole = (role, skillsText) => {
  const have = splitSkills(skillsText).map(skillKey);
  const matched = [];
  const missing = [];
  role.skills.forEach((req) => {
    const n = skillKey(req);
    (have.some((h) => sameSkill(h, n)) ? matched : missing).push(req);
  });
  const score = Math.round((matched.length / role.skills.length) * 100);
  const needed = role.minMatch ?? 60;
  return { role: role.role, score, needed, matched, missing, pass: score >= needed, autoShortlist: role.autoShortlist !== false };
};

// Base skills are shared by all HR users (the Base Skills page lists every role), so a resume is
// always compared with all saved roles - not only the ones the current user created.
// -> null when there is nothing to compare with, otherwise the result of the comparison
export const evaluateMatch = async (position, skillsText) => {
  const roles = await RoleSkill.find().lean();
  const role = findRole(roles, position);
  if (!role || !role.skills.length) return null;
  return compareWithRole(role, skillsText);
};

// Tick / untick "CV shortlisted" from a match result, unless HR has made that choice by hand.
// Works on a candidate document or a plain object.
export const applyShortlist = (c, m) => {
  if (c.shortlistLocked) return;
  if (m && m.pass && m.autoShortlist) {
    c.shortlisted = true;
    c.autoShortlisted = true;
  } else if (c.autoShortlisted) {
    c.shortlisted = false;
    c.autoShortlisted = false;
  }
};

// Re-compare every candidate after a role's base skills change, so the badges and the
// "CV shortlisted" tick always follow the current base skills. Candidates whose tick HR changed
// by hand are left alone.
export const refreshAllMatches = async () => {
  const roles = await RoleSkill.find().lean();
  const list = await Candidate.find()
    .select('position skills matchRole matchScore matchNeeded matchedSkills missingSkills shortlisted autoShortlisted shortlistLocked')
    .lean();
  const ops = [];
  list.forEach((c) => {
    const role = findRole(roles, c.position);
    const m = role && role.skills.length ? compareWithRole(role, c.skills) : null;
    const next = {
      matchRole: m ? m.role : '',
      matchScore: m ? m.score : null,
      matchNeeded: m ? m.needed : null,
      matchedSkills: m ? m.matched : [],
      missingSkills: m ? m.missing : [],
      shortlisted: !!c.shortlisted,
      autoShortlisted: !!c.autoShortlisted
    };
    const probe = { shortlisted: next.shortlisted, autoShortlisted: next.autoShortlisted, shortlistLocked: !!c.shortlistLocked };
    applyShortlist(probe, m);
    next.shortlisted = probe.shortlisted;
    next.autoShortlisted = probe.autoShortlisted;
    const same = next.matchRole === (c.matchRole || '') && next.matchScore === (c.matchScore ?? null) && next.matchNeeded === (c.matchNeeded ?? null)
      && next.missingSkills.join('|') === (c.missingSkills || []).join('|')
      && next.matchedSkills.join('|') === (c.matchedSkills || []).join('|')
      && next.shortlisted === !!c.shortlisted && next.autoShortlisted === !!c.autoShortlisted;
    if (!same) ops.push({ updateOne: { filter: { _id: c._id }, update: { $set: next } } });
  });
  if (ops.length) await Candidate.bulkWrite(ops);
  return ops.length;
};

import SavedItem from './SavedItem';

// A heading ("Today", or a company name) with its saved entries in one panel.
export default function SavedGroup({ group, byCompany }) {
  return (
    <section className="sv-group">
      <h2 className="sv-group-title">
        {group.label} <span>{group.items.length}</span>
      </h2>
      <div className="glass-panel sv-group-card">
        <ul className="sv-list">
          {group.items.map((h) => (
            <SavedItem key={h.key} entry={h} byCompany={byCompany} />
          ))}
        </ul>
      </div>
    </section>
  );
}

import { Search, X } from 'lucide-react';

// Styled search input with an icon and a clear button (used on the super admin people pages).
const SearchBox = ({ value, onChange, placeholder = 'Search…', label = 'Search' }) => (
  <div className="sa-search">
    <Search size={15} className="sa-search-icon" aria-hidden="true" />
    <input
      type="search"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => { if (e.key === 'Escape') onChange(''); }}
      placeholder={placeholder}
      aria-label={label}
      autoComplete="off"
    />
    {value && (
      <button type="button" className="sa-search-clear" aria-label="Clear search" onClick={() => onChange('')}>
        <X size={13} />
      </button>
    )}
  </div>
);

export default SearchBox;

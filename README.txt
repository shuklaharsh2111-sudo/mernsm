Unzip into your project root (the folder that contains "frontend" and "backend").
Frontend only - the backend is NOT touched. Then run: npm run build

REPLACES
frontend/src/sme/SmeSaved.jsx               now a small container: loads data, holds filters, builds groups
                                            (the SMI "Saved" page uses this same component, so it gets the
                                            new layout too - SmiSaved.jsx needs no change)

NEW FILES
frontend/src/sme/saved/savedUtils.js        filter / sort / group / stats / CSV helpers (plain functions)
frontend/src/sme/saved/SavedFilters.jsx     type tabs + search, company, range, sort, grouping, clear, export
frontend/src/sme/saved/SavedGroup.jsx       one heading ("Today" or a company) + its entries
frontend/src/sme/saved/SavedItem.jsx        one saved SOP, long text collapses with "Show more"
frontend/src/styles/smesaved.css            styling (new "sv-" prefix, won't clash with other CSS)

WHAT CHANGED FOR THE USER
- Summary strip: total saved, last 7 days, this month, companies.
- Entries are grouped under "Today / Yesterday / Fri, 27 Nov 2026" (or by company, switchable).
- New filters: company and time range (all time / last 7 days / this month), sort newest or oldest.
- Type tab counts now follow the other filters, so each count is what you get by clicking that tab.
- Compact rows instead of big cards; long SOP text is clamped to 3 lines with "Show more".
- Export CSV of whatever is currently shown (opens cleanly in Excel).

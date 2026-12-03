Unzip into your project root (the folder that contains "frontend" and "backend").
Frontend only - the backend is NOT touched. Then run: npm run build

REPLACES
frontend/src/sme/SmeRecords.jsx            now a small container: loads data, holds filters + selection

NEW FILES
frontend/src/sme/records/recordsUtils.js   filter / sort / group helpers (plain functions, no React)
frontend/src/sme/records/RecordFilters.jsx search + company + month + sort + clear
frontend/src/sme/records/RecordList.jsx    compact list grouped by month (or by company)
frontend/src/sme/records/RecordDetail.jsx  header + "Minutes" and "Recording & summary" tabs
frontend/src/styles/smerecords.css         layout and styling for the above

WHAT CHANGED FOR THE USER
- Summary strip: approved records, companies, held this month, with recording.
- Filters: company, month, sort (newest / oldest / company A-Z). Search now also looks at attendee names
  and points discussed, not just subject and company.
- Two-column layout: grouped list on the left, the selected record on the right. No more endless scroll
  of fully expanded cards. On phones: list first, tap a record, "All records" button goes back.
- Minutes and Grain recording are separate tabs (the Recording tab only shows if there is one).
- Records are now ordered by meeting date (before: by approval time).

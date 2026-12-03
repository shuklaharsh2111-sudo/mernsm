Unzip into your project root (the folder that contains "frontend" and "backend").
It replaces these 2 files. Backend is NOT touched. Then run: npm run build

frontend/src/App.jsx    every page is now lazy-loaded (React.lazy + Suspense), so each role only
                        downloads the code for the pages it opens. Sidebar/topbar stay on screen while a
                        page loads. Added a small error boundary: if a new deploy removes an old file while
                        a tab is open, the page reloads itself once (or shows a Reload button).
                        Stays eager (needed on first paint): Login, Sidebar, Topbar, MiniPlayer, providers.
frontend/src/Login.jsx  the three.js ribbons background loads AFTER the login form is shown, so the form
                        appears much faster.

After building, test: login page, one page per role, and refresh on a deep link (e.g. /sme/calendar).
Watch for pages whose styling looks different - see note in chat about CSS order.

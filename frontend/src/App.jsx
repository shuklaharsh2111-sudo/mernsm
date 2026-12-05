import { Component, lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './AuthContext';
import { ConfirmProvider } from './ConfirmContext';
import Login from './Login';
import BannedScreen from './BannedScreen';
import Sidebar from './Sidebar';
import Topbar from './Topbar';
import SuperRoute from './superadmin/SuperRoute';
// ON HOLD (device tracking): import AdminDevices from './admin/AdminDevices';
// ON HOLD (device tracking): import DeviceTracker from './DeviceTracker';
import { MusicProvider } from './music/MusicContext';
import MiniPlayer from './music/MiniPlayer';
import { NotificationProvider } from './notifications/NotificationContext';
import { ThemeProvider } from './theme/ThemeContext';
const AdminDashboard = lazy(() => import('./admin/AdminDashboard'));
const AdminUsers = lazy(() => import('./admin/AdminUsers'));
const SuperOverview = lazy(() => import('./superadmin/SuperOverview'));
const CreateAdmin = lazy(() => import('./superadmin/CreateAdmin'));
const ManageAdmins = lazy(() => import('./superadmin/ManageAdmins'));
const ManageDepartment = lazy(() => import('./superadmin/ManageDepartment'));
const PendingCreatives = lazy(() => import('./superadmin/PendingCreatives'));
const BannedAccounts = lazy(() => import('./superadmin/BannedAccounts'));
const CompanyOverview = lazy(() => import('./superadmin/CompanyOverview'));
const EmployeeOverview = lazy(() => import('./superadmin/EmployeeOverview'));
const OnlineActivity = lazy(() => import('./superadmin/OnlineActivity'));
const AttendanceSettings = lazy(() => import('./superadmin/AttendanceSettings'));
const AdminCompanies = lazy(() => import('./admin/AdminCompanies'));
const AdminMeetings = lazy(() => import('./admin/AdminMeetings'));
const AdminCreatives = lazy(() => import('./admin/AdminCreatives'));
const AdminAttendance = lazy(() => import('./admin/AdminAttendance'));
const AdminCalendar = lazy(() => import('./admin/AdminCalendar'));
const WorkflowBuilder = lazy(() => import('./admin/WorkflowBuilder'));
const RmDashboard = lazy(() => import('./rm/RmDashboard'));
const RmTeam = lazy(() => import('./rm/RmTeam'));
const SmeDashboard = lazy(() => import('./sme/SmeDashboard'));
const SmeSaved = lazy(() => import('./sme/SmeSaved'));
const SmeRecords = lazy(() => import('./sme/SmeRecords'));
const SmeCalendar = lazy(() => import('./sme/SmeCalendar'));
const Invoices = lazy(() => import('./components/Invoice'));
const SmePendingCreatives = lazy(() => import('./sme/SmePendingCreatives'));
const SmeSettings = lazy(() => import('./sme/SmeSettings'));
const ProfileSettings = lazy(() => import('./settings/ProfileSettings'));
const SmeAnalytics = lazy(() => import('./sme/SmeAnalytics'));
const SmeMonthlyReports = lazy(() => import('./sme/SmeMonthlyReports'));
const DesDashboard = lazy(() => import('./des/desdashboard'));
const SmiDashboard = lazy(() => import('./smi/SmiDashboard'));
const SmiSaved = lazy(() => import('./smi/SmiSaved'));
const DesHome = lazy(() => import('./des/desHome'));
const DesMonthlyReports = lazy(() => import('./des/desMonthlyReports'));
const DesCalendar = lazy(() => import('./des/DesCalendar'));
const HrEmployees = lazy(() => import('./hr/HrEmployees'));
const HrOnline = lazy(() => import('./hr/HrOnline'));
const HrAttendance = lazy(() => import('./hr/HrAttendance'));
const HrRecruitment = lazy(() => import('./hr/HrRecruitment'));
const HrDashboard = lazy(() => import('./hr/HrDashboard'));
const AdminOnline = lazy(() => import('./admin/AdminOnline'));
const FinanceDashboard = lazy(() => import('./finance/FinanceDashboard'));
const FinanceExpenses = lazy(() => import('./finance/FinanceExpenses'));
const FinanceReports = lazy(() => import('./finance/FinanceReports'));
const HrBaseSkills = lazy(() => import('./hr/HrBaseSkills'));
const InfluencerPage = lazy(() => import('./components/InfluencerPage'));
const SuggestionsPage = lazy(() => import('./components/SuggestionsPage'));
const PlaylistPage = lazy(() => import('./music/PlaylistPage'));
const AskAI = lazy(() => import('./components/AskAI'));
const ClientDashboard = lazy(() => import('./client/ClientDashboard'));
const ClientCalendar = lazy(() => import('./client/ClientCalendar'));
const ClientForms = lazy(() => import('./client/ClientForms'));
const CompanyForms = lazy(() => import('./components/CompanyForms'));
const Chat = lazy(() => import('./chat/Chat'));
const AnnouncementManager = lazy(() => import('./admin/AnnouncementManager'));
const AnnouncementFeed = lazy(() => import('./components/AnnouncementFeed'));
// Shown inside the page area while a page's code downloads (sidebar + topbar stay on screen).
const PageLoader = () => (
  <div role="status" aria-live="polite" style={{ minHeight: '40vh', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, fontWeight: 600, opacity: 0.7 }}>
    Loading...
  </div>
);
// If a page's code can't be downloaded (usually because a new version was deployed while the tab was open),
// reload once to pick up the new files; if it happens again show a button instead of looping.
const isChunkError = (e) => /dynamically imported module|Importing a module script failed|Loading chunk|error loading dynamically/i.test(String(e?.message || e));
class PageErrorBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error) {
    if (!isChunkError(error)) { console.error(error); return; }
    try {
      const last = Number(sessionStorage.getItem('chunkReloadAt') || 0);
      if (Date.now() - last > 30000) {
        sessionStorage.setItem('chunkReloadAt', String(Date.now()));
        window.location.reload();
      }
    } catch { /* storage blocked: the button below still works */ }
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" style={{ minHeight: '40vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, textAlign: 'center', padding: 24 }}>
        <strong>{isChunkError(this.state.error) ? 'A new version is available.' : 'Something went wrong on this page.'}</strong>
        <button type="button" onClick={() => window.location.reload()}>Reload</button>
      </div>
    );
  }
}
// key={pathname} resets the boundary when the user moves to another page.
const PageOutlet = () => {
  const { pathname } = useLocation();
  return (
    <PageErrorBoundary key={pathname}>
      <Suspense fallback={<PageLoader />}>
        <Outlet />
      </Suspense>
    </PageErrorBoundary>
  );
};
const getDashboardPath = (role) => {
  if (role === 'admin') return '/admin';
  if (role === 'operation_manager') return '/om';
  if (role === 'reporting_manager') return '/rm';
  if (role === 'sme') return '/sme';
  if (role === 'des') return '/des';
  if (role === 'smi') return '/smi';
  if (role === 'hr') return '/hr';
  if (role === 'finance') return '/finance';
  if (role === 'clients') return '/client';
  return '/login';
};
// A super admin has one dashboard (/superadmin); the normal admin dashboard is for everyone else.
const AdminHome = () => {
  const { user } = useAuth();
  return user?.isSuperAdmin ? <Navigate to="/superadmin" replace /> : <AdminDashboard />;
};
const ProtectedRoute = ({ role }) => {
  const { user, loading } = useAuth();
  if (loading) return <div className="loading-screen">Loading...</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== role) return <Navigate to={getDashboardPath(user.role)} replace />;
  return <Outlet />;
};
const ImpersonationBanner = () => {
  const { isImpersonating, impersonator, user, stopImpersonation } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  if (!isImpersonating) return null;
  const handleReturn = async () => {
    try {
      setBusy(true);
      await stopImpersonation();
      navigate('/superadmin', { replace: true });
    } catch (err) {
      window.alert(
        err.response?.data?.message ||
        err.message ||
        'Unable to return to Superadmin.'
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="impersonation-banner">
      <div className="impersonation-info">
        <strong>Viewing as {user?.name || 'Employee'}</strong>
        <span>
          You are currently using this employee's account.
          {impersonator?.name ? ` Original Superadmin: ${impersonator.name}` : ''}
        </span>
      </div>
      <button
        type="button"
        onClick={handleReturn}
        disabled={busy}
      >
        {busy ? 'Returning...' : '← Return to Superadmin'}
      </button>
    </div>
  );
};
const DashboardLayout = () => {
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem('sidebarCollapsed') === '1';
    } catch {
      return false;
    }
  });
  const toggleSidebar = () => setCollapsed((v) => {
    try {
      localStorage.setItem('sidebarCollapsed', v ? '0' : '1');
    } catch { }
    return !v;
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);
  return (
    <MusicProvider>
      <NotificationProvider>
        <div className={`app-shell ${collapsed ? 'collapsed' : ''}`}>
          <Sidebar collapsed={collapsed} onToggle={toggleSidebar} mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} />
          {mobileOpen && <div className="app-scrim" onClick={() => setMobileOpen(false)} />}
          <div className="app-main">
            <ImpersonationBanner />
            <Topbar onMenu={() => setMobileOpen(true)} />
            <main className="app-content">
              <PageOutlet />
            </main>
            <MiniPlayer />
            <Suspense fallback={null}><AskAI /></Suspense>
          </div>
        </div>
      </NotificationProvider>
    </MusicProvider>
  );
};
// Client companies get a lean shell: no music player and no AI assistant.
const ClientLayout = () => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);
  return (
    <NotificationProvider>
      <div className={`app-shell ${collapsed ? 'collapsed' : ''}`}>
        <Sidebar collapsed={collapsed} onToggle={() => setCollapsed((v) => !v)} mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} />
        {mobileOpen && <div className="app-scrim" onClick={() => setMobileOpen(false)} />}
        <div className="app-main">
          <ImpersonationBanner />
          <Topbar onMenu={() => setMobileOpen(true)} />
          <main className="app-content">
            <PageOutlet />
          </main>
        </div>
      </div>
    </NotificationProvider>
  );
};
const AppRoutes = () => {
  const { user, loading, banned } = useAuth();
  if (loading) return <div className="loading-screen">Loading...</div>;
  if (banned) return <BannedScreen />;
  const dashboardPath = getDashboardPath(user?.role);
  return (
    <Routes>
      {/* ON HOLD: <Route path="/track" element={<DeviceTracker />} /> */}
      <Route path="/login" element={user ? <Navigate to={dashboardPath} replace /> : <Login />} />
      <Route element={<ProtectedRoute role="admin" />}>
        <Route element={<DashboardLayout />}>
          <Route path="/admin" element={<AdminHome />} />
          <Route path="/admin/users" element={<AdminUsers mode="employees" />} />
          <Route element={<SuperRoute />}>
            <Route path="/superadmin" element={<SuperOverview />} />
            <Route path="/superadmin/create-admin" element={<CreateAdmin />} />
            <Route path="/superadmin/manage-admins" element={<ManageAdmins />} />
            <Route path="/superadmin/departments" element={<ManageDepartment />} />
            <Route path="/superadmin/companies" element={<CompanyOverview />} />
            <Route path="/superadmin/employees" element={<EmployeeOverview />} />
            <Route path="/superadmin/activity" element={<OnlineActivity />} />
            <Route path="/superadmin/attendance-settings" element={<AttendanceSettings />} />
            <Route path="/superadmin/pending-creatives" element={<PendingCreatives />} />
            <Route path="/superadmin/banned" element={<BannedAccounts />} />
            <Route path="/superadmin/announcements" element={<AnnouncementManager />} />
          </Route>
          <Route path="/admin/companies" element={<AdminCompanies />} />
          <Route path="/admin/meetings" element={<AdminMeetings />} />
          <Route path="/admin/invoices" element={<Invoices />} />
          <Route path="/admin/creatives" element={<AdminCreatives />} />
          <Route path="/admin/attendance" element={<AdminAttendance />} />
          <Route path="/admin/online" element={<AdminOnline />} />
          {/* ON HOLD: <Route path="/admin/devices" element={<AdminDevices />} /> */}
          <Route path="/admin/calendar" element={<AdminCalendar />} />
          <Route path="/admin/workflows" element={<WorkflowBuilder />} />
          <Route path="/admin/chat" element={<Chat />} />
          <Route path="/admin/playlist" element={<PlaylistPage workspace="ADMIN WORKSPACE" />} />
          <Route path="/admin/suggestions" element={<SuggestionsPage />} />
          <Route path="/admin/settings" element={<ProfileSettings workspace="ADMIN WORKSPACE" />} />
          <Route path="/admin/announcements" element={<AnnouncementManager />} />
        </Route>
      </Route>
      <Route element={<ProtectedRoute role="operation_manager" />}>
        <Route element={<DashboardLayout />}>
          <Route path="/om" element={<AdminDashboard base="/om" />} />
          <Route path="/om/meetings" element={<AdminMeetings label="OPERATION MANAGER" />} />
          <Route path="/om/invoices" element={<Invoices />} />
          <Route path="/om/creatives" element={<AdminCreatives label="OPERATION MANAGER" />} />
          <Route path="/om/attendance" element={<AdminAttendance label="OPERATION MANAGER" />} />
          {/* ON HOLD: <Route path="/om/devices" element={<AdminDevices canEdit={false} label="OPERATION MANAGER" />} /> */}
          <Route path="/om/calendar" element={<AdminCalendar />} />
          <Route path="/om/workflows" element={<WorkflowBuilder />} />
          <Route path="/om/chat" element={<Chat />} />
          <Route path="/om/playlist" element={<PlaylistPage workspace="OPERATION MANAGER WORKSPACE" />} />
          <Route path="/om/suggestions" element={<SuggestionsPage />} />
          <Route path="/om/settings" element={<ProfileSettings workspace="OPERATION MANAGER WORKSPACE" />} />
          <Route path="/om/announcements" element={<AnnouncementFeed />} />
        </Route>
      </Route>
      <Route element={<ProtectedRoute role="reporting_manager" />}>
        <Route element={<DashboardLayout />}>
          <Route path="/rm" element={<RmDashboard />} />
          <Route path="/rm/team" element={<RmTeam />} />
          <Route path="/rm/attendance" element={<AdminAttendance base="/rm" label="REPORTING MANAGER" />} />
          <Route path="/rm/creatives" element={<AdminCreatives base="/rm" label="REPORTING MANAGER" scopeText="your team’s SMEs" />} />
          <Route path="/rm/meetings" element={<AdminMeetings base="/rm" label="REPORTING MANAGER" scopeText="your team’s SMEs" />} />
          <Route path="/rm/chat" element={<Chat />} />
          <Route path="/rm/playlist" element={<PlaylistPage workspace="REPORTING MANAGER WORKSPACE" />} />
          <Route path="/rm/suggestions" element={<SuggestionsPage />} />
          <Route path="/rm/settings" element={<ProfileSettings workspace="REPORTING MANAGER WORKSPACE" />} />
          <Route path="/rm/announcements" element={<AnnouncementFeed />} />
        </Route>
      </Route>
      <Route element={<ProtectedRoute role="sme" />}>
        <Route element={<DashboardLayout />}>
          <Route path="/sme" element={<SmeDashboard />} />
          <Route path="/sme/calendar" element={<SmeCalendar />} />
          <Route path="/sme/companies" element={<CompanyForms workspace="SME WORKSPACE" />} />
          <Route path="/sme/saved" element={<SmeSaved />} />
          <Route path="/sme/records" element={<SmeRecords />} />
          <Route path="/sme/pending-creatives" element={<SmePendingCreatives />} />
          <Route path="/sme/chat" element={<Chat />} />
          <Route path="/sme/suggestions" element={<SuggestionsPage />} />
          <Route path="/sme/settings" element={<SmeSettings />} />
          <Route path="/sme/analytics" element={<SmeAnalytics />} />
          <Route path="/sme/monthly-reports" element={<SmeMonthlyReports />} />
          <Route path="/sme/influencers" element={<InfluencerPage role="sme" />} />
          <Route path="/sme/playlist" element={<PlaylistPage workspace="SME WORKSPACE" />} />
          <Route path="/sme/announcements" element={<AnnouncementFeed />} />
        </Route>
      </Route>
      <Route element={<ProtectedRoute role="des" />}>
        <Route element={<DashboardLayout />}>
          <Route path="/des" element={<DesHome />} />
          <Route path="/des/creatives" element={<DesDashboard />} />
          <Route path="/des/calendar" element={<DesCalendar />} />
          <Route path="/des/monthly-reports" element={<DesMonthlyReports />} />
          <Route path="/des/chat" element={<Chat />} />
          <Route path="/des/playlist" element={<PlaylistPage workspace="DESIGNER WORKSPACE" />} />
          <Route path="/des/suggestions" element={<SuggestionsPage />} />
          <Route path="/des/settings" element={<ProfileSettings workspace="DESIGNER WORKSPACE" />} />
          <Route path="/des/announcements" element={<AnnouncementFeed />} />
        </Route>
      </Route>
      <Route element={<ProtectedRoute role="smi" />}>
        <Route element={<DashboardLayout />}>
          <Route path="/smi" element={<SmiDashboard />} />
          <Route path="/smi/saved" element={<SmiSaved />} />
          <Route path="/smi/companies" element={<CompanyForms workspace="SMI WORKSPACE" />} />
          <Route path="/smi/influencers" element={<InfluencerPage role="smi" />} />
          <Route path="/smi/chat" element={<Chat />} />
          <Route path="/smi/playlist" element={<PlaylistPage workspace="SMI WORKSPACE" />} />
          <Route path="/smi/suggestions" element={<SuggestionsPage />} />
          <Route path="/smi/settings" element={<ProfileSettings workspace="SMI WORKSPACE" />} />
          <Route path="/smi/announcements" element={<AnnouncementFeed />} />
        </Route>
      </Route>
      <Route element={<ProtectedRoute role="hr" />}>
        <Route element={<DashboardLayout />}>
          <Route path="/hr" element={<HrDashboard />} />
          <Route path="/hr/recruitment" element={<HrRecruitment />} />
          <Route path="/hr/base-skills" element={<HrBaseSkills />} />
          <Route path="/hr/employees" element={<HrEmployees />} />
          <Route path="/hr/online" element={<HrOnline />} />
          <Route path="/hr/attendance" element={<HrAttendance />} />
          <Route path="/hr/chat" element={<Chat />} />
          <Route path="/hr/playlist" element={<PlaylistPage workspace="HR WORKSPACE" />} />
          <Route path="/hr/suggestions" element={<SuggestionsPage />} />
          <Route path="/hr/settings" element={<ProfileSettings workspace="HR WORKSPACE" />} />
          <Route path="/hr/announcements" element={<AnnouncementFeed />} />
        </Route>
      </Route>
      <Route element={<ProtectedRoute role="finance" />}>
        <Route element={<DashboardLayout />}>
          <Route path="/finance" element={<FinanceDashboard />} />
          <Route path="/finance/invoices" element={<Invoices />} />
          <Route path="/finance/expenses" element={<FinanceExpenses />} />
          <Route path="/finance/reports" element={<FinanceReports />} />
          <Route path="/finance/chat" element={<Chat />} />
          <Route path="/finance/playlist" element={<PlaylistPage workspace="FINANCE WORKSPACE" />} />
          <Route path="/finance/suggestions" element={<SuggestionsPage />} />
          <Route path="/finance/settings" element={<ProfileSettings workspace="FINANCE WORKSPACE" />} />
          <Route path="/finance/announcements" element={<AnnouncementFeed />} />
        </Route>
      </Route>
      <Route element={<ProtectedRoute role="clients" />}>
        <Route element={<ClientLayout />}>
          <Route path="/client" element={<ClientDashboard />} />
          <Route path="/client/calendar" element={<ClientCalendar />} />
          <Route path="/client/forms" element={<ClientForms />} />
          <Route path="/client/suggestions" element={<SuggestionsPage />} />
          <Route path="/client/settings" element={<ProfileSettings workspace="CLIENT WORKSPACE" />} />
        </Route>
      </Route>
      <Route path="/" element={<Navigate to={dashboardPath} replace />} />
      <Route path="*" element={<Navigate to={dashboardPath} replace />} />
    </Routes>
  );
};
const App = () => (
  <BrowserRouter>
    <AuthProvider>
      <ThemeProvider>
        <ConfirmProvider>
          <AppRoutes />
        </ConfirmProvider>
      </ThemeProvider>
    </AuthProvider>
  </BrowserRouter>
);
export default App;

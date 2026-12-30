import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { useAuth } from './store/AppContext';
import AppLayout from './layouts/AppLayout';
import { Spinner } from './components/ui';
import { ROLE_HOME } from './utils/format';
import { ForceChangePassword, ForgotPasswordPage, LoginPage, ResetPasswordPage } from './pages/auth/AuthPages';

import SuperDashboard from './pages/admin/SuperDashboard';
import AdminDashboard from './pages/admin/AdminDashboard';
import AdminManagement from './pages/admin/AdminManagement';
import StaffManagement from './pages/admin/StaffManagement';
import CreateStaff from './pages/admin/CreateStaff';
import StaffDetail from './pages/admin/StaffDetail';
import AttendanceMonitor from './pages/admin/AttendanceMonitor';
import { TasksMonitor, WeeklyGoalsMonitor, DailyReportsMonitor, WeeklyReportsMonitor } from './pages/admin/Monitors';
import Analytics from './pages/admin/Analytics';
import { AuditLogs, LoginHistory } from './pages/admin/AuditPages';
import SystemSettings from './pages/admin/SystemSettings';
import Schedule from './pages/admin/Schedule';
import Salary from './pages/admin/Salary';
import MySalary from './pages/staff/MySalary';
import Announcements from './pages/shared/Announcements';

import StaffDashboard from './pages/staff/StaffDashboard';
import MyAttendance from './pages/staff/MyAttendance';
import DailyGoals from './pages/staff/DailyGoals';
import WeeklyGoals from './pages/staff/WeeklyGoals';
import DailyReport from './pages/staff/DailyReport';
import WeeklySummary from './pages/staff/WeeklySummary';
import Profile from './pages/staff/Profile';

const FullPage = () => <div className="flex h-screen items-center justify-center"><Spinner className="h-6 w-6" /></div>;

function Protected() {
  const { user, loading } = useAuth();
  if (loading) return <FullPage />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.mustChangePassword) return <ForceChangePassword />;
  return <AppLayout />;
}

function RequireRole({ role }) {
  const { user } = useAuth();
  return user.role === role ? <Outlet /> : <Navigate to={ROLE_HOME[user.role]} replace />;
}

const Home = () => {
  const { user, loading } = useAuth();
  if (loading) return <FullPage />;
  return <Navigate to={user ? ROLE_HOME[user.role] : '/login'} replace />;
};

/** Monitoring pages shared by Admin (own staff) and Super Admin (everyone). The API enforces the scope. */
const monitoring = (
  <>
    <Route path="attendance" element={<AttendanceMonitor />} />
    <Route path="tasks" element={<TasksMonitor />} />
    <Route path="weekly-goals" element={<WeeklyGoalsMonitor />} />
    <Route path="daily-reports" element={<DailyReportsMonitor />} />
    <Route path="weekly-reports" element={<WeeklyReportsMonitor />} />
    <Route path="analytics" element={<Analytics />} />
    <Route path="salary" element={<Salary />} />
    <Route path="announcements" element={<Announcements />} />
    <Route path="logins" element={<LoginHistory />} />
    <Route path="staff" element={<StaffManagement />} />
    <Route path="staff/:id" element={<StaffDetail />} />
  </>
);

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password/:token" element={<ResetPasswordPage />} />
      <Route path="/" element={<Home />} />

      <Route element={<Protected />}>
        <Route path="/super" element={<RequireRole role="super_admin" />}>
          <Route index element={<SuperDashboard />} />
          <Route path="admins" element={<AdminManagement />} />
          <Route path="audit" element={<AuditLogs />} />
          <Route path="settings" element={<SystemSettings />} />
          {monitoring}
        </Route>

        <Route path="/admin" element={<RequireRole role="admin" />}>
          <Route index element={<AdminDashboard />} />
          <Route path="staff/new" element={<CreateStaff />} />
          <Route path="schedule" element={<Schedule />} />
          {monitoring}
        </Route>

        <Route path="/staff" element={<RequireRole role="staff" />}>
          <Route index element={<StaffDashboard />} />
          <Route path="attendance" element={<MyAttendance />} />
          <Route path="goals" element={<DailyGoals />} />
          <Route path="weekly-goals" element={<WeeklyGoals />} />
          <Route path="daily-report" element={<DailyReport />} />
          <Route path="weekly-summary" element={<WeeklySummary />} />
          <Route path="announcements" element={<Announcements />} />
          <Route path="salary" element={<MySalary />} />
          <Route path="profile" element={<Profile />} />
        </Route>
      </Route>
      <Route path="*" element={<Home />} />
    </Routes>
  );
}

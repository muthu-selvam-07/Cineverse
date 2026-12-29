import { lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';

const OwnerAdminLayout = lazy(() =>
  import('../layouts/OwnerAdminLayout').then((m) => ({ default: m.OwnerAdminLayout }))
);
const OwnerAdminLoginPage = lazy(() =>
  import('../pages/admin/OwnerAdminLoginPage').then((m) => ({ default: m.OwnerAdminLoginPage }))
);
const OwnerAdminResetPasswordPage = lazy(() =>
  import('../pages/admin/OwnerAdminResetPasswordPage').then((m) => ({ default: m.OwnerAdminResetPasswordPage }))
);
const OwnerAdminOverviewPage = lazy(() =>
  import('../pages/admin/OwnerAdminOverviewPage').then((m) => ({ default: m.OwnerAdminOverviewPage }))
);
const OwnerAdminUsersPage = lazy(() =>
  import('../pages/admin/OwnerAdminUsersPage').then((m) => ({ default: m.OwnerAdminUsersPage }))
);
const OwnerAdminFilmsPage = lazy(() =>
  import('../pages/admin/OwnerAdminFilmsPage').then((m) => ({ default: m.OwnerAdminFilmsPage }))
);
const OwnerAdminReportsPage = lazy(() =>
  import('../pages/admin/OwnerAdminReportsPage').then((m) => ({ default: m.OwnerAdminReportsPage }))
);
const OwnerAdminAnalyticsPage = lazy(() =>
  import('../pages/admin/OwnerAdminAnalyticsPage').then((m) => ({ default: m.OwnerAdminAnalyticsPage }))
);
const OwnerAdminSettingsPage = lazy(() =>
  import('../pages/admin/OwnerAdminSettingsPage').then((m) => ({ default: m.OwnerAdminSettingsPage }))
);

export function AppRoutes() {
  return (
    <Routes>
      {/* ISOLATED OWNER ADMIN DEPLOYMENT (admin.cineverse.com) */}
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/login" element={<OwnerAdminLoginPage />} />
      <Route path="/reset-password" element={<OwnerAdminResetPasswordPage />} />
      <Route element={<OwnerAdminLayout />}>
        <Route path="/dashboard" element={<OwnerAdminOverviewPage />} />
        <Route path="/users" element={<OwnerAdminUsersPage />} />
        <Route path="/films" element={<OwnerAdminFilmsPage />} />
        <Route path="/reports" element={<OwnerAdminReportsPage />} />
        <Route path="/analytics" element={<OwnerAdminAnalyticsPage />} />
        <Route path="/settings" element={<OwnerAdminSettingsPage />} />
      </Route>
      <Route path="/owner-control/*" element={<Navigate to="/login" replace />} />
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}

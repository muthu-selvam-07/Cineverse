import { lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';

// Local development combined router: includes Viewer, Creator, and /owner-control/*
const ViewerLayout = lazy(() =>
  import('../layouts/ViewerLayout').then((m) => ({ default: m.ViewerLayout }))
);
const HomePage = lazy(() =>
  import('../pages/viewer/HomePage').then((m) => ({ default: m.HomePage }))
);
const ExplorePage = lazy(() =>
  import('../pages/viewer/ExplorePage').then((m) => ({ default: m.ExplorePage }))
);
const CollectionPage = lazy(() =>
  import('../pages/viewer/CollectionPage').then((m) => ({ default: m.CollectionPage }))
);
const FilmDetailsPage = lazy(() =>
  import('../pages/viewer/FilmDetailsPage').then((m) => ({ default: m.FilmDetailsPage }))
);
const WatchPage = lazy(() =>
  import('../pages/viewer/WatchPage').then((m) => ({ default: m.WatchPage }))
);
const ViewerDashboardPage = lazy(() =>
  import('../pages/viewer/ViewerDashboardPage').then((m) => ({ default: m.ViewerDashboardPage }))
);
const ViewerAuthPage = lazy(() =>
  import('../pages/viewer/ViewerAuthPage').then((m) => ({ default: m.ViewerAuthPage }))
);
const PublicFilmmakerPage = lazy(() =>
  import('../pages/viewer/PublicFilmmakerPage').then((m) => ({ default: m.PublicFilmmakerPage }))
);

const CreatorLayout = lazy(() =>
  import('../layouts/CreatorLayout').then((m) => ({ default: m.CreatorLayout }))
);
const CreatorLoginPage = lazy(() =>
  import('../pages/creator/CreatorLoginPage').then((m) => ({ default: m.CreatorLoginPage }))
);
const CreatorRegisterPage = lazy(() =>
  import('../pages/creator/CreatorRegisterPage').then((m) => ({ default: m.CreatorRegisterPage }))
);
const CreatorOverviewPage = lazy(() =>
  import('../pages/creator/CreatorOverviewPage').then((m) => ({ default: m.CreatorOverviewPage }))
);
const CreatorUploadPage = lazy(() =>
  import('../pages/creator/CreatorUploadPage').then((m) => ({ default: m.CreatorUploadPage }))
);
const CreatorFilmsPage = lazy(() =>
  import('../pages/creator/CreatorFilmsPage').then((m) => ({ default: m.CreatorFilmsPage }))
);
const CreatorAnalyticsPage = lazy(() =>
  import('../pages/creator/CreatorAnalyticsPage').then((m) => ({ default: m.CreatorAnalyticsPage }))
);
const CreatorSubscriptionPage = lazy(() =>
  import('../pages/creator/CreatorSubscriptionPage').then((m) => ({ default: m.CreatorSubscriptionPage }))
);
const CreatorSettingsPage = lazy(() =>
  import('../pages/creator/CreatorSettingsPage').then((m) => ({ default: m.CreatorSettingsPage }))
);
const CreatorProfilePage = lazy(() =>
  import('../pages/creator/CreatorProfilePage').then((m) => ({ default: m.CreatorProfilePage }))
);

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
      <Route element={<ViewerLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/explore" element={<ExplorePage />} />
        <Route path="/trending" element={<CollectionPage mode="trending" />} />
        <Route path="/latest" element={<CollectionPage mode="latest" />} />
        <Route path="/film/:id" element={<FilmDetailsPage />} />
        <Route path="/watch/:id" element={<WatchPage />} />
        <Route path="/watchlist" element={<ViewerDashboardPage defaultTab="watchlist" />} />
        <Route path="/history" element={<ViewerDashboardPage defaultTab="history" />} />
        <Route path="/profile" element={<ViewerDashboardPage defaultTab="watchlist" />} />
        <Route path="/login" element={<ViewerAuthPage mode="login" />} />
        <Route path="/register" element={<ViewerAuthPage mode="register" />} />
        <Route path="/filmmakers/:slug" element={<PublicFilmmakerPage />} />
      </Route>

      <Route path="/creator" element={<CreatorLoginPage />} />
      <Route path="/creator/login" element={<CreatorLoginPage />} />
      <Route path="/creator/register" element={<CreatorRegisterPage />} />

      <Route element={<CreatorLayout />}>
        <Route path="/creator/dashboard" element={<CreatorOverviewPage />} />
        <Route path="/creator/upload" element={<CreatorUploadPage />} />
        <Route path="/creator/films" element={<CreatorFilmsPage />} />
        <Route path="/creator/analytics" element={<CreatorAnalyticsPage />} />
        <Route path="/creator/subscription" element={<CreatorSubscriptionPage />} />
        <Route path="/creator/settings" element={<CreatorSettingsPage />} />
        <Route path="/creator/profile" element={<CreatorProfilePage />} />
      </Route>

      <Route path="/owner-control" element={<Navigate to="/owner-control/login" replace />} />
      <Route path="/owner-control/login" element={<OwnerAdminLoginPage />} />
      <Route path="/owner-control/reset-password" element={<OwnerAdminResetPasswordPage />} />
      <Route element={<OwnerAdminLayout />}>
        <Route path="/owner-control/dashboard" element={<OwnerAdminOverviewPage />} />
        <Route path="/owner-control/users" element={<OwnerAdminUsersPage />} />
        <Route path="/owner-control/films" element={<OwnerAdminFilmsPage />} />
        <Route path="/owner-control/reports" element={<OwnerAdminReportsPage />} />
        <Route path="/owner-control/analytics" element={<OwnerAdminAnalyticsPage />} />
        <Route path="/owner-control/settings" element={<OwnerAdminSettingsPage />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

import { useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Upload,
  Film,
  BarChart3,
  CreditCard,
  UserCheck,
  Settings,
  LogOut,
  ExternalLink,
  Menu,
  X,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { SetupBanner } from '../components/SetupBanner';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { fetchCreatorQuotaSummary } from '../services/creatorService';
import { fetchPlatformSettings, type PlatformSettings } from '../config/features';
import type { QuotaSummary } from '../types/database';

const SIDEBAR_ITEMS = [
  { to: '/creator/dashboard', label: 'Overview', icon: LayoutDashboard },
  { to: '/creator/upload', label: 'Upload Film', icon: Upload },
  { to: '/creator/films', label: 'My Films', icon: Film },
  { to: '/creator/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/creator/subscription', label: 'Subscription', icon: CreditCard },
  { to: '/creator/profile', label: 'Public Profile', icon: UserCheck },
  { to: '/creator/settings', label: 'Settings', icon: Settings },
];

export function CreatorLayout() {
  const { user, creatorProfile, isLoading, isConfigured, signOut } = useAuth();
  const { success } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [quota, setQuota] = useState<QuotaSummary | null>(null);
  const [platformSettings, setPlatformSettings] = useState<PlatformSettings | null>(null);

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!user || !creatorProfile || !isConfigured) return;
    fetchCreatorQuotaSummary()
      .then((res) => setQuota(res))
      .catch(() => {});
    fetchPlatformSettings()
      .then((s) => setPlatformSettings(s))
      .catch(() => {});
  }, [user, creatorProfile, isConfigured, location.pathname]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F0E8] text-[#5C534B]">
        <div className="text-center">
          <BrandLogo subtitle="Creator Studio" />
          <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.2em]">Verifying session...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/creator/login" state={{ from: location.pathname }} replace />;
  }

  if (!creatorProfile) {
    return <Navigate to="/creator/register" state={{ upgrade: true }} replace />;
  }

  const handleLogout = async () => {
    await signOut();
    success('Signed out of Creator Studio.');
    navigate('/creator/login', { replace: true });
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#EDE4D8]">
      <div className="flex h-[80px] items-center justify-between border-b border-[#D5C8B9] px-6">
        <Link to="/creator/dashboard">
          <BrandLogo compact subtitle="Creator Studio" />
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="text-[#5C534B] lg:hidden"
          aria-label="Close sidebar"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Creator identity card */}
      <div className="border-b border-[#D5C8B9] px-6 py-5">
        <div className="flex items-center gap-3.5">
          <div className="h-11 w-11 shrink-0 overflow-hidden rounded-full border border-[#CBBCAE] bg-[#FFFCF7]">
            {creatorProfile.avatar_url ? (
              <img src={creatorProfile.avatar_url} alt="" className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center font-serif text-xl font-medium text-[#873B45]">
                {creatorProfile.display_name.slice(0, 1).toUpperCase()}
              </div>
            )}
          </div>
          <div className="min-w-0">
            <p className="truncate text-[15px] font-semibold text-[#25211E]">{creatorProfile.display_name}</p>
            <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[#873B45]">
              {quota?.plan?.name ?? 'Creator'} Plan
            </p>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-5">
        {SIDEBAR_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-md border-l-[3px] px-4 py-3 text-[14px] font-medium transition-colors ${
                isActive
                  ? 'border-[#873B45] bg-[#FFFCF7] text-[#873B45] shadow-xs'
                  : 'border-transparent text-[#5C534B] hover:bg-[#E7DDD0] hover:text-[#25211E]'
              }`
            }
          >
            <Icon className="h-4.5 w-4.5 shrink-0" strokeWidth={1.7} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      {/* Creator Storage Quota Mini Meter */}
      {quota && (
        <div className="mx-4 mb-4 rounded-lg border border-[#D5C8B9] bg-[#FFFCF7] p-4">
          <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.08em]">
            <span className="text-[#5C534B]">Storage Used</span>
            <span className="font-semibold text-[#873B45]">
              {Math.round(((quota.storage?.total_bytes ?? 0) / (1024 * 1024)) * 10) / 10} /{' '}
              {Math.round((quota.storage?.limit_bytes ?? 209715200) / (1024 * 1024))} MB
            </span>
          </div>
          <div className="mt-2.5 h-[5px] w-full rounded-full bg-[#EDE4D8]">
            <div
              className="h-full rounded-full bg-[#873B45] transition-all"
              style={{
                width: `${Math.min(
                  100,
                  ((quota.storage?.total_bytes ?? 0) / Math.max(1, quota.storage?.limit_bytes ?? 209715200)) * 100
                )}%`,
              }}
            />
          </div>
          <Link
            to="/creator/upload"
            className="mt-3 block font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#766D65] hover:text-[#873B45]"
          >
            Max 20 min / video →
          </Link>
        </div>
      )}

      {/* Footer links */}
      <div className="space-y-1 border-t border-[#D5C8B9] p-3">
        <Link
          to="/"
          className="flex items-center justify-between rounded-md px-4 py-2.5 text-[14px] font-medium text-[#5C534B] transition-colors hover:bg-[#E7DDD0] hover:text-[#25211E]"
        >
          <span>Browse Viewer Site</span>
          <ExternalLink className="h-4 w-4" />
        </Link>
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-3 rounded-md px-4 py-2.5 text-left text-[14px] font-medium text-[#8C2F39] transition-colors hover:bg-[#F2E4E6]"
        >
          <LogOut className="h-4 w-4" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F5F0E8] text-[#25211E]">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[276px] border-r border-[#D5C8B9] lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-[280px] border-r border-[#D5C8B9] bg-[#EDE4D8] shadow-2xl">{sidebarContent}</div>
          <div className="flex-1 bg-[#25211E]/35 backdrop-blur-[1px]" onClick={() => setSidebarOpen(false)} />
        </div>
      )}

      {/* Main Studio Area */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-[276px]">
        <header className="sticky top-0 z-30 flex h-[80px] items-center justify-between border-b border-[#DED3C6] bg-[#F5F0E8]/95 px-5 backdrop-blur-sm sm:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open studio navigation"
              className="rounded-md p-2 text-[#25211E] hover:bg-[#EDE4D8] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="font-mono text-xs font-medium uppercase tracking-[0.18em] text-[#766D65]">
              Cineverse Filmmaker Portal
            </span>
          </div>

          <div className="flex items-center gap-3">
            <Link
              to="/creator/upload"
              className="inline-flex items-center gap-2 rounded-md bg-[#873B45] px-5 py-2.5 text-[13px] font-semibold text-[#FFFCF7] transition-colors hover:bg-[#6E2E37]"
            >
              <Upload className="h-4 w-4" />
              <span className="hidden sm:inline">Upload Film</span>
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1320px] flex-1 px-5 py-8 sm:px-8 lg:py-10">
          {platformSettings && !platformSettings.creator_platform_enabled && (
            <div className="mb-5 rounded-md border border-[#E3CFAF] bg-[#F6ECDC] px-4 py-3 text-sm text-[#6D4612]">
              {platformSettings.maintenance_message ||
                'New video uploads are temporarily paused for scheduled maintenance. Your existing films remain safe.'}
            </div>
          )}
          <div className="mb-6">
            <SetupBanner compact />
          </div>
          <Outlet />
        </main>
      </div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Film,
  Flag,
  BarChart3,
  Settings,
  LogOut,
  ShieldCheck,
  ShieldAlert,
  Menu,
  X,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';

const ADMIN_BASE =
  typeof __CINEVERSE_APP_MODE__ !== 'undefined' && __CINEVERSE_APP_MODE__ === 'admin'
    ? ''
    : '/owner-control';

const ADMIN_NAV = [
  { to: `${ADMIN_BASE}/dashboard`, label: 'Overview', icon: LayoutDashboard },
  { to: `${ADMIN_BASE}/users`, label: 'Users', icon: Users },
  { to: `${ADMIN_BASE}/films`, label: 'Films', icon: Film },
  { to: `${ADMIN_BASE}/reports`, label: 'Reports', icon: Flag },
  { to: `${ADMIN_BASE}/analytics`, label: 'Analytics', icon: BarChart3 },
  { to: `${ADMIN_BASE}/settings`, label: 'Platform Settings', icon: Settings },
];

export function OwnerAdminLayout() {
  const { user, profile, isAdmin, isLoading, signOut } = useAuth();
  const { success } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F0E8] text-[#5C534B]">
        <div className="text-center">
          <BrandLogo subtitle="Owner Control" />
          <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.2em]">Verifying administrator clearance...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to={`${ADMIN_BASE}/login`} replace state={{ from: location.pathname }} />;
  }

  if (!isAdmin) {
    const handleLeave = async () => {
      await signOut();
      navigate(`${ADMIN_BASE}/login`, { replace: true });
    };
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F0E8] px-5">
        <div className="w-full max-w-md rounded-md border border-[#DFBDC2] bg-[#FFFCF7] p-8 text-center shadow-sm">
          <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#F2E4E6] text-[#8C2F39]">
            <ShieldAlert className="h-6 w-6" />
          </span>
          <h1 className="font-serif text-3xl font-medium text-[#25211E]">Access Restricted</h1>
          <p className="mt-2 text-sm leading-relaxed text-[#5C534B]">
            This private control console is restricted to authorized platform owners. Your account ({user.email}) does not have owner administrator permissions.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <button
              type="button"
              onClick={handleLeave}
              className="rounded-sm bg-[#873B45] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#FFFCF7] hover:bg-[#6E2E37]"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleLogout = async () => {
    await signOut();
    success('Signed out of Owner Control.');
    navigate(`${ADMIN_BASE}/login`, { replace: true });
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#EDE4D8]">
      <div className="flex h-[76px] items-center justify-between border-b border-[#D5C8B9] bg-[#25211E] px-6 text-[#F5F0E8]">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="h-5 w-5 text-[#BD8068]" strokeWidth={1.8} />
          <div>
            <p className="font-serif text-lg font-medium leading-none tracking-wide text-[#F5F0E8]">
              CINEVERSE
            </p>
            <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.2em] text-[#BD8068]">
              Owner Control
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="text-[#DED3C6] lg:hidden"
          aria-label="Close sidebar"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="border-b border-[#D5C8B9] px-6 py-4">
        <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-[#766D65]">Signed in as Owner</p>
        <p className="mt-1 truncate text-sm font-semibold text-[#25211E]">
          {profile?.full_name || user.email}
        </p>
        <p className="truncate font-mono text-[10px] text-[#766D65]">{user.email}</p>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-5">
        {ADMIN_NAV.map(({ to, label, icon: Icon }) => (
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

      <div className="border-t border-[#D5C8B9] p-3">
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-3 rounded-md px-4 py-2.5 text-left text-[14px] font-medium text-[#8C2F39] transition-colors hover:bg-[#F2E4E6]"
        >
          <LogOut className="h-4 w-4" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F5F0E8] text-[#25211E]">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[268px] border-r border-[#D5C8B9] lg:block">
        {sidebarContent}
      </aside>

      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-[272px] border-r border-[#D5C8B9] bg-[#EDE4D8] shadow-2xl">{sidebarContent}</div>
          <div className="flex-1 bg-[#25211E]/40 backdrop-blur-[1px]" onClick={() => setSidebarOpen(false)} />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col lg:pl-[268px]">
        <header className="sticky top-0 z-30 flex h-[76px] items-center justify-between border-b border-[#DED3C6] bg-[#F5F0E8]/95 px-5 backdrop-blur-sm sm:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open owner menu"
              className="rounded-md p-2 text-[#25211E] hover:bg-[#EDE4D8] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="font-mono text-xs font-medium uppercase tracking-[0.18em] text-[#766D65]">
              Private Platform Administration
            </span>
          </div>
          <span className="hidden rounded-full border border-[#C3D6CA] bg-[#E8F0EB] px-3 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#2F5D46] sm:inline-flex">
            Server-Verified Session
          </span>
        </header>

        <main className="mx-auto w-full max-w-[1360px] flex-1 px-5 py-8 sm:px-8 lg:py-10">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

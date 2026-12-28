import { Suspense } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { AuthProvider } from './contexts/AuthContext';
import { ToastProvider } from './contexts/ToastContext';
import { LandingIntro } from './components/LandingIntro';
import { BrandLogo } from './components/BrandLogo';
// Resolved at build time via vite.config.ts alias:
//   `vite build --mode public` -> PublicRoutes (Viewer + Creator ONLY; zero admin code)
//   `vite build --mode admin`  -> AdminRoutes  (Owner Admin ONLY; zero viewer/creator code)
//   `vite` dev                 -> CombinedRoutes (all three locally)
import { AppRoutes } from '@cineverse/routes';

const APP_MODE: 'public' | 'admin' | 'all' =
  typeof __CINEVERSE_APP_MODE__ !== 'undefined' ? __CINEVERSE_APP_MODE__ : 'all';

function RouteLoader() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center bg-[#F5F0E8] px-6 text-[#5C534B]">
      <div className="text-center">
        <BrandLogo compact />
        <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.2em] text-[#766D65]">
          Loading...
        </p>
      </div>
    </div>
  );
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ToastProvider>
        <AuthProvider>
          {APP_MODE !== 'admin' && <LandingIntro />}
          <BrowserRouter>
            <Suspense fallback={<RouteLoader />}>
              <AppRoutes />
            </Suspense>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </MotionConfig>
  );
}

export default App;

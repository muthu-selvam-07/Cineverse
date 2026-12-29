import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => {
  const envMode = process.env.VITE_APP_MODE?.trim().toLowerCase();
  const appMode: 'public' | 'admin' | 'all' =
    envMode === 'admin' || mode === 'admin'
      ? 'admin'
      : envMode === 'public' || mode === 'public'
      ? 'public'
      : 'all';

  const routeEntry =
    appMode === 'admin'
      ? './src/routes/AdminRoutes.tsx'
      : appMode === 'public'
      ? './src/routes/PublicRoutes.tsx'
      : './src/routes/CombinedRoutes.tsx';

  return {
    define: {
      __CINEVERSE_APP_MODE__: JSON.stringify(appMode),
    },
    resolve: {
      alias: {
        '@cineverse/routes': fileURLToPath(new URL(routeEntry, import.meta.url)),
      },
    },
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'cineverse-admin-html-meta',
        transformIndexHtml(html) {
          if (appMode !== 'admin') return html;
          return html
            .replace(
              /<title>[\s\S]*?<\/title>/,
              '<title>CINEVERSE — Owner Control</title>'
            )
            .replace(
              /<meta name="robots"[^>]*\/>/,
              '<meta name="robots" content="noindex, nofollow, noarchive" />'
            )
            .replace(/<meta name="google-site-verification"[^>]*\/>\s*/g, '')
            .replace(/<link rel="canonical"[^>]*\/>\s*/g, '')
            .replace(/<script id="cv-jsonld-site"[\s\S]*?<\/script>\s*/g, '')
            .replace(
              '<meta name="theme-color" content="#F5F0E8" />',
              '<meta name="theme-color" content="#25211E" />'
            );
        },
      },
    ],
    server: {
      port: 5173,
      host: true,
    },
    build: {
      outDir: appMode === 'admin' ? 'dist-admin' : 'dist',
      target: 'es2022',
      sourcemap: false,
      rollupOptions: {
        output: {
          manualChunks: {
            vendor: ['react', 'react-dom', 'react-router-dom'],
            motion: ['framer-motion'],
            supabase: ['@supabase/supabase-js'],
            player: ['hls.js'],
            charts: ['recharts'],
            icons: ['lucide-react'],
          },
        },
      },
    },
  };
});

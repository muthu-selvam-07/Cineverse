/// <reference types="vite/client" />

declare const __CINEVERSE_APP_MODE__: 'public' | 'admin' | 'all';

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY: string;
  readonly VITE_APP_MODE?: 'public' | 'admin' | 'all';
  readonly VITE_APP_URL?: string;
  readonly VITE_ADMIN_SITE_URL?: string;
  readonly VITE_VIDEO_PROVIDER?: 'mux' | 'cloudflare_stream';
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

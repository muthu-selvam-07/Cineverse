import { useState } from 'react';
import { Database, X, Terminal } from 'lucide-react';
import { isSupabaseConfigured } from '../lib/supabase';

export function SetupBanner({ compact = false }: { compact?: boolean }) {
  const [open, setOpen] = useState(false);

  if (isSupabaseConfigured) return null;

  return (
    <>
      <div
        className={`flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#E3CFAF] bg-[#F6ECDC] px-5 py-3 text-sm text-[#6B4308] ${
          compact ? '' : 'mx-auto max-w-[1440px]'
        }`}
      >
        <div className="flex items-center gap-2.5">
          <Database className="h-4 w-4 shrink-0 text-[#8A5A19]" />
          <span>
            <strong className="font-semibold text-[#25211E]">Backend setup required:</strong>{' '}
            Connect Supabase in <code className="font-mono text-[#873B45]">.env.local</code> to enable real authentication, uploads, and live catalog data.
          </span>
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="rounded-md border border-[#8A5A19]/40 bg-[#FFFCF7] px-3.5 py-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-[#8A5A19] transition-colors hover:bg-[#8A5A19] hover:text-[#FFFCF7]"
        >
          Setup Guide
        </button>
      </div>

      {open && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-[#25211E]/40 p-4 backdrop-blur-[2px]"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-xl rounded-lg border border-[#DED3C6] bg-[#FFFCF7] p-7 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#DED3C6] pb-4">
              <div>
                <p className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-[#873B45]">
                  Environment Configuration
                </p>
                <h2 className="mt-1 font-serif text-3xl font-medium text-[#25211E]">
                  Connect Cineverse Backend
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-full p-1.5 text-[#766D65] hover:bg-[#EDE4D8] hover:text-[#25211E]"
                aria-label="Close setup guide"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 space-y-4 text-[15px] text-[#5C534B]">
              <p>
                No fake logins, mock uploads, or hardcoded analytics are enabled. Follow these steps (full guide in{' '}
                <code className="font-mono text-[#25211E]">SETUP.md</code>):
              </p>

              <ol className="list-decimal space-y-2.5 pl-5 leading-relaxed">
                <li>
                  Copy <code className="font-mono text-[#25211E]">.env.example</code> to{' '}
                  <code className="font-mono text-[#25211E]">.env.local</code> and add{' '}
                  <code className="font-mono text-[#873B45]">VITE_SUPABASE_URL</code> and{' '}
                  <code className="font-mono text-[#873B45]">VITE_SUPABASE_PUBLISHABLE_KEY</code>.
                </li>
                <li>
                  Run <code className="font-mono text-[#25211E]">supabase/migrations/*.sql</code> and{' '}
                  <code className="font-mono text-[#25211E]">supabase/seed.sql</code> on your Supabase project.
                </li>
                <li>
                  Deploy Edge Functions in <code className="font-mono text-[#25211E]">supabase/functions/</code> and configure Mux or Cloudflare Stream + Razorpay test keys as Edge Function secrets.
                </li>
              </ol>

              <div className="flex items-center gap-2 rounded-md border border-[#DED3C6] bg-[#F5F0E8] px-4 py-3 font-mono text-xs text-[#25211E]">
                <Terminal className="h-4 w-4 shrink-0 text-[#873B45]" />
                <span className="truncate">cp .env.example .env.local; npm run dev</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

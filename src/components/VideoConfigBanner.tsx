import { useEffect, useState } from 'react';
import { CheckCircle2, AlertTriangle, Copy, Check, RefreshCw, Cloud } from 'lucide-react';
import { fetchVideoConfigStatus, getProviderLabel, type VideoConfigStatus } from '../lib/videoUpload';
import { useAuth } from '../contexts/AuthContext';

export function VideoConfigBanner({ onStatusLoaded }: { onStatusLoaded?: (status: VideoConfigStatus | null) => void }) {
  const { user, isConfigured } = useAuth();
  const [status, setStatus] = useState<VideoConfigStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  const loadStatus = () => {
    if (!user || !isConfigured) {
      setLoading(false);
      return;
    }
    setLoading(true);
    fetchVideoConfigStatus()
      .then((res) => {
        setStatus(res);
        onStatusLoaded?.(res);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, isConfigured]);

  if (!isConfigured || !user || loading || !status) return null;

  const copyWebhook = async () => {
    if (!status.webhookUrl) return;
    await navigator.clipboard.writeText(status.webhookUrl).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  if (status.configured && status.activeProvider) {
    const label = getProviderLabel(status.activeProvider);
    const hasWebhookSecret =
      status.activeProvider === 'mux'
        ? status.mux.hasWebhookSecret
        : status.cloudflare.hasWebhookSecret;
    const webhookSecretName =
      status.activeProvider === 'mux'
        ? 'MUX_WEBHOOK_SECRET'
        : 'CLOUDFLARE_STREAM_WEBHOOK_SECRET';

    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#C3D6CA] bg-[#E8F0EB] px-5 py-3.5 text-sm text-[#244B37]">
        <div className="flex flex-wrap items-center gap-2.5">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#2F5D46]" />
          <span>
            <strong className="font-semibold text-[#25211E]">{label} Connected</strong> — Direct uploads, asset tracking &amp; live processing sync are active.
          </span>
          {!hasWebhookSecret && (
            <span className="rounded-full border border-[#E3CFAF] bg-[#F6ECDC] px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.1em] text-[#8A5A19]">
              Optional: Set {webhookSecretName}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={loadStatus}
          className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-[#2F5D46] hover:text-[#25211E]"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Recheck
        </button>
      </div>
    );
  }

  const providerLabel = getProviderLabel(status.primaryProvider);

  return (
    <div className="rounded-md border border-[#E3CFAF] bg-[#F6ECDC] p-5 text-sm text-[#6B4308]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#8A5A19]" />
          <div className="space-y-2">
            <p className="font-semibold text-[#25211E]">
              {providerLabel} video hosting is not configured yet
            </p>
            <p className="leading-relaxed text-[#5C534B]">
              No fake video IDs are generated. Add these secrets in{' '}
              <strong className="text-[#25211E]">Supabase Dashboard → Edge Functions → Secrets</strong> (either Mux or Cloudflare Stream works):
            </p>
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {status.missingSecrets.map((name) => (
                <code
                  key={name}
                  className="rounded-sm border border-[#E3CFAF] bg-[#FFFCF7] px-2 py-0.5 font-mono text-xs text-[#8A5A19]"
                >
                  {name}
                </code>
              ))}
              {status.optionalMissingSecrets.map((name) => (
                <code
                  key={name}
                  className="rounded-sm border border-[#DED3C6] bg-[#FFFCF7] px-2 py-0.5 font-mono text-xs text-[#766D65]"
                >
                  {name} (optional)
                </code>
              ))}
            </div>
            {status.webhookUrl && (
              <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-[#5C534B]">
                <Cloud className="h-3.5 w-3.5 text-[#873B45]" />
                <span>Webhook URL:</span>
                <code className="break-all font-mono text-[11px] text-[#25211E]">{status.webhookUrl}</code>
                <button
                  type="button"
                  onClick={copyWebhook}
                  className="inline-flex items-center gap-1 rounded-sm border border-[#D5C8B9] bg-[#FFFCF7] px-2.5 py-0.5 font-mono text-[10px] uppercase text-[#873B45] hover:border-[#873B45]"
                >
                  {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
            )}
            <p className="text-xs text-[#766D65]">
              You can continue saving complete film drafts now and attach the video once credentials are added.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={loadStatus}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-sm border border-[#8A5A19]/40 bg-[#FFFCF7] px-3.5 py-2 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#8A5A19] hover:bg-[#8A5A19] hover:text-[#FFFCF7]"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Recheck
        </button>
      </div>
    </div>
  );
}

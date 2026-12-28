import { useEffect, useState } from 'react';
import { Check, CreditCard, ShieldCheck, Clock } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import {
  fetchCreatorPayments,
  fetchCreatorQuotaSummary,
  fetchSubscriptionPlans,
} from '../../services/creatorService';
import { fetchPlatformSettings } from '../../config/features';
import { startRazorpaySubscriptionCheckout } from '../../lib/razorpay';
import type { BillingCycle, PaymentRecord, QuotaSummary, SubscriptionPlan } from '../../types/database';
import { DashboardSkeleton } from '../../components/Skeletons';
import { EmptyState } from '../../components/EmptyState';
import { PageTransition } from '../../components/MotionPrimitives';
import {
  formatBytes,
  formatInrFromPaise,
  formatRelativeDate,
  getErrorMessage,
} from '../../lib/format';

export function CreatorSubscriptionPage() {
  const { user, profile } = useAuth();
  const { success, error: showError, info } = useToast();

  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [quota, setQuota] = useState<QuotaSummary | null>(null);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [subscriptionsEnabled, setSubscriptionsEnabled] = useState(false);
  const [cycle, setCycle] = useState<BillingCycle>('monthly');
  const [loading, setLoading] = useState(true);
  const [busyPlan, setBusyPlan] = useState<string | null>(null);

  const loadBilling = () => {
    if (!user) return;
    setLoading(true);
    Promise.all([
      fetchSubscriptionPlans(),
      fetchCreatorQuotaSummary(),
      fetchCreatorPayments(user.id),
      fetchPlatformSettings(),
    ])
      .then(([p, q, pay, settings]) => {
        setPlans(p);
        setQuota(q);
        setPayments(pay);
        setSubscriptionsEnabled(Boolean(settings.subscriptions_enabled));
      })
      .catch((err) => showError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadBilling();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const handleSubscribe = async (plan: SubscriptionPlan) => {
    if (!subscriptionsEnabled || plan.code === 'free') return;
    setBusyPlan(plan.code);
    try {
      const res = await startRazorpaySubscriptionCheckout({
        planCode: plan.code,
        billingCycle: cycle,
        userEmail: user?.email,
        userName: profile?.full_name ?? undefined,
      });
      if (res.cancelled) {
        info('Payment checkout cancelled.');
      } else if (res.verified) {
        success(`Subscribed to ${plan.name}${res.isTestMode ? ' (Test Mode)' : ''}!`);
        loadBilling();
      }
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setBusyPlan(null);
    }
  };

  if (loading) return <DashboardSkeleton />;

  const activeCode = quota?.plan?.code ?? 'free';
  const storageUsed = quota?.storage?.used_bytes ?? 0;
  const storageLimit = quota?.storage?.limit_bytes ?? 200 * 1024 * 1024;
  const storagePct = Math.min(100, Math.round((storageUsed / Math.max(1, storageLimit)) * 100));

  return (
    <PageTransition className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DED3C6] pb-6">
        <div>
          <p className="font-mono text-xs font-medium uppercase tracking-[0.2em] text-[#873B45]">
            Membership &amp; Storage
          </p>
          <h1 className="mt-1.5 font-serif text-[38px] font-medium leading-tight text-[#25211E] sm:text-[48px]">
            Creator Plans
          </h1>
          <p className="mt-2 text-[16px] text-[#5C534B]">
            Every creator currently gets unlimited videos within a <strong className="text-[#25211E]">200 MB total video storage quota</strong> and up to <strong className="text-[#25211E]">20 minutes per video</strong>.
          </p>
        </div>

        <div className="flex rounded-md border border-[#DED3C6] bg-[#FFFCF7] p-1">
          <button
            type="button"
            onClick={() => setCycle('monthly')}
            className={`rounded-sm px-4 py-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.1em] transition-colors ${
              cycle === 'monthly' ? 'bg-[#873B45] text-[#FFFCF7]' : 'text-[#5C534B] hover:text-[#25211E]'
            }`}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => setCycle('yearly')}
            className={`rounded-sm px-4 py-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.1em] transition-colors ${
              cycle === 'yearly' ? 'bg-[#873B45] text-[#FFFCF7]' : 'text-[#5C534B] hover:text-[#25211E]'
            }`}
          >
            Yearly (Save 20%)
          </button>
        </div>
      </div>

      {/* Live Storage Meter */}
      <div className="cv-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-mono text-xs font-medium uppercase tracking-[0.16em] text-[#873B45]">
            Current Video Storage Usage
          </p>
          <span className="font-mono text-sm font-semibold text-[#25211E]">
            Storage Used: {formatBytes(storageUsed)} / {formatBytes(storageLimit)}
          </span>
        </div>
        <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[#EDE4D8]">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              storagePct >= 95 ? 'bg-[#8C2F39]' : 'bg-[#873B45]'
            }`}
            style={{ width: `${storagePct}%` }}
          />
        </div>
        <p className="mt-2.5 text-sm text-[#766D65]">
          Thumbnails and posters are stored separately and do not count toward your 200 MB video quota.
        </p>
      </div>

      {!subscriptionsEnabled && (
        <div className="flex items-center gap-3 rounded-md border border-[#E3CFAF] bg-[#F6ECDC] px-5 py-3.5 text-sm text-[#6D4612]">
          <Clock className="h-4 w-4 shrink-0 text-[#8A5A19]" />
          <span>
            Paid upgrades are paused while we finalize billing. All plans remain visible below — upgrade actions show <strong>Coming Soon</strong>.
          </span>
        </div>
      )}

      {/* Plans Grid */}
      {plans.length === 0 ? (
        <EmptyState
          icon={<CreditCard className="h-5 w-5" />}
          title="Plans not available"
          description="Subscription plan configurations will appear here shortly."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          {plans.map((plan) => {
            const isCurrent = plan.code === activeCode;
            const isPro = plan.code === 'pro';
            const isPaid = plan.code !== 'free';
            const pricePaise = cycle === 'yearly' ? plan.yearly_price_paise : plan.monthly_price_paise;
            const comingSoon = isPaid && !subscriptionsEnabled;

            return (
              <div
                key={plan.id}
                className={`cv-card flex flex-col p-7 ${
                  isPro ? 'border-t-[3px] border-t-[#873B45] shadow-[0_14px_34px_-16px_rgba(37,33,30,0.16)]' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-[#873B45]">
                    {plan.name}
                  </span>
                  {isCurrent ? (
                    <span className="rounded-full border border-[#C3D6CA] bg-[#E8F0EB] px-2.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#2F5D46]">
                      Active
                    </span>
                  ) : comingSoon ? (
                    <span className="rounded-full border border-[#DED3C6] bg-[#EDE4D8] px-2.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#766D65]">
                      Coming Soon
                    </span>
                  ) : isPro ? (
                    <span className="rounded-full bg-[#F2E4E6] px-2.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#873B45]">
                      Popular
                    </span>
                  ) : null}
                </div>

                <div className="mt-5">
                  <p className="font-serif text-5xl font-medium text-[#25211E]">
                    {formatInrFromPaise(pricePaise)}
                    <span className="ml-1 font-sans text-sm text-[#766D65]">
                      /{cycle === 'yearly' ? 'year' : 'month'}
                    </span>
                  </p>
                  <p className="mt-3 text-sm leading-relaxed text-[#5C534B]">{plan.description}</p>
                </div>

                <div className="mt-5 grid grid-cols-2 gap-3 border-y border-[#DED3C6] py-4 font-mono text-[11px] uppercase text-[#25211E]">
                  <div>
                    <span className="block text-[#766D65]">Video Count</span>
                    {plan.code === 'free' ? 'Unlimited*' : `${plan.max_uploads_per_month}/mo`}
                  </div>
                  <div>
                    <span className="block text-[#766D65]">Max Length</span>
                    {Math.round(plan.max_duration_seconds / 60)} min
                  </div>
                  <div>
                    <span className="block text-[#766D65]">Storage / File</span>
                    {formatBytes(plan.max_file_size_bytes)}
                  </div>
                  <div>
                    <span className="block text-[#766D65]">Resolution</span>
                    {plan.max_resolution}
                  </div>
                </div>

                <ul className="mt-5 flex-1 space-y-2.5 text-sm text-[#5C534B]">
                  {(plan.features ?? []).map((feat, i) => (
                    <li key={i} className="flex items-start gap-2.5">
                      <Check className="mt-1 h-3.5 w-3.5 shrink-0 text-[#873B45]" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>

                <button
                  type="button"
                  disabled={isCurrent || plan.code === 'free' || comingSoon || busyPlan === plan.code}
                  onClick={() => handleSubscribe(plan)}
                  className={`mt-7 w-full rounded-md px-5 py-3.5 text-xs font-semibold uppercase tracking-[0.12em] transition-colors ${
                    isCurrent || plan.code === 'free' || comingSoon
                      ? 'cursor-not-allowed border border-[#DED3C6] bg-[#EDE4D8]/65 text-[#766D65]'
                      : isPro
                      ? 'bg-[#873B45] text-[#FFFCF7] hover:bg-[#6E2E37]'
                      : 'border border-[#25211E] bg-[#FFFCF7] text-[#25211E] hover:bg-[#25211E] hover:text-[#FFFCF7]'
                  }`}
                >
                  {isCurrent
                    ? 'Current Plan'
                    : comingSoon
                    ? 'Coming Soon'
                    : busyPlan === plan.code
                    ? 'Opening Checkout...'
                    : plan.code === 'free'
                    ? 'Included Free Tier'
                    : `Upgrade to ${plan.name}`}
                </button>
              </div>
            );
          })}
        </div>
      )}

      <div className="cv-card flex items-start gap-3 p-5 text-sm text-[#5C534B]">
        <ShieldCheck className="mt-0.5 h-4.5 w-4.5 shrink-0 text-[#873B45]" />
        <p>
          *Free creators may upload unlimited videos as long as total active video storage stays within 200 MB (max 20 minutes per video). Subscriptions can be re-enabled anytime from the Owner Admin settings panel.
        </p>
      </div>

      {/* Payment History */}
      <div className="cv-card overflow-hidden">
        <div className="border-b border-[#DED3C6] px-6 py-4">
          <h2 className="font-serif text-2xl font-medium text-[#25211E]">Payment History</h2>
        </div>
        {payments.length === 0 ? (
          <div className="p-6 text-sm text-[#766D65]">No payment transactions recorded yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#DED3C6] bg-[#F5F0E8] font-mono text-[11px] uppercase tracking-[0.1em] text-[#766D65]">
                <tr>
                  <th className="px-6 py-3.5">Date</th>
                  <th className="px-4 py-3.5">Plan</th>
                  <th className="px-4 py-3.5">Cycle</th>
                  <th className="px-4 py-3.5">Amount</th>
                  <th className="px-4 py-3.5">Mode</th>
                  <th className="px-6 py-3.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DED3C6]">
                {payments.map((pay) => (
                  <tr key={pay.id}>
                    <td className="px-6 py-3.5 font-mono text-xs text-[#766D65]">{formatRelativeDate(pay.created_at)}</td>
                    <td className="px-4 py-3.5 font-medium text-[#25211E]">{pay.plan?.name ?? 'Creator Plan'}</td>
                    <td className="px-4 py-3.5 capitalize text-[#5C534B]">{pay.billing_cycle}</td>
                    <td className="px-4 py-3.5 font-mono font-medium text-[#25211E]">{formatInrFromPaise(pay.amount_paise)}</td>
                    <td className="px-4 py-3.5 font-mono text-xs text-[#873B45]">
                      {pay.is_test_mode ? 'TEST' : 'LIVE'}
                    </td>
                    <td className="px-6 py-3.5 font-mono text-xs font-medium uppercase text-[#2F5D46]">{pay.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </PageTransition>
  );
}

import { ensureSupabaseConfigured, supabase } from './supabase';
import type { BillingCycle } from '../types/database';

interface RazorpayResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill?: { name?: string; email?: string };
  theme?: { color?: string };
  handler: (res: RazorpayResponse) => void;
  modal?: { ondismiss?: () => void };
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => { open: () => void };
  }
}

function loadRazorpayScript(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load Razorpay Checkout script.'));
    document.body.appendChild(script);
  });
}

export async function startRazorpaySubscriptionCheckout(params: {
  planCode: 'pro' | 'studio';
  billingCycle: BillingCycle;
  userEmail?: string;
  userName?: string;
}): Promise<{ verified: boolean; cancelled?: boolean; isTestMode: boolean }> {
  ensureSupabaseConfigured();

  const { data: order, error } = await supabase.functions.invoke('create-razorpay-order', {
    body: {
      planCode: params.planCode,
      billingCycle: params.billingCycle,
    },
  });

  if (error) {
    let msg = error.message;
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.json === 'function') {
      try {
        const body = await ctx.json();
        if (body?.error) msg = String(body.error);
      } catch {
        // ignore
      }
    }
    throw new Error(msg);
  }

  if (!order?.orderId || !order?.keyId) {
    throw new Error(order?.error ?? 'Could not initialize Razorpay order.');
  }

  await loadRazorpayScript();

  if (!window.Razorpay) {
    throw new Error('Razorpay SDK unavailable in this browser.');
  }

  return new Promise((resolve, reject) => {
    const rzp = new window.Razorpay!({
      key: order.keyId,
      amount: order.amountPaise,
      currency: order.currency,
      name: 'CINEVERSE',
      description: `${order.planName} Plan (${params.billingCycle})${order.isTestMode ? ' — Test Mode' : ''}`,
      order_id: order.orderId,
      prefill: {
        name: params.userName,
        email: params.userEmail,
      },
      theme: {
        color: '#873B45',
      },
      handler: async (paymentRes) => {
        try {
          const { error: verifyErr } = await supabase.functions.invoke('verify-razorpay-payment', {
            body: paymentRes,
          });
          if (verifyErr) {
            reject(new Error(verifyErr.message || 'Payment signature verification failed.'));
            return;
          }
          resolve({ verified: true, isTestMode: Boolean(order.isTestMode) });
        } catch (err) {
          reject(err);
        }
      },
      modal: {
        ondismiss: () => resolve({ verified: false, cancelled: true, isTestMode: Boolean(order.isTestMode) }),
      },
    });
    rzp.open();
  });
}

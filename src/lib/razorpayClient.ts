// ============================================================================
// VIJAY VISUALS — RAZORPAY PREVIEW TEST CHECKOUT CLIENT DELEGATE
// Delegates to the working Razorpay Test checkout implementation.
// ============================================================================

import type { RazorpayServerOrder, RazorpayVerifyResult } from './razorpayPreviewClient';
import {
  loadRazorpayCheckoutScript as loadPreviewCheckoutScript,
  prepareRazorpayCheckout,
  prepareRazorpayTestCheckout,
  isPreviewTestConfig,
  fetchRazorpayPreviewConfig,
  createRazorpayTestOrder,
  verifyRazorpayTestPayment,
  type PrepareRazorpayTestCheckoutOptions,
  type PreparedRazorpayTestCheckout,
} from './razorpayPreviewClient';

export interface PlatformCheckoutOptions {
  planCode: string;
  planName?: string;
  websiteId?: string;
  tenantId?: string | number;
  billingCycle?: 'monthly' | 'yearly';
  publishWebsite?: boolean;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  onSuccess?: (result: any) => void;
  onError?: (error: Error) => void;
  onDismiss?: () => void;
}

export async function loadRazorpayCheckoutScript(): Promise<boolean> {
  try {
    await loadPreviewCheckoutScript();
    return true;
  } catch {
    return false;
  }
}

export async function initiatePlatformCheckout(options: PlatformCheckoutOptions): Promise<void> {
  try {
    const prepared = await prepareRazorpayCheckout({
      planCode: options.planCode,
      itemName: options.planName || options.planCode,
      billingCycle: options.billingCycle,
      websiteId: options.websiteId ? String(options.websiteId) : undefined,
      prefill: options.prefill,
      onDismiss: options.onDismiss,
    });

    const result = await prepared.open();

    if (result.verified && options.onSuccess) {
      options.onSuccess(result);
    } else {
      throw new Error('Payment verification did not complete.');
    }
  } catch (error) {
    const err = error instanceof Error ? error : new Error('Checkout failed.');
    options.onError?.(err);
    throw err;
  }
}

export {
  prepareRazorpayTestCheckout,
  fetchRazorpayPreviewConfig,
  createRazorpayTestOrder,
  verifyRazorpayTestPayment,
  isPreviewTestConfig,
  type RazorpayServerOrder,
  type RazorpayVerifyResult,
  type PrepareRazorpayTestCheckoutOptions,
  type PreparedRazorpayTestCheckout,
};

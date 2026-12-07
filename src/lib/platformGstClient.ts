import { useEffect, useState } from 'react';
import { apiFetch } from './api';
import { calculatePriceWithConfiguredTax } from './customerPricing';
import {
  GST_NOT_CHARGED_NOTE,
  GstRegistrationStatus,
  parseGstRegistrationStatus,
  resolveEffectiveGstPercent,
} from './gstConfig';

export interface AuthoritativePlatformGst {
  registrationStatus: GstRegistrationStatus;
  taxRatePercent: number;
  effectiveGstPercent: number;
  taxNote: string;
}

export interface AuthoritativePlatformGstState extends AuthoritativePlatformGst {
  loading: boolean;
  error: string | null;
}

export const DEFAULT_PLATFORM_GST: AuthoritativePlatformGst = Object.freeze({
  registrationStatus: 'NOT_REGISTERED',
  taxRatePercent: 0,
  effectiveGstPercent: 0,
  taxNote: GST_NOT_CHARGED_NOTE,
});

export function resolveAuthoritativeGstSnapshot(
  rawGst: { registrationStatus?: unknown; taxRatePercent?: unknown } | null | undefined
): AuthoritativePlatformGst {
  const registrationStatus =
    parseGstRegistrationStatus(rawGst?.registrationStatus) || 'NOT_REGISTERED';
  const effectiveGstPercent = resolveEffectiveGstPercent(
    registrationStatus,
    rawGst?.taxRatePercent
  );
  return {
    registrationStatus,
    taxRatePercent: effectiveGstPercent,
    effectiveGstPercent,
    taxNote:
      effectiveGstPercent > 0
        ? `GST ${effectiveGstPercent}% applied from server configuration.`
        : GST_NOT_CHARGED_NOTE,
  };
}

export function computeConfiguredPriceTotals(
  basePriceInr: number,
  effectiveGstPercent: number,
  setupFeeInr = 0
): {
  basePriceInr: number;
  setupFeeInr: number;
  gstPercent: number;
  gstAmountInr: number;
  finalPayableInr: number;
} {
  const clampedPercent = resolveEffectiveGstPercent(
    effectiveGstPercent > 0 ? 'REGISTERED' : 'NOT_REGISTERED',
    effectiveGstPercent
  );
  const calc = calculatePriceWithConfiguredTax({
    basePriceInr,
    setupFeeInr,
    gstPercent: clampedPercent,
  });
  return {
    basePriceInr: Math.max(0, Math.round(Number(basePriceInr) || 0)),
    setupFeeInr: Math.max(0, Math.round(Number(setupFeeInr) || 0)),
    gstPercent: clampedPercent,
    gstAmountInr: calc.gstAmountInr,
    finalPayableInr: calc.finalPayableInr,
  };
}

export function formatConfiguredGstLabel(
  effectiveGstPercent: number,
  loading = false
): string {
  if (loading) return 'GST (Checking…)';
  if (effectiveGstPercent <= 0) return 'GST 0% (Not charged)';
  return `GST ${effectiveGstPercent}%`;
}

let cachedGst: AuthoritativePlatformGst | null = null;
let inflightGstRequest: Promise<AuthoritativePlatformGst> | null = null;

export function clearAuthoritativeGstCacheForTest(): void {
  cachedGst = null;
  inflightGstRequest = null;
}

export async function fetchAuthoritativePlatformGst(
  fetcher: typeof apiFetch = apiFetch
): Promise<AuthoritativePlatformGst> {
  if (cachedGst) return cachedGst;
  if (inflightGstRequest) return inflightGstRequest;

  inflightGstRequest = fetcher<{
    gst?: { registrationStatus?: unknown; taxRatePercent?: unknown };
  }>('/api/platform/pricing/packages', { method: 'GET' })
    .then((data) => {
      if (!data || !data.gst) {
        throw new Error('Server GST configuration missing from pricing response.');
      }
      const resolved = resolveAuthoritativeGstSnapshot(data.gst);
      cachedGst = resolved;
      return resolved;
    })
    .finally(() => {
      inflightGstRequest = null;
    });

  return inflightGstRequest;
}

export function useAuthoritativeGst(): AuthoritativePlatformGstState {
  const [state, setState] = useState<AuthoritativePlatformGstState>(() => ({
    ...(cachedGst || DEFAULT_PLATFORM_GST),
    loading: !cachedGst,
    error: null,
  }));

  useEffect(() => {
    if (cachedGst) return;
    let active = true;
    fetchAuthoritativePlatformGst()
      .then((resolved) => {
        if (!active) return;
        setState({
          ...resolved,
          loading: false,
          error: null,
        });
      })
      .catch(() => {
        if (!active) return;
        setState({
          ...DEFAULT_PLATFORM_GST,
          loading: false,
          error: 'Unable to verify server tax rate; showing configured 0% GST.',
        });
      });
    return () => {
      active = false;
    };
  }, []);

  return state;
}

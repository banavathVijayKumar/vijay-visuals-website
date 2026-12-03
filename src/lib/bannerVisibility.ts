// ============================================================================
// Shared client-side banner visibility guard.
//
// The public API already filters inactive, draft, future and expired banners,
// but the homepage also renders banners fetched once into component state. This
// pure helper keeps that rendering defensive: a cached or partial response
// without an `active` flag must not blank the slider, while an explicit
// `active: false`, a draft, or an out-of-window schedule must be hidden.
// ============================================================================

export interface BannerVisibilityFields {
  active?: boolean;
  isDraft?: boolean;
  startDate?: string;
  endDate?: string;
}

export function isBannerActive(banner: BannerVisibilityFields, now: Date = new Date()): boolean {
  if (banner.active === false) return false;
  if (banner.isDraft) return false;
  if (banner.startDate && new Date(banner.startDate) > now) return false;
  if (banner.endDate && new Date(banner.endDate) < now) return false;
  return true;
}

// Which TeeVents platform fee an event's plan carries, for the Payout Settings
// acknowledgment only. Mirrors the checkout rule (saved rate, 0 for paid plans)
// and never changes what an event is charged.

export const DEFAULT_PLATFORM_FEE_PERCENT = 6;
const PAID_MODELS = ["per_event", "per_league", "enterprise"];

export type PlanFeeEvent = {
  pricing_model?: string | null;
  flat_rate_enabled?: boolean | null;
  is_enterprise?: boolean | null;
  platform_fee_percent?: number | string | null;
};

/** The event's TeeVents fee in percent; 0 means the plan has no platform fee. */
export function eventPlatformFeePercent(event: PlanFeeEvent | null | undefined, orgIsEnterprise = false): number {
  if (!event) return orgIsEnterprise ? 0 : DEFAULT_PLATFORM_FEE_PERCENT;
  if (event.flat_rate_enabled || event.is_enterprise || PAID_MODELS.includes(event.pricing_model ?? "")) return 0;
  const saved = event.platform_fee_percent;
  const pct = saved === null || saved === undefined || saved === "" ? NaN : Number(saved);
  return Number.isFinite(pct) && pct >= 0 && pct <= 20 ? pct : DEFAULT_PLATFORM_FEE_PERCENT;
}

/** "6%" or "2.5%", without trailing zeros. */
export function feePercentLabel(pct: number): string {
  return `${Number(pct.toFixed(2))}%`;
}

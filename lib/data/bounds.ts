/**
 * Plausible ranges per metric (decimals for percentages: 0.25 = 25%).
 * A source value outside its range is rejected: stored as null, recorded in
 * `quality_flags`, kept untouched in `raw`, and shown as implausible in the pack.
 */

export type QualityReason =
  | "out_of_range" // outside BOUNDS
  | "suspect_zero" // source says exactly 0 but other source fields disagree
  | "base_year_loss" // annual earnings growth: prior year was a loss
  | "base_near_zero"; // annual earnings growth: prior year ~0, % meaningless

export type QualityFlag = {
  field: string;
  value: number | null;
  reason: QualityReason;
};

export const BOUNDS = {
  pe: [0, 500],
  pb: [0, 100],
  ev_ebitda: [0, 150],
  dividend_yield: [0, 0.25],
  roe: [-1, 1.5],
  roce: [-1, 1.5],
  operating_margin: [-1, 1],
  net_margin: [-1, 1],
  debt_to_equity: [0, 20],
  current_ratio: [0, 20],
  revenue_growth_yoy: [-0.9, 3],
  earnings_growth_yoy: [-5, 10],
  revenue_growth_annual: [-0.9, 3],
  earnings_growth_annual: [-5, 10],
} as const satisfies Record<string, readonly [number, number]>;

export type BoundedField = keyof typeof BOUNDS;

export function isPlausible(field: BoundedField, value: number): boolean {
  const [min, max] = BOUNDS[field];
  return value >= min && value <= max;
}

/**
 * Null out implausible values. Returns a new object plus one flag per rejection.
 * Fields without a bound (prices, computed technicals) pass through unchanged.
 */
export function applyBounds<T extends Record<string, number | null>>(
  values: T,
): { values: T; flags: QualityFlag[] } {
  const out: Record<string, number | null> = { ...values };
  const flags: QualityFlag[] = [];
  for (const [field, value] of Object.entries(values)) {
    if (value === null || !(field in BOUNDS)) continue;
    if (!isPlausible(field as BoundedField, value)) {
      out[field] = null;
      flags.push({ field, value, reason: "out_of_range" });
    }
  }
  return { values: out as T, flags };
}

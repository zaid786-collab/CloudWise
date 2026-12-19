/**
 * Rounds INR amounts to 2 decimal places so floating-point arithmetic
 * (such as 2,40,000 / 36) never leaks display drift across comparisons.
 */
export function roundInr(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Formats an INR value using Indian digit grouping (lakhs/crores).
 */
export function formatInr(amount: number, maximumFractionDigits = 2): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits,
  }).format(amount);
}

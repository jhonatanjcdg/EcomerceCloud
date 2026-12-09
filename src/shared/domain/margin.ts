export function calculateProfitCents(salePriceCents: number, costPriceCents: number): number {
  return salePriceCents - costPriceCents;
}

/**
 * Profit margin over sale price in basis points (100 bps = 1%).
 * Returns 0 when salePriceCents <= 0.
 */
export function calculateMarginBps(salePriceCents: number, costPriceCents: number): number {
  if (salePriceCents <= 0) {
    return 0;
  }
  const profit = salePriceCents - costPriceCents;
  return Math.round((profit * 10000) / salePriceCents);
}

/**
 * Markup over cost price in basis points (100 bps = 1%).
 * Returns 0 when costPriceCents <= 0.
 */
export function calculateMarkupBps(salePriceCents: number, costPriceCents: number): number {
  if (costPriceCents <= 0) {
    return 0;
  }
  const profit = salePriceCents - costPriceCents;
  return Math.round((profit * 10000) / costPriceCents);
}

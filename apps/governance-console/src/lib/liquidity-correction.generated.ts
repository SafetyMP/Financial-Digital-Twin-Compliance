// Generated from formal/LiquidityCorrection.lean; exact 100% monitoring line.
export function classifyLiquidity(qualified: boolean, assets: number, outflows: number) {
  if (!qualified || outflows === 0) return "needs-evidence";
  return assets < outflows ? "below-line" : "at-or-above";
}

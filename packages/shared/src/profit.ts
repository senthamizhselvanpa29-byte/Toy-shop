// Profit and margin, worked out the same way on the toy form, the Money page
// and the CSV downloads.
import { splitGst } from "./order";

// How the shop is registered for GST (Owner area → Settings → Invoices).
export const GST_MODES = ["none", "regular", "composition"] as const;
export type GstMode = (typeof GST_MODES)[number];

// Composition scheme: shops that buy and sell goods pay 1% of their sales
// (0.5% CGST + 0.5% SGST) and don't charge GST to customers.
export const COMPOSITION_TAX_PERCENT = 1;

export function compositionTax(salesPaise: number): number {
  return Math.round((salesPaise * COMPOSITION_TAX_PERCENT) / 100);
}

export type Profit = {
  // The sale the margin is worked out from: without GST for regular GST
  // (that GST belongs to the government), the full price otherwise.
  basePaise: number;
  profitPaise: number;
  // Profit as a share of the sale; null when nothing was sold.
  marginPercent: number | null;
};

// Prices and cost prices both include GST. The cost price is what the owner
// paid for the toy, including any GST on the supplier's bill.
//   Not registered: profit = price − cost.
//   Regular GST:    profit = price without GST − cost without GST
//                   (the GST paid to suppliers is claimed back).
//   Composition:    profit = price − 1% composition tax − cost.
export function profitOn({
  salePaise,
  costPaise,
  gstRate,
  gstMode,
}: {
  salePaise: number;
  costPaise: number;
  gstRate: number;
  gstMode: GstMode;
}): Profit {
  let basePaise = salePaise;
  let cost = costPaise;
  let taxPaise = 0;
  if (gstMode === "regular") {
    basePaise = splitGst(salePaise, gstRate).taxablePaise;
    cost = splitGst(costPaise, gstRate).taxablePaise;
  } else if (gstMode === "composition") {
    taxPaise = compositionTax(salePaise);
  }
  const profitPaise = basePaise - taxPaise - cost;
  return { basePaise, profitPaise, marginPercent: marginPercent(profitPaise, basePaise) };
}

export function marginPercent(profitPaise: number, basePaise: number): number | null {
  return basePaise > 0 ? (profitPaise / basePaise) * 100 : null;
}

// 32.4 → "32%", 4.56 → "4.6%", -12 → "−12%".
export function formatPercent(percent: number): string {
  const rounded = Math.abs(percent) < 10 ? Math.round(percent * 10) / 10 : Math.round(percent);
  return `${rounded < 0 ? "−" : ""}${Math.abs(rounded)}%`;
}

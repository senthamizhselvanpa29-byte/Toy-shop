// Adds up sales, profit, best sellers and GST for the Money page and its CSV
// downloads. Plain calculations only (no database), so the page and the
// downloads always agree.
import {
  compositionTax,
  DELIVERY_SAC,
  invoiceLines,
  isSameState,
  marginPercent,
  profitOn,
  splitCgstSgst,
  type GstMode,
  type InvoiceLine,
} from "@toyshop/shared";
import { bucketKey, chartBuckets, type MoneyRange } from "./periods";

export type MoneyItem = {
  id: string;
  productId: string | null;
  name: string;
  unitPricePaise: number;
  gstRate: number;
  quantity: number;
  lineTotalPaise: number;
  // What one cost the owner: remembered when the order was placed, else the
  // toy's cost price today; null when the toy has no cost price.
  unitCostPaise: number | null;
};

export type MoneyOrder = {
  id: string;
  orderNumber: string;
  invoiceNumber: string | null;
  placedAt: string;
  status: string;
  returnStatus: string;
  paymentMethod: string;
  paymentStatus: string;
  subtotalPaise: number;
  deliveryPaise: number;
  totalPaise: number;
  shipName: string;
  shipCity: string;
  shipState: string;
  shipPincode: string;
  items: MoneyItem[];
};

// How the shop's invoices charge GST.
export type TaxSetup = {
  gstMode: GstMode;
  // The shop's state: same state → CGST + SGST, other states → IGST.
  shopState: string;
  // HSN code printed for toys.
  hsn: string;
};

// Placed orders count as sales unless they were cancelled or returned.
export function countsAsSale(order: Pick<MoneyOrder, "status" | "returnStatus">): boolean {
  return order.status !== "cancelled" && order.status !== "pending_payment" && order.returnStatus !== "returned";
}

export type LineMoney = InvoiceLine & {
  hsn: string;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  item: MoneyItem | null;
  // Toys with a cost price only.
  costPaise: number | null;
  profitPaise: number | null;
  profitBasePaise: number | null;
};

export type OrderMoney = {
  order: MoneyOrder;
  counted: boolean;
  interState: boolean;
  lines: LineMoney[];
  units: number;
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  taxPaise: number;
  // Toys with a cost price.
  costPaise: number;
  profitPaise: number;
  profitBasePaise: number;
  // Toys without one.
  uncostedUnits: number;
  uncostedSalesPaise: number;
};

// One order the way its invoice shows it, plus the cost and profit of its toys.
export function analyseOrder(order: MoneyOrder, tax: TaxSetup): OrderMoney {
  const regular = tax.gstMode === "regular";
  const interState = !isSameState(tax.shopState, order.shipState);
  const itemsById = new Map(order.items.map((item) => [item.id, item]));

  const lines: LineMoney[] = invoiceLines(order.items, order.deliveryPaise).map((line) => {
    // Only a tax invoice (regular GST) charges GST; otherwise the whole amount is the sale.
    const taxPaise = regular ? line.taxPaise : 0;
    const split = interState ? { cgstPaise: 0, sgstPaise: 0 } : splitCgstSgst(taxPaise);
    const item = line.kind === "toy" ? (itemsById.get(line.key) ?? null) : null;
    const profit =
      item && item.unitCostPaise !== null
        ? profitOn({
            salePaise: line.totalPaise,
            costPaise: item.unitCostPaise * item.quantity,
            gstRate: line.rate,
            gstMode: tax.gstMode,
          })
        : null;
    return {
      ...line,
      taxablePaise: regular ? line.taxablePaise : line.totalPaise,
      taxPaise,
      hsn: line.kind === "delivery" ? DELIVERY_SAC : tax.hsn,
      ...split,
      igstPaise: interState ? taxPaise : 0,
      item,
      costPaise: item && item.unitCostPaise !== null ? item.unitCostPaise * item.quantity : null,
      profitPaise: profit?.profitPaise ?? null,
      profitBasePaise: profit?.basePaise ?? null,
    };
  });

  const sum = (pick: (line: LineMoney) => number | null) => lines.reduce((total, line) => total + (pick(line) ?? 0), 0);
  const toyLines = lines.filter((line) => line.kind === "toy");
  const uncosted = toyLines.filter((line) => line.costPaise === null);
  return {
    order,
    counted: countsAsSale(order),
    interState,
    lines,
    units: toyLines.reduce((total, line) => total + line.quantity, 0),
    taxablePaise: sum((line) => line.taxablePaise),
    cgstPaise: sum((line) => line.cgstPaise),
    sgstPaise: sum((line) => line.sgstPaise),
    igstPaise: sum((line) => line.igstPaise),
    taxPaise: sum((line) => line.taxPaise),
    costPaise: sum((line) => line.costPaise),
    profitPaise: sum((line) => line.profitPaise),
    profitBasePaise: sum((line) => line.profitBasePaise),
    uncostedUnits: uncosted.reduce((total, line) => total + line.quantity, 0),
    uncostedSalesPaise: uncosted.reduce((total, line) => total + line.totalPaise, 0),
  };
}

export type BestSeller = {
  key: string;
  productId: string | null;
  name: string;
  units: number;
  salesPaise: number;
  // Units with a cost price, and their cost and profit.
  costedUnits: number;
  costPaise: number;
  profitPaise: number;
  profitBasePaise: number;
  marginPercent: number | null;
};

export type GstRow = {
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  taxPaise: number;
  totalPaise: number;
};

export type GstSummary = {
  mode: GstMode;
  // Everything customers paid (toys and delivery) on the orders that count.
  turnoverPaise: number;
  // The part of it that went to other states.
  interStatePaise: number;
  interStateOrders: number;
  // Composition scheme only: 1% of the turnover.
  compositionTaxPaise: number;
  totals: GstRow;
  byRate: (GstRow & { rate: number })[];
  byState: (GstRow & { state: string; orders: number; interState: boolean })[];
  byHsn: (GstRow & { hsn: string; rate: number; quantity: number })[];
};

export type ChartPoint = { key: string; label: string; shortLabel: string; orders: number; salesPaise: number; profitPaise: number };

export type MoneyReport = {
  orders: OrderMoney[];
  totals: {
    orders: number;
    units: number;
    salesPaise: number;
    toySalesPaise: number;
    deliveryPaise: number;
    averageOrderPaise: number;
    costPaise: number;
    profitPaise: number;
    profitBasePaise: number;
    marginPercent: number | null;
    // Toys sold that have no cost price (left out of profit).
    uncostedUnits: number;
    uncostedSalesPaise: number;
    uncostedToys: number;
    // Cash on delivery not collected yet.
    codPendingOrders: number;
    codPendingPaise: number;
  };
  // Orders placed in the period that don't count as sales.
  cancelled: { orders: number; paise: number };
  returned: { orders: number; paise: number };
  chart: { unit: "day" | "month"; points: ChartPoint[] };
  bestSellers: BestSeller[];
  gst: GstSummary;
};

const emptyGstRow = (): GstRow => ({ taxablePaise: 0, cgstPaise: 0, sgstPaise: 0, igstPaise: 0, taxPaise: 0, totalPaise: 0 });

function addLine(row: GstRow, line: LineMoney) {
  row.taxablePaise += line.taxablePaise;
  row.cgstPaise += line.cgstPaise;
  row.sgstPaise += line.sgstPaise;
  row.igstPaise += line.igstPaise;
  row.taxPaise += line.taxPaise;
  row.totalPaise += line.totalPaise;
}

function groupInto<T>(map: Map<string, T>, key: string, create: () => T): T {
  let entry = map.get(key);
  if (!entry) {
    entry = create();
    map.set(key, entry);
  }
  return entry;
}

export function buildMoneyReport(orders: MoneyOrder[], tax: TaxSetup, range: Pick<MoneyRange, "from" | "to" | "days">): MoneyReport {
  const analysed = orders.map((order) => analyseOrder(order, tax));
  const sales = analysed.filter((entry) => entry.counted);

  const total = (pick: (entry: OrderMoney) => number) => sales.reduce((sum, entry) => sum + pick(entry), 0);
  const salesPaise = total((entry) => entry.order.totalPaise);
  const profitPaise = total((entry) => entry.profitPaise);
  const profitBasePaise = total((entry) => entry.profitBasePaise);
  const codPending = sales.filter((entry) => entry.order.paymentMethod === "cod" && entry.order.paymentStatus === "pending");

  // Best sellers: grouped by toy (or by name, for toys that were deleted).
  const toys = new Map<string, BestSeller>();
  const uncostedToys = new Set<string>();
  for (const entry of sales) {
    for (const line of entry.lines) {
      if (!line.item) continue;
      const key = line.item.productId ?? `name:${line.item.name}`;
      const toy = groupInto(toys, key, () => ({
        key,
        productId: line.item!.productId,
        name: line.item!.name,
        units: 0,
        salesPaise: 0,
        costedUnits: 0,
        costPaise: 0,
        profitPaise: 0,
        profitBasePaise: 0,
        marginPercent: null,
      }));
      // Orders are oldest first, so the toy shows its latest name.
      toy.name = line.item.name;
      toy.units += line.quantity;
      toy.salesPaise += line.totalPaise;
      if (line.costPaise === null) {
        uncostedToys.add(key);
      } else {
        toy.costedUnits += line.quantity;
        toy.costPaise += line.costPaise;
        toy.profitPaise += line.profitPaise ?? 0;
        toy.profitBasePaise += line.profitBasePaise ?? 0;
      }
    }
  }
  const bestSellers = [...toys.values()]
    .map((toy) => ({ ...toy, marginPercent: marginPercent(toy.profitPaise, toy.profitBasePaise) }))
    .sort((a, b) => b.units - a.units || b.salesPaise - a.salesPaise || a.name.localeCompare(b.name));

  // Sales chart.
  const { unit, buckets } = chartBuckets(range);
  const points = new Map<string, ChartPoint>(buckets.map((bucket) => [bucket.key, { ...bucket, orders: 0, salesPaise: 0, profitPaise: 0 }]));
  for (const entry of sales) {
    const point = points.get(bucketKey(entry.order.placedAt, unit));
    if (!point) continue;
    point.orders += 1;
    point.salesPaise += entry.order.totalPaise;
    point.profitPaise += entry.profitPaise;
  }

  // GST summary, from the same lines as the invoices.
  const gstTotals = emptyGstRow();
  const byRate = new Map<string, GstRow & { rate: number }>();
  const byState = new Map<string, GstRow & { state: string; orders: number; interState: boolean }>();
  const byHsn = new Map<string, GstRow & { hsn: string; rate: number; quantity: number }>();
  for (const entry of sales) {
    const stateKey = entry.order.shipState.trim().toLowerCase();
    const state = groupInto(byState, stateKey, () => ({
      ...emptyGstRow(),
      state: entry.order.shipState.trim(),
      orders: 0,
      interState: entry.interState,
    }));
    state.orders += 1;
    for (const line of entry.lines) {
      addLine(gstTotals, line);
      addLine(state, line);
      addLine(groupInto(byRate, String(line.rate), () => ({ ...emptyGstRow(), rate: line.rate })), line);
      const hsn = groupInto(byHsn, `${line.hsn}|${line.rate}`, () => ({ ...emptyGstRow(), hsn: line.hsn, rate: line.rate, quantity: 0 }));
      hsn.quantity += line.quantity;
      addLine(hsn, line);
    }
  }
  const interStateSales = sales.filter((entry) => entry.interState);

  return {
    orders: analysed,
    totals: {
      orders: sales.length,
      units: total((entry) => entry.units),
      salesPaise,
      toySalesPaise: total((entry) => entry.order.subtotalPaise),
      deliveryPaise: total((entry) => entry.order.deliveryPaise),
      averageOrderPaise: sales.length ? Math.round(salesPaise / sales.length) : 0,
      costPaise: total((entry) => entry.costPaise),
      profitPaise,
      profitBasePaise,
      marginPercent: marginPercent(profitPaise, profitBasePaise),
      uncostedUnits: total((entry) => entry.uncostedUnits),
      uncostedSalesPaise: total((entry) => entry.uncostedSalesPaise),
      uncostedToys: uncostedToys.size,
      codPendingOrders: codPending.length,
      codPendingPaise: codPending.reduce((sum, entry) => sum + entry.order.totalPaise, 0),
    },
    cancelled: summarise(analysed.filter((entry) => entry.order.status === "cancelled")),
    returned: summarise(analysed.filter((entry) => entry.order.status !== "cancelled" && entry.order.returnStatus === "returned")),
    chart: { unit, points: [...points.values()] },
    bestSellers,
    gst: {
      mode: tax.gstMode,
      turnoverPaise: salesPaise,
      interStatePaise: interStateSales.reduce((sum, entry) => sum + entry.order.totalPaise, 0),
      interStateOrders: interStateSales.length,
      compositionTaxPaise: tax.gstMode === "composition" ? compositionTax(salesPaise) : 0,
      totals: gstTotals,
      byRate: [...byRate.values()].sort((a, b) => a.rate - b.rate),
      byState: [...byState.values()].sort((a, b) => b.totalPaise - a.totalPaise || a.state.localeCompare(b.state)),
      byHsn: [...byHsn.values()].sort((a, b) => a.hsn.localeCompare(b.hsn) || a.rate - b.rate),
    },
  };
}

function summarise(entries: OrderMoney[]) {
  return { orders: entries.length, paise: entries.reduce((sum, entry) => sum + entry.order.totalPaise, 0) };
}

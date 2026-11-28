import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isMissingTable } from "@/lib/dbUpdates";
import { invoiceGstMode, readShopSettings, type ShopSettingsRow } from "@/lib/shopProfile";
import type { MoneyRange } from "./periods";
import { buildMoneyReport, type MoneyOrder, type MoneyReport, type TaxSetup } from "./report";

type DbError = { code?: string; message: string };
type Page<T> = PromiseLike<{ data: T[] | null; error: DbError | null; count?: number | null }>;

const PAGE_SIZE = 1000;
const MAX_ROWS = 100_000;

// Reads every row of a query. The data API sends at most 1,000 rows at a time,
// so the rows are fetched page by page.
async function readAll<T>(page: (from: number, to: number) => Page<T>): Promise<{ rows: T[]; error: DbError | null }> {
  const rows: T[] = [];
  let total: number | null = null;
  for (;;) {
    const { data, error, count } = await page(rows.length, rows.length + PAGE_SIZE - 1);
    if (error) return { rows, error };
    if (typeof count === "number") total = count;
    const batch = data ?? [];
    rows.push(...batch);
    if (batch.length === 0 || (total !== null && rows.length >= total) || rows.length >= MAX_ROWS) {
      return { rows, error: null };
    }
  }
}

export type ProductCosts = {
  // False until 0009_money.sql has been run in Supabase.
  ready: boolean;
  failed: boolean;
  costs: Map<string, number>;
};

// The cost price of every toy that has one (only the owner can read these).
export async function readProductCosts(supabase: SupabaseClient): Promise<ProductCosts> {
  const { rows, error } = await readAll<{ product_id: string; cost_paise: number }>((from, to) =>
    supabase
      .from("product_costs")
      .select("product_id, cost_paise", { count: "exact" })
      .order("product_id")
      .range(from, to),
  );
  if (error) return { ready: !isMissingTable(error), failed: !isMissingTable(error), costs: new Map() };
  return { ready: true, failed: false, costs: new Map(rows.map((row) => [row.product_id, row.cost_paise])) };
}

export async function readProductCost(
  supabase: SupabaseClient,
  productId: string,
): Promise<{ ready: boolean; costPaise: number | null }> {
  const { data, error } = await supabase.from("product_costs").select("cost_paise").eq("product_id", productId).maybeSingle();
  if (error) return { ready: !isMissingTable(error), costPaise: null };
  return { ready: true, costPaise: typeof data?.cost_paise === "number" ? data.cost_paise : null };
}

// Whether cost prices can be saved yet (0009_money.sql has been run).
export async function productCostsReady(supabase: SupabaseClient): Promise<boolean> {
  const { error } = await supabase.from("product_costs").select("product_id").limit(1);
  return !isMissingTable(error);
}

export function taxSetup(row: ShopSettingsRow): TaxSetup {
  return {
    gstMode: invoiceGstMode(row),
    shopState: row.business_state?.trim() ?? "",
    hsn: row.default_hsn?.trim() || "9503",
  };
}

type ItemRow = {
  id: string;
  product_id: string | null;
  name: string;
  unit_price_paise: number;
  gst_rate: number;
  quantity: number;
  line_total_paise: number;
  // One row (or none) per toy sold; older data API versions send a list.
  order_item_costs?: { unit_cost_paise: number } | { unit_cost_paise: number }[] | null;
};

export type OrderRow = {
  id: string;
  order_number: string;
  invoice_number?: string | null;
  placed_at: string;
  status: string;
  return_status?: string;
  payment_method: string;
  payment_status: string;
  subtotal_paise: number;
  delivery_paise: number;
  total_paise: number;
  ship_name: string;
  ship_city: string;
  ship_state: string;
  ship_pincode: string;
  order_items: ItemRow[] | null;
};

const ITEM_FIELDS = "id, product_id, name, unit_price_paise, gst_rate, quantity, line_total_paise";

function rememberedCost(value: ItemRow["order_item_costs"]): number | null {
  const row = Array.isArray(value) ? value[0] : value;
  return typeof row?.unit_cost_paise === "number" ? row.unit_cost_paise : null;
}

export function toMoneyOrder(row: OrderRow, costs: Map<string, number>): MoneyOrder {
  return {
    id: row.id,
    orderNumber: row.order_number,
    invoiceNumber: row.invoice_number ?? null,
    placedAt: row.placed_at,
    status: row.status,
    returnStatus: row.return_status ?? "none",
    paymentMethod: row.payment_method,
    paymentStatus: row.payment_status,
    subtotalPaise: row.subtotal_paise,
    deliveryPaise: row.delivery_paise,
    totalPaise: row.total_paise,
    shipName: row.ship_name,
    shipCity: row.ship_city,
    shipState: row.ship_state,
    shipPincode: row.ship_pincode,
    items: (row.order_items ?? []).map((item) => ({
      id: item.id,
      productId: item.product_id,
      name: item.name,
      unitPricePaise: item.unit_price_paise,
      gstRate: item.gst_rate,
      quantity: item.quantity,
      lineTotalPaise: item.line_total_paise,
      // The cost remembered with the order, else the toy's cost price today.
      unitCostPaise: rememberedCost(item.order_item_costs) ?? (item.product_id ? (costs.get(item.product_id) ?? null) : null),
    })),
  };
}

export type MoneyData = {
  report: MoneyReport;
  settings: ShopSettingsRow;
  tax: TaxSetup;
  // False until 0009_money.sql has been run: sales and GST still work, profit doesn't.
  costsReady: boolean;
  // How many toys have a cost price.
  costedProducts: number;
  // The database couldn't be read (the numbers may be incomplete).
  failed: boolean;
};

// Everything the Money page and its downloads need for one period.
export async function loadMoney(supabase: SupabaseClient, range: MoneyRange): Promise<MoneyData> {
  const [settings, productCosts] = await Promise.all([readShopSettings(supabase), readProductCosts(supabase)]);

  const readOrders = (items: string) => {
    // "*": columns added by later database updates may not exist yet.
    const columns: string = `*, order_items(${items})`;
    return readAll<OrderRow>((from, to) =>
      supabase
        .from("orders")
        .select(columns, { count: "exact" })
        .gte("placed_at", range.startIso)
        .lt("placed_at", range.endIso)
        .order("placed_at", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to)
        .overrideTypes<OrderRow[], { merge: false }>(),
    );
  };
  let result = await readOrders(`${ITEM_FIELDS}, order_item_costs(unit_cost_paise)`);
  // Before 0009_money.sql there are no remembered costs to read.
  if (result.error && isMissingTable(result.error)) result = await readOrders(ITEM_FIELDS);

  const tax = taxSetup(settings);
  const orders = result.rows.map((row) => toMoneyOrder(row, productCosts.costs));
  return {
    report: buildMoneyReport(orders, tax, range),
    settings,
    tax,
    costsReady: productCosts.ready,
    costedProducts: productCosts.costs.size,
    failed: Boolean(result.error) || productCosts.failed,
  };
}

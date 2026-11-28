// CSV files the owner (or their accountant) opens in Excel or Google Sheets.
import { formatPercent, type GstMode } from "@toyshop/shared";
import { formatDay, indiaDay, type MoneyRange } from "./periods";
import type { MoneyReport, OrderMoney } from "./report";

// Money goes out as plain rupees ("1299.50"), so spreadsheets can add it up.
type Cell = string | number | null | undefined | { paise: number | null };

const money = (paise: number | null): Cell => ({ paise });

// Text that starts like a formula (= + - @) gets an apostrophe in front, so a
// spreadsheet shows it as text instead of running it. Customer names and
// addresses are typed by shoppers, so this matters.
export function csvCell(value: Cell): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") return value.paise === null ? "" : (value.paise / 100).toFixed(2);
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  let text = value;
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

// A byte-order mark first so Excel reads Tamil and Hindi names correctly.
export function toCsv(rows: Cell[][]): string {
  return `﻿${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

export const CSV_TYPES = [
  { id: "orders", label: "Orders", icon: "📦", hint: "One row per order" },
  { id: "items", label: "Toys sold", icon: "🧾", hint: "One row per toy in each order" },
  { id: "toys", label: "Toy totals", icon: "🏆", hint: "Each toy, added up" },
  { id: "gst", label: "GST summary", icon: "🏛️", hint: "By GST rate, state and HSN" },
] as const;

export type CsvType = (typeof CSV_TYPES)[number]["id"];

export function isCsvType(value: unknown): value is CsvType {
  return CSV_TYPES.some((type) => type.id === value);
}

const yesNo = (value: boolean) => (value ? "Yes" : "No");
const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const indiaTime = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });

const STATUS_NAMES: Record<string, string> = {
  pending_payment: "Waiting for payment",
  placed: "Placed",
  packed: "Packed",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

function orderCells(entry: OrderMoney): Cell[] {
  const { order } = entry;
  return [
    order.invoiceNumber ?? order.orderNumber,
    order.orderNumber,
    indiaDay(order.placedAt),
    indiaTime(order.placedAt),
  ];
}

function ordersCsv(report: MoneyReport): Cell[][] {
  return [
    [
      "Invoice no", "Order no", "Date", "Time", "Customer", "City", "State", "Pincode",
      "Payment", "Payment status", "Order status", "Return", "Counted in sales",
      "Toys (₹)", "Delivery (₹)", "Total (₹)", "Taxable value (₹)", "CGST (₹)", "SGST (₹)", "IGST (₹)",
      "Cost of toys (₹)", "Profit (₹)", "Toys without cost price",
    ],
    ...report.orders.map((entry) => {
      const { order } = entry;
      return [
        ...orderCells(entry),
        order.shipName,
        order.shipCity,
        order.shipState,
        order.shipPincode,
        order.paymentMethod === "cod" ? "Cash on delivery" : "Online",
        capitalise(order.paymentStatus),
        STATUS_NAMES[order.status] ?? order.status,
        order.returnStatus === "none" ? "" : capitalise(order.returnStatus),
        yesNo(entry.counted),
        money(order.subtotalPaise),
        money(order.deliveryPaise),
        money(order.totalPaise),
        money(entry.taxablePaise),
        money(entry.cgstPaise),
        money(entry.sgstPaise),
        money(entry.igstPaise),
        money(entry.costPaise),
        money(entry.profitPaise),
        entry.uncostedUnits,
      ];
    }),
  ];
}

function itemsCsv(report: MoneyReport): Cell[][] {
  const rows: Cell[][] = [
    [
      "Invoice no", "Order no", "Date", "Time", "Item", "HSN/SAC", "GST rate (%)", "Qty",
      "Price each (₹)", "Amount (₹)", "Taxable value (₹)", "CGST (₹)", "SGST (₹)", "IGST (₹)",
      "Cost each (₹)", "Cost (₹)", "Profit (₹)", "Place of supply", "Counted in sales",
    ],
  ];
  for (const entry of report.orders) {
    for (const line of entry.lines) {
      rows.push([
        ...orderCells(entry),
        line.name,
        line.hsn,
        line.rate,
        line.quantity,
        money(line.unitPaise),
        money(line.totalPaise),
        money(line.taxablePaise),
        money(line.cgstPaise),
        money(line.sgstPaise),
        money(line.igstPaise),
        money(line.item?.unitCostPaise ?? null),
        money(line.costPaise),
        money(line.profitPaise),
        entry.order.shipState,
        yesNo(entry.counted),
      ]);
    }
  }
  return rows;
}

function toysCsv(report: MoneyReport): Cell[][] {
  return [
    ["Toy", "Sold", "Sales (₹)", "Sold with a cost price", "Cost (₹)", "Profit (₹)", "Margin"],
    ...report.bestSellers.map((toy) => [
      toy.name,
      toy.units,
      money(toy.salesPaise),
      toy.costedUnits,
      money(toy.costedUnits ? toy.costPaise : null),
      money(toy.costedUnits ? toy.profitPaise : null),
      toy.marginPercent === null ? "" : formatPercent(toy.marginPercent),
    ]),
  ];
}

const MODE_NAMES: Record<GstMode, string> = {
  none: "Not registered for GST (no GST charged)",
  regular: "Regular GST",
  composition: "Composition scheme",
};

function gstCsv(report: MoneyReport, range: MoneyRange): Cell[][] {
  const { gst } = report;
  const amounts = (row: MoneyReport["gst"]["totals"]) => [
    money(row.taxablePaise),
    money(row.cgstPaise),
    money(row.sgstPaise),
    money(row.igstPaise),
    money(row.taxPaise),
    money(row.totalPaise),
  ];
  const header = ["Taxable value (₹)", "CGST (₹)", "SGST (₹)", "IGST (₹)", "Total GST (₹)", "Total sales (₹)"];
  const rows: Cell[][] = [
    ["GST summary", `${formatDay(range.from)} to ${formatDay(range.to)}`],
    ["GST registration", MODE_NAMES[gst.mode]],
    ["Orders counted", report.totals.orders],
    ["Total sales (₹)", money(gst.turnoverPaise)],
    ["Sales to other states (₹)", money(gst.interStatePaise)],
  ];
  if (gst.mode === "composition") rows.push(["Composition tax at 1% (₹)", money(gst.compositionTaxPaise)]);
  rows.push(
    [],
    ["By GST rate"],
    ["GST rate (%)", ...header],
    ...gst.byRate.map((row) => [row.rate, ...amounts(row)]),
    ["Total", ...amounts(gst.totals)],
    [],
    ["By place of supply (state)"],
    ["State", "Orders", ...header],
    ...gst.byState.map((row) => [row.state, row.orders, ...amounts(row)]),
    [],
    ["By HSN/SAC code"],
    ["HSN/SAC", "GST rate (%)", "Qty", ...header],
    ...gst.byHsn.map((row) => [row.hsn, row.rate, row.quantity, ...amounts(row)]),
  );
  return rows;
}

export function moneyCsv(type: CsvType, report: MoneyReport, range: MoneyRange): string {
  switch (type) {
    case "orders":
      return toCsv(ordersCsv(report));
    case "items":
      return toCsv(itemsCsv(report));
    case "toys":
      return toCsv(toysCsv(report));
    case "gst":
      return toCsv(gstCsv(report, range));
  }
}

// e.g. "toy-shop-orders-2026-11-01-to-2026-11-28.csv"
export function csvFileName(type: CsvType, range: MoneyRange): string {
  const days = range.from === range.to ? range.from : `${range.from}-to-${range.to}`;
  return `toy-shop-${type === "items" ? "toys-sold" : type === "toys" ? "toy-totals" : type}-${days}.csv`;
}

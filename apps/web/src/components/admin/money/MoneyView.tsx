import Link from "next/link";
import type { ReactNode } from "react";
import { formatPaise, formatPercent, splitCgstSgst } from "@toyshop/shared";
import { buttonClasses, Card, TobySays } from "@/components/ui";
import { cn } from "@/lib/cn";
import { CSV_TYPES } from "@/lib/money/csv";
import type { MoneyData } from "@/lib/money/load";
import { rangeQuery, type MoneyRange } from "@/lib/money/periods";
import type { GstRow, MoneyReport } from "@/lib/money/report";
import { PeriodPicker } from "./PeriodPicker";
import { SalesChart } from "./SalesChart";

const BEST_SELLERS_SHOWN = 10;

// The Money page: sales, profit, best sellers, GST and downloads for one period.
export function MoneyView({
  range,
  data,
  today,
}: {
  range: MoneyRange;
  data: Pick<MoneyData, "report" | "costsReady" | "failed">;
  today: string;
}) {
  const { report, costsReady, failed } = data;
  const { totals } = report;
  const query = new URLSearchParams(rangeQuery(range)).toString();
  const hasProfit = costsReady && totals.profitBasePaise > 0;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-3xl sm:text-4xl">💰 Money</h1>
        <p className="text-ink-soft">Sales, profit and GST for any period. Only you can see this page.</p>
      </div>

      {!costsReady && (
        <Card role="alert" className="flex flex-col gap-1 border-bubblegum-dark/40 bg-bubblegum/15">
          <h2 className="text-xl">🛠️ One more step to see your profit</h2>
          <p>
            Open <strong>Supabase → SQL Editor</strong>, then paste and run <code>0009_money.sql</code> from the{" "}
            <code>supabase/migrations</code> folder. After that you can add cost prices to your toys. Sales and GST below
            already work.
          </p>
        </Card>
      )}

      <PeriodPicker range={range} today={today} />

      {failed && (
        <p role="alert" className="rounded-2xl bg-bubblegum/15 px-4 py-3 font-bold text-bubblegum-dark">
          Couldn&apos;t read all your orders just now, so these numbers may be incomplete. Please refresh the page.
        </p>
      )}

      {totals.orders === 0 ? (
        <Card>
          <TobySays title="No sales in these days yet">
            Orders show up here as soon as they&apos;re placed. Try a longer period above.
          </TobySays>
          <ExcludedNote report={report} />
        </Card>
      ) : (
        <>
          <ul className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Stat icon="💰" label="Sales" value={formatPaise(totals.salesPaise)}>
              Toys {formatPaise(totals.toySalesPaise)} + delivery {formatPaise(totals.deliveryPaise)}
            </Stat>
            <Stat icon="📈" label="Profit on toys" value={hasProfit ? formatPaise(totals.profitPaise) : "–"}>
              {hasProfit && totals.marginPercent !== null ? (
                <>{formatPercent(totals.marginPercent)} margin</>
              ) : costsReady ? (
                <Link href="/admin/products?cost=missing" className="font-bold text-sky-dark underline underline-offset-2">
                  Add cost prices to see it
                </Link>
              ) : (
                "Needs the database update above"
              )}
            </Stat>
            <Stat icon="📦" label="Orders" value={String(totals.orders)}>
              {totals.units} toy{totals.units === 1 ? "" : "s"} sold
            </Stat>
            <Stat icon="🧺" label="Average order" value={formatPaise(totals.averageOrderPaise)}>
              per order
            </Stat>
          </ul>

          <Notes report={report} costsReady={costsReady} />

          <Card className="flex flex-col gap-4">
            <h2 className="text-2xl">📊 Sales per {report.chart.unit}</h2>
            <SalesChart points={report.chart.points} unit={report.chart.unit} showProfit={hasProfit} />
          </Card>

          <BestSellers report={report} showProfit={costsReady} query={query} />

          <GstSummary report={report} query={query} />
        </>
      )}

      <Card className="flex flex-col gap-4">
        <div>
          <h2 className="text-2xl">⬇️ Download for Excel or Google Sheets</h2>
          <p className="text-ink-soft">CSV files for the same days as above — handy for your accountant.</p>
        </div>
        <ul className="flex flex-wrap gap-3">
          {CSV_TYPES.map((type) => (
            <li key={type.id}>
              <a href={`/admin/money/export?type=${type.id}&${query}`} download className={buttonClasses("secondary")}>
                <span aria-hidden>{type.icon}</span> {type.label}
              </a>
              <span className="mt-1 block text-center text-xs text-ink-soft">{type.hint}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

function Stat({ icon, label, value, children }: { icon: string; label: string; value: string; children?: ReactNode }) {
  return (
    <li>
      <Card className="flex h-full flex-col gap-1 p-4">
        <span className="text-2xl" aria-hidden>
          {icon}
        </span>
        <span className="text-sm font-bold text-ink-soft">{label}</span>
        <span className="font-heading text-3xl">{value}</span>
        {children && <span className="text-sm text-ink-soft">{children}</span>}
      </Card>
    </li>
  );
}

function ExcludedNote({ report }: { report: MoneyReport }) {
  const { cancelled, returned } = report;
  if (!cancelled.orders && !returned.orders) return null;
  const parts = [
    cancelled.orders ? `${cancelled.orders} cancelled (${formatPaise(cancelled.paise)})` : "",
    returned.orders ? `${returned.orders} returned (${formatPaise(returned.paise)})` : "",
  ].filter(Boolean);
  return (
    <p className="text-sm text-ink-soft">
      Not counted as sales: {parts.join(" and ")} order{cancelled.orders + returned.orders === 1 ? "" : "s"}.
    </p>
  );
}

function Notes({ report, costsReady }: { report: MoneyReport; costsReady: boolean }) {
  const { totals, gst } = report;
  const howProfit =
    gst.mode === "regular"
      ? "Profit is worked out without GST: the GST on your invoices goes to the government, and the GST on your suppliers' bills is claimed back."
      : gst.mode === "composition"
        ? "Profit is what customers paid for the toys, minus the 1% composition tax and what you paid for them."
        : "Profit is what customers paid for the toys minus what you paid for them.";
  return (
    <div className="flex flex-col gap-2">
      {costsReady && totals.uncostedUnits > 0 && (
        <Link
          href="/admin/products?cost=missing"
          className="rounded-2xl bg-sunshine/30 px-4 py-3 font-bold hover:bg-sunshine/50"
        >
          🏷️ {totals.uncostedUnits} toy{totals.uncostedUnits === 1 ? "" : "s"} sold ({formatPaise(totals.uncostedSalesPaise)}){" "}
          {totals.uncostedUnits === 1 ? "has" : "have"} no cost price, so the profit leaves {totals.uncostedUnits === 1 ? "it" : "them"} out.
          Add cost prices →
        </Link>
      )}
      {totals.codPendingOrders > 0 && (
        <p className="rounded-2xl bg-white/70 px-4 py-3">
          💵 {formatPaise(totals.codPendingPaise)} is cash on delivery still to collect ({totals.codPendingOrders} order
          {totals.codPendingOrders === 1 ? "" : "s"} not delivered yet).
        </p>
      )}
      <p className="text-sm text-ink-soft">
        {howProfit} Delivery charges aren&apos;t part of the profit, because your courier costs aren&apos;t recorded here.
      </p>
      <ExcludedNote report={report} />
    </div>
  );
}

function BestSellers({ report, showProfit, query }: { report: MoneyReport; showProfit: boolean; query: string }) {
  const toys = report.bestSellers.slice(0, BEST_SELLERS_SHOWN);
  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 className="text-2xl">🏆 Best sellers</h2>
        {report.bestSellers.length > BEST_SELLERS_SHOWN && (
          <a href={`/admin/money/export?type=toys&${query}`} download className="text-sm font-bold text-sky-dark underline underline-offset-2">
            All {report.bestSellers.length} toys (CSV)
          </a>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[32rem] text-left">
          <thead className="text-sm text-ink-soft">
            <tr>
              <th className="py-2 pr-2">#</th>
              <th className="py-2 pr-2">Toy</th>
              <th className="py-2 pr-2 text-right">Sold</th>
              <th className="py-2 pr-2 text-right">Sales</th>
              {showProfit && <th className="py-2 pr-2 text-right">Profit</th>}
              {showProfit && <th className="py-2 text-right">Margin</th>}
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {toys.map((toy, index) => (
              <tr key={toy.key} className="border-t border-ink/10">
                <td className="py-2 pr-2 font-heading text-lg">{index + 1}</td>
                <td className="py-2 pr-2 font-bold">
                  {toy.productId ? (
                    <Link href={`/admin/products/${toy.productId}`} className="hover:underline">
                      {toy.name}
                    </Link>
                  ) : (
                    toy.name
                  )}
                </td>
                <td className="py-2 pr-2 text-right">{toy.units}</td>
                <td className="py-2 pr-2 text-right">{formatPaise(toy.salesPaise)}</td>
                {showProfit && (
                  <td className="py-2 pr-2 text-right">
                    {toy.costedUnits ? formatPaise(toy.profitPaise) : <span className="text-ink-soft">no cost price</span>}
                    {toy.costedUnits > 0 && toy.costedUnits < toy.units && (
                      <span className="block text-xs text-ink-soft">
                        for {toy.costedUnits} of {toy.units}
                      </span>
                    )}
                  </td>
                )}
                {showProfit && (
                  <td className={cn("py-2 text-right", (toy.marginPercent ?? 0) < 0 && "font-bold text-bubblegum-dark")}>
                    {toy.marginPercent === null ? "–" : formatPercent(toy.marginPercent)}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

type GstTableRow = GstRow & { key: string; label: ReactNode; extra?: ReactNode };

function GstTable({ rows, firstLabel, extraLabel }: { rows: GstTableRow[]; firstLabel: string; extraLabel?: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[36rem] text-left text-sm">
        <thead className="text-ink-soft">
          <tr>
            <th className="py-2 pr-2">{firstLabel}</th>
            {extraLabel && <th className="py-2 pr-2 text-right">{extraLabel}</th>}
            <th className="py-2 pr-2 text-right">Taxable value</th>
            <th className="py-2 pr-2 text-right">CGST</th>
            <th className="py-2 pr-2 text-right">SGST</th>
            <th className="py-2 pr-2 text-right">IGST</th>
            <th className="py-2 text-right">Total</th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {rows.map((row) => (
            <tr key={row.key} className="border-t border-ink/10">
              <td className="py-1.5 pr-2 font-bold">{row.label}</td>
              {extraLabel && <td className="py-1.5 pr-2 text-right">{row.extra}</td>}
              <td className="py-1.5 pr-2 text-right">{formatPaise(row.taxablePaise)}</td>
              <td className="py-1.5 pr-2 text-right">{formatPaise(row.cgstPaise)}</td>
              <td className="py-1.5 pr-2 text-right">{formatPaise(row.sgstPaise)}</td>
              <td className="py-1.5 pr-2 text-right">{formatPaise(row.igstPaise)}</td>
              <td className="py-1.5 text-right">{formatPaise(row.totalPaise)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StateTable({ report }: { report: MoneyReport }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[24rem] text-left text-sm">
        <thead className="text-ink-soft">
          <tr>
            <th className="py-2 pr-2">State</th>
            <th className="py-2 pr-2 text-right">Orders</th>
            <th className="py-2 text-right">Sales</th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {report.gst.byState.map((row) => (
            <tr key={row.state} className="border-t border-ink/10">
              <td className="py-1.5 pr-2 font-bold">
                {row.state}
                {!row.interState && <span className="ml-2 font-normal text-ink-soft">(your state)</span>}
              </td>
              <td className="py-1.5 pr-2 text-right">{row.orders}</td>
              <td className="py-1.5 text-right">{formatPaise(row.totalPaise)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function GstSummary({ report, query }: { report: MoneyReport; query: string }) {
  const { gst } = report;
  const download = (
    <a href={`/admin/money/export?type=gst&${query}`} download className={buttonClasses("ghost", "sm")}>
      ⬇️ GST summary (CSV)
    </a>
  );

  if (gst.mode === "regular") {
    const { totals } = gst;
    return (
      <Card className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="text-2xl">🏛️ GST on your invoices</h2>
          {download}
        </div>
        <p className="text-lg">
          <strong>{formatPaise(totals.taxPaise)}</strong> GST on sales of {formatPaise(totals.totalPaise)} (taxable value{" "}
          {formatPaise(totals.taxablePaise)}): CGST {formatPaise(totals.cgstPaise)} · SGST {formatPaise(totals.sgstPaise)} · IGST{" "}
          {formatPaise(totals.igstPaise)}
        </p>
        <h3 className="font-heading text-lg">By GST rate</h3>
        <GstTable firstLabel="Rate" rows={gst.byRate.map((row) => ({ ...row, key: String(row.rate), label: `${row.rate}%` }))} />
        <h3 className="font-heading text-lg">By state (place of supply)</h3>
        <GstTable
          firstLabel="State"
          extraLabel="Orders"
          rows={gst.byState.map((row) => ({ ...row, key: row.state, label: row.state, extra: row.orders }))}
        />
        <h3 className="font-heading text-lg">By HSN / SAC code</h3>
        <GstTable
          firstLabel="HSN · rate"
          extraLabel="Qty"
          rows={gst.byHsn.map((row) => ({ ...row, key: `${row.hsn}-${row.rate}`, label: `${row.hsn} · ${row.rate}%`, extra: row.quantity }))}
        />
        <p className="text-sm text-ink-soft">
          These numbers come straight from your invoices (cancelled and returned orders are left out). Share them, or the
          download, with your accountant for GSTR-1 and GSTR-3B. GST you paid to suppliers (input tax credit) isn&apos;t
          recorded here.
        </p>
      </Card>
    );
  }

  if (gst.mode === "composition") {
    const split = splitCgstSgst(gst.compositionTaxPaise);
    return (
      <Card className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="text-2xl">🏛️ Composition scheme</h2>
          {download}
        </div>
        <p className="text-lg">
          Sales in these days: <strong>{formatPaise(gst.turnoverPaise)}</strong>. Composition tax at 1%:{" "}
          <strong>{formatPaise(gst.compositionTaxPaise)}</strong> (CGST {formatPaise(split.cgstPaise)} · SGST{" "}
          {formatPaise(split.sgstPaise)}).
        </p>
        {gst.interStateOrders > 0 && (
          <p role="alert" className="rounded-2xl bg-orange/20 px-4 py-3">
            ⚠️ {gst.interStateOrders} order{gst.interStateOrders === 1 ? "" : "s"} ({formatPaise(gst.interStatePaise)}) went to
            other states. Shops in the composition scheme usually can&apos;t sell to other states — please check with your
            accountant.
          </p>
        )}
        <StateTable report={report} />
        <p className="text-sm text-ink-soft">
          Composition tax is usually paid every quarter (form CMP-08). 1% is the rate for shops that buy and sell goods;
          your accountant can confirm it for you.
        </p>
      </Card>
    );
  }

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 className="text-2xl">🏛️ GST</h2>
        {download}
      </div>
      <p className="text-lg">
        You&apos;re not registered for GST, so your invoices don&apos;t charge GST. Sales in these days:{" "}
        <strong>{formatPaise(gst.turnoverPaise)}</strong>
        {gst.interStateOrders > 0 && (
          <>
            , of which {formatPaise(gst.interStatePaise)} ({gst.interStateOrders} order{gst.interStateOrders === 1 ? "" : "s"})
            went to other states
          </>
        )}
        .
      </p>
      <StateTable report={report} />
      <p className="text-sm text-ink-soft">
        Shops usually have to register for GST once their sales in a financial year pass ₹40 lakh (less in a few states),
        and shops that send goods to other states usually have to register whatever their sales. Your accountant can tell
        you what applies to you.{" "}
        <Link href={{ query: { period: "fy" } }} className="font-bold text-sky-dark underline underline-offset-2">
          See this financial year
        </Link>
      </p>
    </Card>
  );
}

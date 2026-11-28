import { formatPaise } from "@toyshop/shared";
import { cn } from "@/lib/cn";
import type { ChartPoint } from "@/lib/money/report";

const compact = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });

// ₹1.5K, ₹2.5L, ₹1Cr — short enough for the side of the chart.
function compactRupees(paise: number): string {
  return `₹${compact.format(paise / 100)}`;
}

// A round top for the chart (in paise) and the lines to draw across it.
function scaleFor(maxPaise: number): { top: number; ticks: number[] } {
  const maxRupees = Math.max(maxPaise / 100, 1);
  const rough = maxRupees / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * power).find((candidate) => candidate >= rough) ?? 10 * power;
  const ticks = [0, 1, 2, 3, 4].map((index) => Math.round(index * step * 100));
  return { top: ticks[4], ticks };
}

function orderCount(orders: number) {
  return `${orders} order${orders === 1 ? "" : "s"}`;
}

// Sales for each day (or month) of the chosen period, as columns. Hovering or
// tabbing to a column shows its numbers; the same numbers are in the table below.
export function SalesChart({ points, unit, showProfit }: { points: ChartPoint[]; unit: "day" | "month"; showProfit: boolean }) {
  const { top, ticks } = scaleFor(Math.max(0, ...points.map((point) => point.salesPaise)));
  const labelEvery = Math.max(1, Math.ceil(points.length / 6));
  const best = points.reduce<ChartPoint | null>((winner, point) => (point.salesPaise > (winner?.salesPaise ?? 0) ? point : winner), null);
  const height = (paise: number) => `${Math.min(100, (paise / top) * 100)}%`;

  return (
    <figure className="flex flex-col gap-3">
      <div className="flex gap-2">
        <div className="relative h-48 w-14 shrink-0 text-right text-xs text-ink-soft tabular-nums" aria-hidden>
          {ticks.map((tick) => (
            <span key={tick} className="absolute right-0 translate-y-1/2" style={{ bottom: height(tick) }}>
              {compactRupees(tick)}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative h-48">
            {ticks.map((tick) => (
              <div key={tick} className="absolute inset-x-0 border-t border-ink/10" style={{ bottom: height(tick) }} aria-hidden />
            ))}
            <ol className="absolute inset-0 flex items-end gap-0.5" aria-label={`Sales per ${unit}`}>
              {points.map((point, index) => {
                const where = index < points.length / 4 ? "left-0" : index >= (points.length * 3) / 4 ? "right-0" : "left-1/2 -translate-x-1/2";
                const summary = `${point.label}: ${formatPaise(point.salesPaise)} from ${orderCount(point.orders)}${
                  showProfit && point.orders ? `, profit ${formatPaise(point.profitPaise)}` : ""
                }`;
                return (
                  <li
                    key={point.key}
                    tabIndex={0}
                    aria-label={summary}
                    className="group relative flex h-full min-w-0 flex-1 items-end justify-center rounded-sm outline-none focus-visible:bg-sky/15"
                  >
                    {point.salesPaise > 0 && (
                      <span
                        className="block min-h-0.5 w-full max-w-6 rounded-t-[4px] bg-sky-dark transition-opacity group-hover:opacity-75 group-focus-visible:opacity-75"
                        style={{ height: height(point.salesPaise) }}
                      />
                    )}
                    <span
                      role="tooltip"
                      className={cn(
                        "pointer-events-none absolute z-10 mb-2 hidden w-max max-w-56 rounded-2xl bg-ink px-3 py-2 text-left text-xs text-white shadow-soft group-hover:block group-focus-visible:block",
                        where,
                      )}
                      style={{ bottom: height(point.salesPaise) }}
                    >
                      <strong className="block text-sm">{formatPaise(point.salesPaise)}</strong>
                      <span className="block">
                        {point.label} · {orderCount(point.orders)}
                      </span>
                      {showProfit && point.orders > 0 && <span className="block">Profit {formatPaise(point.profitPaise)}</span>}
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>
          <div className="relative mt-1 h-5 text-xs text-ink-soft" aria-hidden>
            {points.map((point, index) =>
              index % labelEvery === 0 ? (
                <span
                  key={point.key}
                  className="absolute -translate-x-1/2 whitespace-nowrap"
                  style={{ left: `${((index + 0.5) / points.length) * 100}%` }}
                >
                  {point.shortLabel}
                </span>
              ) : null,
            )}
          </div>
        </div>
      </div>

      {best && (
        <figcaption className="text-sm text-ink-soft">
          Best {unit}: <strong className="text-ink">{best.label}</strong> · {formatPaise(best.salesPaise)} from{" "}
          {orderCount(best.orders)}
        </figcaption>
      )}

      <details>
        <summary className="cursor-pointer text-sm font-bold text-sky-dark">See these numbers as a table</summary>
        <div className="mt-2 max-h-80 overflow-auto rounded-2xl border-2 border-ink/10">
          <table className="w-full text-sm tabular-nums">
            <thead className="sticky top-0 bg-cream text-left">
              <tr>
                <th className="px-3 py-2">{unit === "day" ? "Day" : "Month"}</th>
                <th className="px-3 py-2 text-right">Orders</th>
                <th className="px-3 py-2 text-right">Sales</th>
                {showProfit && <th className="px-3 py-2 text-right">Profit</th>}
              </tr>
            </thead>
            <tbody>
              {points.map((point) => (
                <tr key={point.key} className="border-t border-ink/10">
                  <td className="px-3 py-1.5">{point.label}</td>
                  <td className="px-3 py-1.5 text-right">{point.orders}</td>
                  <td className="px-3 py-1.5 text-right">{formatPaise(point.salesPaise)}</td>
                  {showProfit && <td className="px-3 py-1.5 text-right">{point.orders ? formatPaise(point.profitPaise) : "–"}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

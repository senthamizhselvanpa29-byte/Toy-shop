import Link from "next/link";
import { Button, Input } from "@/components/ui";
import { cn } from "@/lib/cn";
import { formatRange, PERIODS, type MoneyRange } from "@/lib/money/periods";

// Quick periods as chips, plus "choose dates". Everything below follows the
// chosen period, downloads included.
export function PeriodPicker({ range, today }: { range: MoneyRange; today: string }) {
  return (
    <div className="flex flex-col gap-3">
      <nav aria-label="Period">
        <ul className="flex gap-2 overflow-x-auto pb-1">
          {PERIODS.map((period) => {
            const active = range.period === period.id;
            return (
              <li key={period.id} className="shrink-0">
                <Link
                  href={{ query: { period: period.id } }}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "block whitespace-nowrap rounded-full px-4 py-2 font-bold",
                    active ? "bg-ink text-white" : "bg-white text-ink shadow-soft hover:bg-sunshine/40",
                  )}
                >
                  {period.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <details open={range.period === "custom" || Boolean(range.error)} className="rounded-2xl bg-white/60 px-4 py-2">
        <summary className="cursor-pointer font-bold text-sky-dark">📅 Choose dates</summary>
        <form className="mt-3 flex flex-wrap items-end gap-3 pb-2">
          <label className="flex flex-col gap-1 text-sm font-bold">
            From
            <Input type="date" name="from" defaultValue={range.from} max={today} required className="w-44" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-bold">
            To
            <Input type="date" name="to" defaultValue={range.to} max={today} required className="w-44" />
          </label>
          <Button type="submit" variant="secondary">
            Show
          </Button>
        </form>
      </details>

      <p className="text-ink-soft">
        <strong className="text-ink">{range.label}</strong> · {formatRange(range)}
      </p>
      {range.error && (
        <p role="alert" className="rounded-2xl bg-orange/20 px-4 py-3 font-bold">
          {range.error}
        </p>
      )}
    </div>
  );
}

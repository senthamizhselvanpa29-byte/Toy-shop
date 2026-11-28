// Time periods for the Money page, in India time (UTC+5:30 all year round),
// whatever time zone the server runs in.

const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
// Longest custom range, so one page never has to add up years of orders.
const MAX_DAYS = 3 * 366;

export const PERIODS = [
  { id: "today", label: "Today" },
  { id: "7d", label: "Last 7 days" },
  { id: "month", label: "This month" },
  { id: "last-month", label: "Last month" },
  { id: "quarter", label: "This quarter" },
  { id: "last-quarter", label: "Last quarter" },
  { id: "fy", label: "This financial year" },
  { id: "last-fy", label: "Last financial year" },
] as const;

export type PeriodId = (typeof PERIODS)[number]["id"] | "custom";

export const DEFAULT_PERIOD: PeriodId = "month";

// A calendar day in India, e.g. "2026-11-28".
export type Day = string;

export type MoneyRange = {
  period: PeriodId;
  label: string;
  // First and last day, both included.
  from: Day;
  to: Day;
  days: number;
  // The same days as moments in time, for the database: start ≤ t < end.
  startIso: string;
  endIso: string;
  // Set when custom dates couldn't be used (this month is shown instead).
  error?: string;
};

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function dayMs(day: Day): number {
  const [year, month, date] = day.split("-").map(Number);
  return Date.UTC(year, month - 1, date);
}

function fromMs(ms: number): Day {
  return new Date(ms).toISOString().slice(0, 10);
}

export function isDay(value: unknown): value is Day {
  return typeof value === "string" && DAY_PATTERN.test(value) && fromMs(dayMs(value)) === value;
}

// The day it is in India at that moment.
export function indiaDay(at: Date | string): Day {
  return fromMs(new Date(at).getTime() + IST_OFFSET_MS);
}

export function addDays(day: Day, count: number): Day {
  return fromMs(dayMs(day) + count * DAY_MS);
}

// The first day of the month `count` months after the month of `day`.
function monthStart(day: Day, count = 0): Day {
  const [year, month] = day.split("-").map(Number);
  return fromMs(Date.UTC(year, month - 1 + count, 1));
}

// Quarters run Apr–Jun, Jul–Sep, Oct–Dec and Jan–Mar.
function quarterStart(day: Day): Day {
  const [year, month] = day.split("-").map(Number);
  return fromMs(Date.UTC(year, Math.floor((month - 1) / 3) * 3, 1));
}

// India's financial year starts on 1 April.
function financialYearStart(day: Day): Day {
  const [year, month] = day.split("-").map(Number);
  return `${month >= 4 ? year : year - 1}-04-01`;
}

// Midnight in India at the start of `day`, as a UTC timestamp.
function indiaMidnightIso(day: Day): string {
  return new Date(dayMs(day) - IST_OFFSET_MS).toISOString();
}

function daysBetween(from: Day, to: Day): number {
  return Math.round((dayMs(to) - dayMs(from)) / DAY_MS) + 1;
}

function build(period: PeriodId, label: string, from: Day, to: Day, error?: string): MoneyRange {
  return {
    period,
    label,
    from,
    to,
    days: daysBetween(from, to),
    startIso: indiaMidnightIso(from),
    endIso: indiaMidnightIso(addDays(to, 1)),
    ...(error ? { error } : {}),
  };
}

// Which days the Money page (and its downloads) cover, from the address:
// ?period=last-month, or ?from=2026-04-01&to=2026-06-30 for chosen dates.
// Periods that are still going (this month, this year…) end today.
export function resolveRange(
  input: { period?: string; from?: string; to?: string },
  now: Date = new Date(),
): MoneyRange {
  const today = indiaDay(now);
  const preset = PERIODS.find((item) => item.id === input.period);

  if (!preset && (input.from || input.to || input.period === "custom")) {
    let from = input.from;
    let to = input.to || today;
    if (isDay(from) && isDay(to)) {
      if (from > to) [from, to] = [to, from];
      if (to > today) to = today;
      if (from <= to && daysBetween(from, to) <= MAX_DAYS) {
        return build("custom", "Chosen dates", from, to);
      }
      return { ...monthRange(today), error: "Please choose dates up to today, at most 3 years apart." };
    }
    return { ...monthRange(today), error: "Those dates didn't look right, so this month is shown instead." };
  }

  switch (preset?.id ?? DEFAULT_PERIOD) {
    case "today":
      return build("today", "Today", today, today);
    case "7d":
      return build("7d", "Last 7 days", addDays(today, -6), today);
    case "last-month":
      return build("last-month", "Last month", monthStart(today, -1), addDays(monthStart(today), -1));
    case "quarter":
      return build("quarter", "This quarter", quarterStart(today), today);
    case "last-quarter": {
      const start = quarterStart(today);
      return build("last-quarter", "Last quarter", monthStart(start, -3), addDays(start, -1));
    }
    case "fy":
      return build("fy", "This financial year", financialYearStart(today), today);
    case "last-fy": {
      const start = financialYearStart(today);
      return build("last-fy", "Last financial year", monthStart(start, -12), addDays(start, -1));
    }
    default:
      return monthRange(today);
  }
}

function monthRange(today: Day): MoneyRange {
  return build("month", "This month", monthStart(today), today);
}

// The address parts that select this range (for links and downloads).
export function rangeQuery(range: MoneyRange): Record<string, string> {
  return range.period === "custom" ? { from: range.from, to: range.to } : { period: range.period };
}

const dayFormat = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const shortDayFormat = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const monthFormat = new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });

// "28 Nov 2026"
export function formatDay(day: Day): string {
  return dayFormat.format(dayMs(day));
}

// "1 Nov 2026 – 28 Nov 2026", or one day on its own.
export function formatRange(range: Pick<MoneyRange, "from" | "to">): string {
  return range.from === range.to ? formatDay(range.from) : `${formatDay(range.from)} – ${formatDay(range.to)}`;
}

export type Bucket = { key: string; label: string; shortLabel: string };

// Bars for the sales chart: one per day for up to two months, else one per month.
export function chartBuckets(range: Pick<MoneyRange, "from" | "to" | "days">): { unit: "day" | "month"; buckets: Bucket[] } {
  if (range.days <= 62) {
    const buckets: Bucket[] = [];
    for (let day = range.from; day <= range.to; day = addDays(day, 1)) {
      buckets.push({ key: day, label: formatDay(day), shortLabel: shortDayFormat.format(dayMs(day)) });
    }
    return { unit: "day", buckets };
  }
  const buckets: Bucket[] = [];
  for (let month = monthStart(range.from); month <= range.to; month = monthStart(month, 1)) {
    const label = monthFormat.format(dayMs(month));
    buckets.push({ key: month.slice(0, 7), label, shortLabel: label.split(" ")[0] });
  }
  return { unit: "month", buckets };
}

// Which chart bar an order placed at `placedAt` belongs to.
export function bucketKey(placedAt: string, unit: "day" | "month"): string {
  const day = indiaDay(placedAt);
  return unit === "day" ? day : day.slice(0, 7);
}

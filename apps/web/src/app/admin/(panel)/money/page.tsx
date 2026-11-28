import { MoneyView } from "@/components/admin/money/MoneyView";
import { loadMoney } from "@/lib/money/load";
import { indiaDay, resolveRange } from "@/lib/money/periods";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function MoneyPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string; from?: string; to?: string }>;
}) {
  const range = resolveRange(await searchParams);
  const data = await loadMoney(await createClient(), range);
  return <MoneyView range={range} data={data} today={indiaDay(new Date())} />;
}

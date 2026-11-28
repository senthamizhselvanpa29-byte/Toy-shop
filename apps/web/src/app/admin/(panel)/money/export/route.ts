import { NextResponse, type NextRequest } from "next/server";
import { getViewer } from "@/lib/auth";
import { csvFileName, isCsvType, moneyCsv } from "@/lib/money/csv";
import { loadMoney } from "@/lib/money/load";
import { resolveRange } from "@/lib/money/periods";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// CSV downloads from the Money page: /admin/money/export?type=orders&period=last-month
export async function GET(request: NextRequest) {
  const viewer = await getViewer();
  if (viewer.status !== "owner") {
    return new NextResponse("Only the shop owner can download this.", { status: 403 });
  }

  const params = request.nextUrl.searchParams;
  const type = params.get("type");
  if (!isCsvType(type)) return new NextResponse("Unknown download.", { status: 404 });

  const range = resolveRange({
    period: params.get("period") ?? undefined,
    from: params.get("from") ?? undefined,
    to: params.get("to") ?? undefined,
  });
  const { report, failed } = await loadMoney(await createClient(), range);
  if (failed) {
    return new NextResponse("Couldn't read all your orders just now. Please try again.", { status: 503 });
  }

  return new NextResponse(moneyCsv(type, report, range), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${csvFileName(type, range)}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

import { CATEGORY_LABEL, SPLIT_TYPE_LABEL } from "@/lib/constants";
import { dayLabel } from "@/lib/format";
import { minorDigits } from "@/lib/money";
import { getSessionUser } from "@/server/session";
import { loadTripView } from "@/server/trip-data";

export const dynamic = "force-dynamic";

/** Quote a CSV cell; neutralise spreadsheet formulas (CSV injection). */
function cell(value: string | number | null | undefined) {
  if (value === null || value === undefined) return "";
  let s = String(value);
  const isNumber = /^-?\d+(\.\d+)?$/.test(s);
  if (typeof value === "string" && !isNumber && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function fileName(name: string, suffix: string) {
  const slug =
    name
      .replace(/[^\w\- ]+/g, "")
      .trim()
      .replace(/\s+/g, "-")
      .toLowerCase() || "trip";
  return `${slug}-${suffix}.csv`;
}

/** CSV export: `?format=csv` (expenses with each person's share) or `?format=balances`. */
export async function GET(request: Request, ctx: RouteContext<"/api/trips/[tripId]/export">) {
  const { tripId } = await ctx.params;
  const user = await getSessionUser();
  if (!user) return new Response("Please sign in", { status: 401 });
  const view = await loadTripView(tripId, user.id);
  if (!view) return new Response("Not found", { status: 404 });

  const format = new URL(request.url).searchParams.get("format") ?? "csv";
  const digits = minorDigits(view.trip.currency);
  const amount = (minor: number) => (minor / 10 ** digits).toFixed(digits);
  const name = (id: string) => view.members.find((m) => m.id === id)?.displayName ?? "";
  const stopName = (id: string | null) =>
    id ? (view.stops.find((s) => s.id === id)?.name ?? "") : "";

  let rows: (string | number | null)[][];
  let suffix: string;
  if (format === "balances") {
    suffix = "balances";
    rows = [
      [
        "Person",
        "Joined",
        "Left after",
        `Paid (${view.trip.currency})`,
        "Share",
        "Payments sent",
        "Payments received",
        "Net",
      ],
      ...view.members.map((m) => {
        const b = view.balances[m.id];
        return [
          m.displayName,
          dayLabel(view.trip.startDate, m.activeFrom),
          m.activeUntil ? dayLabel(view.trip.startDate, m.activeUntil) : "",
          amount(b.paid),
          amount(b.share),
          amount(b.sent),
          amount(b.received),
          amount(b.net),
        ];
      }),
      [],
      ["Settlement plan"],
      ["From", "To", `Amount (${view.trip.currency})`],
      ...view.transfers.map((t) => [name(t.fromId), name(t.toId), amount(t.amountMinor)]),
    ];
  } else {
    suffix = "expenses";
    const sorted = [...view.expenses].sort((a, b) =>
      a.spentOn === b.spentOn
        ? a.createdAt.localeCompare(b.createdAt)
        : a.spentOn.localeCompare(b.spentOn),
    );
    rows = [
      [
        "Date",
        "Day",
        "Title",
        "Category",
        `Amount (${view.trip.currency})`,
        "Original amount",
        "Paid by",
        "Split",
        "Booked in advance",
        "Stop",
        "Notes",
        ...view.members.map((m) => `${m.displayName} share`),
      ],
      ...sorted.map((e) => [
        e.spentOn,
        dayLabel(view.trip.startDate, e.spentOn),
        e.title,
        CATEGORY_LABEL[e.category],
        amount(e.amountMinor),
        e.originalCurrency && e.originalAmountMinor != null
          ? `${(e.originalAmountMinor / 10 ** minorDigits(e.originalCurrency)).toFixed(minorDigits(e.originalCurrency))} ${e.originalCurrency}`
          : "",
        name(e.paidById),
        SPLIT_TYPE_LABEL[e.splitType],
        e.isPlanned ? "yes" : "",
        stopName(e.stopId),
        e.notes,
        ...view.members.map((m) => (e.shares[m.id] ? amount(e.shares[m.id]) : "")),
      ]),
    ];
  }

  const csv = "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${fileName(view.trip.name, suffix)}"`,
      "Cache-Control": "no-store",
    },
  });
}

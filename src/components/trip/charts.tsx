"use client";

import * as React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CATEGORIES, CATEGORY_CHART, CATEGORY_LABEL, type Category } from "@/lib/constants";
import type { TripAnalysis } from "@/lib/money";
import { cn } from "cn";
import { useTrip } from "./trip-provider";

const AXIS = { fontSize: 12, fontWeight: 600, fill: "#4a4238" };
const GRID = "#eadfcd";

function Swatch({ color }: { color: string }) {
  return (
    <span
      className="inline-block size-3 shrink-0 rounded-[4px] border-[1.5px] border-ink"
      style={{ background: color }}
    />
  );
}

interface TipEntry {
  name?: unknown;
  value?: unknown;
  color?: string;
  dataKey?: unknown;
  payload?: { fill?: string };
}

/** Sticker-styled tooltip: values in text ink, colour only as a swatch. */
function StickerTooltip({
  active,
  payload,
  label,
  title,
  money,
}: {
  active?: boolean;
  payload?: readonly TipEntry[];
  label?: unknown;
  title?: (label: string) => string;
  money: (n: number) => string;
}) {
  if (!active || !payload?.length) return null;
  const rows = payload.filter((p) => Number(p.value) > 0);
  const total = rows.reduce((s, p) => s + Number(p.value), 0);
  return (
    <div className="min-w-40 rounded-xl border-2 border-ink bg-paper px-3 py-2 text-xs font-semibold shadow-pop-sm">
      {label !== undefined && (
        <div className="mb-1 font-extrabold">{title ? title(String(label)) : String(label)}</div>
      )}
      <ul className="flex flex-col gap-0.5">
        {rows.map((p) => (
          <li key={String(p.dataKey)} className="flex items-center gap-2">
            <Swatch color={String(p.color ?? p.payload?.fill)} />
            <span className="flex-1">{String(p.name)}</span>
            <span className="font-extrabold money">{money(Number(p.value))}</span>
          </li>
        ))}
      </ul>
      {rows.length > 1 && (
        <div className="mt-1 flex justify-between border-t border-hairline pt-1 font-extrabold">
          <span>Total</span>
          <span className="money">{money(total)}</span>
        </div>
      )}
    </div>
  );
}

export function NumbersTable({
  caption,
  head,
  rows,
}: {
  caption: string;
  head: string[];
  rows: (string | number)[][];
}) {
  return (
    <details className="mt-3 text-sm print:hidden">
      <summary className="cursor-pointer text-xs font-bold text-cobalt-deep select-none">
        Show numbers
      </summary>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              {head.map((h) => (
                <th
                  key={h}
                  scope="col"
                  className="border-b-2 border-ink py-1.5 pr-3 font-extrabold whitespace-nowrap"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-b border-hairline">
                {r.map((c, j) => (
                  <td
                    key={j}
                    className={cn("py-1.5 pr-3 whitespace-nowrap", j > 0 && "font-semibold money")}
                  >
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

export function CategoryDonut({
  data,
  total,
}: {
  data: TripAnalysis["byCategory"];
  total: number;
}) {
  const { money } = useTrip();
  const slices = data.filter((d) => d.amount > 0);
  const top = slices.reduce<(typeof slices)[number] | null>(
    (a, b) => (!a || b.amount > a.amount ? b : a),
    null,
  );
  return (
    <div className="@container flex flex-col gap-4">
      {/* Side by side only when the card itself is wide enough (it may sit in a narrow column). */}
      <div className="grid grid-cols-1 items-center gap-4 @md:grid-cols-[minmax(0,13rem)_1fr]">
        <div className="relative mx-auto aspect-square w-full max-w-52">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={slices}
                dataKey="amount"
                nameKey="category"
                innerRadius="62%"
                outerRadius="96%"
                paddingAngle={slices.length > 1 ? 1.5 : 0}
                stroke="#ffffff"
                strokeWidth={2}
                isAnimationActive={false}
              >
                {slices.map((s) => (
                  <Cell
                    key={s.category}
                    fill={CATEGORY_CHART[s.category]}
                    name={CATEGORY_LABEL[s.category]}
                  />
                ))}
              </Pie>
              <Tooltip
                content={(p) => (
                  <StickerTooltip
                    active={p.active}
                    payload={p.payload as readonly TipEntry[]}
                    money={money}
                  />
                )}
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-xs font-bold text-muted-foreground">Total</span>
            <span className="text-xl font-extrabold money">
              {money(total, { compact: total >= 10_000_000 })}
            </span>
          </div>
        </div>
        {/* Legend doubles as the value table: identity is never colour alone. */}
        <ul className="flex flex-col gap-1.5" aria-label="Spend by category">
          {data.map((d) => (
            <li
              key={d.category}
              className={cn(
                "flex items-center gap-2.5 text-sm",
                d.amount === 0 && "text-muted-foreground",
              )}
            >
              <Swatch color={CATEGORY_CHART[d.category]} />
              <span className="flex-1 font-bold">{CATEGORY_LABEL[d.category]}</span>
              <span className="text-xs font-semibold text-muted-foreground">
                {total ? Math.round((d.amount / total) * 100) : 0}%
              </span>
              <span className="w-24 text-right font-extrabold money">{money(d.amount)}</span>
            </li>
          ))}
        </ul>
      </div>
      {top && total > 0 && (
        <p className="rounded-2xl border-2 border-dashed border-ink/30 px-3 py-2 text-sm font-semibold">
          <span className="font-extrabold">{CATEGORY_LABEL[top.category]}</span> took the biggest
          slice — {Math.round((top.amount / total) * 100)}% of the trip ({money(top.amount)}).
        </p>
      )}
    </div>
  );
}

function compactMoney(money: (n: number, o?: { compact?: boolean }) => string) {
  return (v: number) => money(v, { compact: true });
}

export function DayTrend({ data }: { data: TripAnalysis["byDay"] }) {
  const { money, day, trip } = useTrip();
  const used = CATEGORIES.filter((c) => data.some((d) => d.byCategory[c] > 0));
  const rows = data.map((d) => ({
    date: d.date,
    label: day(d.date).replace("Day ", "D"),
    ...d.byCategory,
    total: d.amount,
  }));
  return (
    <div>
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={rows}
            margin={{ top: 8, right: 4, left: 4, bottom: 0 }}
            barCategoryGap="22%"
          >
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis
              dataKey="label"
              tick={AXIS}
              tickLine={false}
              axisLine={{ stroke: "#111", strokeWidth: 1.5 }}
              interval="preserveStartEnd"
            />
            <YAxis
              tick={AXIS}
              tickLine={false}
              axisLine={false}
              width={56}
              tickFormatter={compactMoney(money)}
            />
            <Tooltip
              cursor={{ fill: "rgba(17,17,17,0.06)" }}
              content={(p) => (
                <StickerTooltip
                  active={p.active}
                  payload={p.payload as readonly TipEntry[]}
                  label={p.label}
                  money={money}
                  title={(l) => {
                    const row = rows.find((r) => r.label === l);
                    return row
                      ? `${day(row.date)}${row.date < trip.startDate || row.date > trip.endDate ? " (outside trip dates)" : ""}`
                      : l;
                  }}
                />
              )}
            />
            {used.map((c, i) => (
              <Bar
                key={c}
                dataKey={c}
                name={CATEGORY_LABEL[c]}
                stackId="day"
                fill={CATEGORY_CHART[c]}
                stroke="#ffffff"
                strokeWidth={2}
                radius={i === used.length - 1 ? [4, 4, 0, 0] : 0}
                maxBarSize={44}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs font-bold" aria-label="Legend">
        {used.map((c) => (
          <li key={c} className="flex items-center gap-1.5">
            <Swatch color={CATEGORY_CHART[c]} /> {CATEGORY_LABEL[c]}
          </li>
        ))}
      </ul>
      <NumbersTable
        caption="Spending per day"
        head={["Day", ...used.map((c) => CATEGORY_LABEL[c]), "Total"]}
        rows={rows.map((r) => [
          `${day(r.date)}`,
          ...used.map((c) => money((r as unknown as Record<Category, number>)[c])),
          money(r.total),
        ])}
      />
    </div>
  );
}

/** Paid vs consumed per person: two bars each, one shared money axis. */
export function PaidVsConsumed({ data }: { data: TripAnalysis["perPerson"] }) {
  const { money, memberById } = useTrip();
  const rows = data.map((p) => ({
    name: memberById.get(p.memberId)?.displayName ?? p.name,
    paid: p.paid,
    consumed: p.share,
  }));
  const PAID = "#2b3fe0";
  const USED = "#f47230";
  return (
    <div>
      <div className="w-full" style={{ height: Math.max(160, rows.length * 56 + 30) }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={rows}
            layout="vertical"
            margin={{ top: 0, right: 8, left: 0, bottom: 0 }}
            barGap={2}
            barCategoryGap="24%"
          >
            <CartesianGrid horizontal={false} stroke={GRID} />
            <XAxis
              type="number"
              tick={AXIS}
              tickLine={false}
              axisLine={false}
              tickFormatter={compactMoney(money)}
            />
            <YAxis
              type="category"
              dataKey="name"
              tick={{ ...AXIS, fill: "#111", fontWeight: 700 }}
              tickLine={false}
              axisLine={{ stroke: "#111", strokeWidth: 1.5 }}
              width={72}
            />
            <Tooltip
              cursor={{ fill: "rgba(17,17,17,0.06)" }}
              content={(p) => (
                <StickerTooltip
                  active={p.active}
                  payload={p.payload as readonly TipEntry[]}
                  label={p.label}
                  money={money}
                />
              )}
            />
            <Bar
              dataKey="paid"
              name="Paid for the group"
              fill={PAID}
              radius={[0, 4, 4, 0]}
              maxBarSize={16}
              isAnimationActive={false}
            />
            <Bar
              dataKey="consumed"
              name="Their share (consumed)"
              fill={USED}
              radius={[0, 4, 4, 0]}
              maxBarSize={16}
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs font-bold" aria-label="Legend">
        <li className="flex items-center gap-1.5">
          <Swatch color={PAID} /> Paid for the group
        </li>
        <li className="flex items-center gap-1.5">
          <Swatch color={USED} /> Their share (consumed)
        </li>
      </ul>
      <NumbersTable
        caption="Paid versus consumed per person"
        head={["Person", "Paid", "Consumed", "Difference"]}
        rows={data.map((p) => [
          memberById.get(p.memberId)?.displayName ?? p.name,
          money(p.paid),
          money(p.share),
          money(p.paid - p.share, { sign: true }),
        ])}
      />
    </div>
  );
}

/** Each person's consumption split by category (stacked horizontal bars). */
export function PersonCategories({ data }: { data: TripAnalysis["personCategory"] }) {
  const { money, memberById } = useTrip();
  const used = CATEGORIES.filter((c) => data.some((d) => d.byCategory[c] > 0));
  const rows = data.map((d) => ({
    name: memberById.get(d.memberId)?.displayName ?? "?",
    ...d.byCategory,
  }));
  return (
    <div>
      <div className="w-full" style={{ height: Math.max(140, rows.length * 44 + 30) }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={rows}
            layout="vertical"
            margin={{ top: 0, right: 8, left: 0, bottom: 0 }}
            barCategoryGap="28%"
          >
            <CartesianGrid horizontal={false} stroke={GRID} />
            <XAxis
              type="number"
              tick={AXIS}
              tickLine={false}
              axisLine={false}
              tickFormatter={compactMoney(money)}
            />
            <YAxis
              type="category"
              dataKey="name"
              tick={{ ...AXIS, fill: "#111", fontWeight: 700 }}
              tickLine={false}
              axisLine={{ stroke: "#111", strokeWidth: 1.5 }}
              width={72}
            />
            <Tooltip
              cursor={{ fill: "rgba(17,17,17,0.06)" }}
              content={(p) => (
                <StickerTooltip
                  active={p.active}
                  payload={p.payload as readonly TipEntry[]}
                  label={p.label}
                  money={money}
                />
              )}
            />
            {used.map((c, i) => (
              <Bar
                key={c}
                dataKey={c}
                name={CATEGORY_LABEL[c]}
                stackId="p"
                fill={CATEGORY_CHART[c]}
                stroke="#ffffff"
                strokeWidth={2}
                radius={i === used.length - 1 ? [0, 4, 4, 0] : 0}
                maxBarSize={22}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs font-bold" aria-label="Legend">
        {used.map((c) => (
          <li key={c} className="flex items-center gap-1.5">
            <Swatch color={CATEGORY_CHART[c]} /> {CATEGORY_LABEL[c]}
          </li>
        ))}
      </ul>
      <NumbersTable
        caption="Each person's share by category"
        head={["Person", ...used.map((c) => CATEGORY_LABEL[c]), "Total"]}
        rows={data.map((d) => [
          memberById.get(d.memberId)?.displayName ?? "?",
          ...used.map((c) => money(d.byCategory[c])),
          money(used.reduce((sum, c) => sum + d.byCategory[c], 0)),
        ])}
      />
    </div>
  );
}

export function ChartCard({
  title,
  subtitle,
  children,
  className,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "break-inside-avoid rounded-3xl border-2 border-ink bg-paper p-4 shadow-pop-sm sm:p-5",
        className,
      )}
    >
      <h2 className="text-lg font-extrabold">{title}</h2>
      {subtitle && <p className="mb-3 text-xs font-semibold text-muted-foreground">{subtitle}</p>}
      {!subtitle && <div className="mb-3" />}
      {children}
    </section>
  );
}

"use client";

import type * as React from "react";
import { cn } from "cn";
import { useTrip } from "./trip-provider";

export function PageHeader({
  title,
  subtitle,
  actions,
  className,
}: {
  title: string;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mb-5 flex flex-wrap items-end justify-between gap-3 lg:mb-7", className)}>
      <div className="min-w-0">
        <h1 className="text-[1.75rem] leading-tight font-extrabold tracking-tight lg:text-4xl">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1 text-sm font-semibold text-muted-foreground lg:text-base">
            {subtitle}
          </p>
        )}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/** "gets ₹1,700" / "owes ₹300" / "settled" — always words, never colour alone. */
export function BalanceChip({
  net,
  className,
  size = "md",
}: {
  net: number;
  className?: string;
  size?: "sm" | "md";
}) {
  const { money } = useTrip();
  const tone = net > 0 ? "gets" : net < 0 ? "owes" : "even";
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full border-2 border-ink font-extrabold whitespace-nowrap",
        size === "md" ? "h-8 px-3 text-sm" : "h-6 px-2 text-xs",
        tone === "gets" && "bg-pop-mint",
        tone === "owes" && "bg-pop-pink",
        tone === "even" && "bg-paper text-muted-foreground",
        className,
      )}
    >
      {tone === "even" ? (
        "settled"
      ) : (
        <>
          <span className="font-bold">{tone}</span>
          <span className="money">{money(Math.abs(net))}</span>
        </>
      )}
    </span>
  );
}

export function SectionTitle({
  children,
  action,
}: {
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <h2 className="text-lg font-extrabold tracking-tight">{children}</h2>
      {action}
    </div>
  );
}

export function StatTile({
  label,
  value,
  hint,
  className,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("rounded-2xl border-2 border-ink bg-paper p-3.5 shadow-pop-xs", className)}>
      <div className="text-xs font-bold text-muted-foreground">{label}</div>
      <div className="mt-0.5 text-xl leading-tight font-extrabold money">{value}</div>
      {hint && <div className="mt-0.5 text-xs font-semibold text-muted-foreground">{hint}</div>}
    </div>
  );
}

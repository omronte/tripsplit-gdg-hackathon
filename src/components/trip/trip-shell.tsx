"use client";

import {
  ArrowLeftRight,
  ChevronLeft,
  House,
  LogOut,
  Map as MapIcon,
  MoreHorizontal,
  PieChart,
  Plus,
  Receipt,
  Settings,
  Users,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type * as React from "react";
import { Logo } from "@/components/logo";
import { MemberAvatar } from "@/components/member-avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatDateRange } from "@/lib/format";
import { signOutAction } from "@/server/actions/auth";
import { cn } from "cn";
import { ExpenseSheet } from "./expense-sheet";
import { useTrip } from "./trip-provider";

function useNav(tripId: string) {
  const base = `/t/${tripId}`;
  return [
    { href: base, label: "Overview", short: "Trip", icon: House, exact: true },
    { href: `${base}/route`, label: "Route", short: "Route", icon: MapIcon },
    { href: `${base}/expenses`, label: "Expenses", short: "Spend", icon: Receipt },
    { href: `${base}/balances`, label: "Balances", short: "Settle", icon: ArrowLeftRight },
    { href: `${base}/summary`, label: "Insights", short: "Insights", icon: PieChart },
    { href: `${base}/people`, label: "People", short: "People", icon: Users },
    { href: `${base}/settings`, label: "Settings", short: "Settings", icon: Settings },
  ];
}

function LiveBadge() {
  const { live, viewers, view } = useTrip();
  const others = viewers.filter((v) => v.userId !== view.me.userId);
  return (
    <span
      className="flex items-center gap-1.5 text-xs font-bold"
      title={live === "live" ? "Changes sync instantly" : "Reconnecting…"}
    >
      <span
        className={cn(
          "size-2.5 rounded-full border-[1.5px] border-ink",
          live === "live"
            ? "bg-pop-mint"
            : live === "connecting"
              ? "animate-pulse bg-pop-yellow"
              : "bg-pop-pink",
        )}
      />
      {live === "live"
        ? others.length
          ? `${others.length} other${others.length > 1 ? "s" : ""} here`
          : "Live"
        : live === "connecting"
          ? "Connecting"
          : "Offline"}
    </span>
  );
}

function Presence() {
  const { viewers, view, memberById } = useTrip();
  const people = viewers
    .filter((v) => v.userId !== view.me.userId)
    .map((v) => view.members.find((m) => m.userId === v.userId))
    .filter(Boolean)
    .slice(0, 4);
  if (!people.length) return null;
  return (
    <span
      className="flex items-center"
      aria-label={`Viewing now: ${people.map((p) => p!.displayName).join(", ")}`}
    >
      {people.map((p, i) => (
        <span key={p!.id} className={cn("relative", i > 0 && "-ml-2")}>
          <MemberAvatar
            name={p!.displayName}
            color={memberById.get(p!.id)?.color ?? 0}
            image={p!.image}
            size="xs"
          />
          <span className="absolute -right-0.5 -bottom-0.5 size-2 rounded-full border border-ink bg-pop-mint" />
        </span>
      ))}
    </span>
  );
}

export function TripShell({ children }: { children: React.ReactNode }) {
  const { trip, openExpense, isClosed, me } = useTrip();
  const pathname = usePathname();
  const nav = useNav(trip.id);
  const isActive = (item: (typeof nav)[number]) =>
    item.exact ? pathname === item.href : pathname.startsWith(item.href);
  const mobileTabs = [nav[0], nav[1], null, nav[2], nav[3]];
  // Pages from the "More" menu (no bottom-bar tab) go back to the trip, not out of it.
  const inMoreMenu = nav.slice(4).some(isActive);
  const back = inMoreMenu
    ? { href: nav[0].href, label: "Back to trip" }
    : { href: "/trips", label: "All trips" };

  return (
    <div className="flex min-h-dvh">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 scrollbar-none hidden h-dvh w-64 shrink-0 flex-col gap-6 overflow-y-auto border-r border-ink/15 bg-cream/90 px-5 py-6 lg:flex [@media(max-height:760px)]:gap-4 [@media(max-height:760px)]:py-4">
        <Link href="/trips" className="rounded-xl">
          <Logo />
        </Link>
        <Link
          href="/trips"
          className="group flex press items-center justify-between rounded-2xl border-2 border-ink bg-paper px-3.5 py-2.5 shadow-pop-sm"
        >
          <span className="min-w-0">
            <span className="block text-[11px] font-semibold text-muted-foreground">
              Current trip
            </span>
            <span className="block truncate font-extrabold">{trip.name}</span>
          </span>
          <ChevronLeft className="size-4 shrink-0 opacity-60 group-hover:-translate-x-0.5" />
        </Link>
        <nav className="flex flex-col gap-1" aria-label="Trip">
          {nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive(item) ? "page" : undefined}
              className={cn(
                "flex h-11 shrink-0 items-center gap-3 rounded-2xl px-3.5 font-semibold transition-colors [@media(max-height:760px)]:h-10",
                isActive(item) ? "bg-ink font-bold text-cream" : "hover:bg-muted",
              )}
            >
              <item.icon className="size-5" strokeWidth={2.2} />
              {item.label}
            </Link>
          ))}
        </nav>
        {!isClosed && (
          <Button size="lg" className="w-full" onClick={() => openExpense()}>
            <Plus strokeWidth={2.8} /> Add expense
          </Button>
        )}
        <div className="mt-auto flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <LiveBadge />
            <Presence />
          </div>
          <div className="flex items-center gap-2.5 rounded-2xl border-2 border-ink bg-paper p-2.5">
            <MemberAvatar name={me.displayName} color={me.color} image={me.image} size="sm" />
            <div className="min-w-0 flex-1 text-sm">
              <div className="truncate font-bold">{me.displayName}</div>
              <div className="text-xs font-medium text-muted-foreground capitalize">{me.role}</div>
            </div>
            <form action={signOutAction}>
              <Button
                type="submit"
                variant="ghost"
                size="icon-sm"
                aria-label="Sign out"
                title="Sign out"
              >
                <LogOut />
              </Button>
            </form>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile / tablet top bar */}
        <header className="sticky top-0 z-30 flex items-center gap-2 border-b-2 border-ink bg-cream/95 px-3 py-2 backdrop-blur lg:hidden">
          <Link
            href={back.href}
            aria-label={back.label}
            title={back.label}
            className="flex size-11 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-paper"
          >
            <ChevronLeft className="size-5" />
          </Link>
          <div className="min-w-0 flex-1">
            <div className="truncate text-base leading-tight font-extrabold">{trip.name}</div>
            <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
              {formatDateRange(trip.startDate, trip.endDate)}
              <span aria-hidden>·</span>
              <LiveBadge />
            </div>
          </div>
          <Presence />
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <button
                  aria-label="More"
                  className="flex size-11 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-paper"
                />
              }
            >
              <MoreHorizontal className="size-5" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              {nav.slice(4).map((item) => (
                <DropdownMenuItem key={item.href} render={<Link href={item.href} />}>
                  <item.icon className="size-4" /> {item.label}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem render={<Link href="/trips" />}>All trips</DropdownMenuItem>
              <DropdownMenuItem onClick={() => void signOutAction()}>
                <LogOut className="size-4" /> Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>

        <main
          id="main"
          tabIndex={-1}
          className="mx-auto w-full max-w-6xl flex-1 px-4 pt-5 pb-32 sm:px-6 lg:px-10 lg:pt-8 lg:pb-12"
        >
          {children}
        </main>

        {/* Mobile bottom bar */}
        <nav
          aria-label="Trip"
          className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 flex h-16 items-center justify-around rounded-full bg-ink px-1.5 shadow-pop-sm lg:hidden"
        >
          {mobileTabs.map((item) =>
            item === null ? (
              <button
                key="add"
                aria-label="Add expense"
                disabled={isClosed}
                onClick={() => openExpense()}
                className="-mt-7 flex size-15 press items-center justify-center rounded-full border-2 border-ink bg-tangerine text-ink shadow-pop-sm disabled:opacity-40"
              >
                <Plus className="size-7" strokeWidth={3} />
              </button>
            ) : (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive(item) ? "page" : undefined}
                className={cn(
                  "flex h-12 min-w-14 flex-col items-center justify-center gap-0.5 rounded-full px-2 text-[11px] font-bold",
                  isActive(item) ? "bg-cream text-ink" : "text-cream/85",
                )}
              >
                <item.icon className="size-5" strokeWidth={2.2} />
                {item.short}
              </Link>
            ),
          )}
        </nav>
      </div>

      <ExpenseSheet />
    </div>
  );
}

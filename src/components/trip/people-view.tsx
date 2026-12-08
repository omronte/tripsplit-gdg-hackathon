"use client";

import {
  Check,
  Copy,
  Crown,
  DoorOpen,
  LogIn,
  MoreVertical,
  Pencil,
  QrCode,
  Share2,
  Trash2,
  UserPlus,
  UserRound,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import * as React from "react";
import { toast } from "sonner";
import { ConfirmSheet } from "@/components/confirm-sheet";
import { MemberAvatar } from "@/components/member-avatar";
import { ResponsiveSheet } from "@/components/responsive-sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { MEMBER_COLORS } from "@/lib/constants";
import { eachDay, isActiveOn } from "@/lib/money";
import { removeMember, setMemberLeft, setMemberRole } from "@/server/actions/members";
import type { MemberView } from "@/server/trip-data";
import { cn } from "cn";
import { PageHeader, SectionTitle } from "./bits";
import { DaySelect } from "./day-select";
import { MemberSheet, type MemberSheetTarget } from "./member-sheet";
import { useTrip } from "./trip-provider";

const noop = () => () => {};
function useOrigin() {
  return React.useSyncExternalStore(
    noop,
    () => window.location.origin,
    () => "",
  );
}

function InviteCard() {
  const { trip, isClosed } = useTrip();
  const origin = useOrigin();
  const link = `${origin}/join/${trip.joinCode}`;
  const [copied, setCopied] = React.useState<"link" | "code" | null>(null);
  const [showQr, setShowQr] = React.useState(false);

  async function copy(text: string, what: "link" | "code") {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      setTimeout(() => setCopied(null), 1600);
    } catch {
      toast.error("Couldn't copy — select it and copy manually");
    }
  }

  async function share() {
    const data = {
      title: trip.name,
      text: `Join "${trip.name}" on TripKhata to plan the route and split costs.`,
      url: link,
    };
    if (navigator.share) {
      try {
        await navigator.share(data);
      } catch {
        /* cancelled */
      }
    } else copy(link, "link");
  }

  return (
    <section className="rounded-3xl border-2 border-ink bg-tangerine p-4 shadow-pop sm:p-5">
      <h2 className="text-xl font-extrabold">Invite your group</h2>
      <p className="mt-0.5 text-sm font-semibold">
        Anyone with the link or code can join — even mid-trip. They only share costs from the day
        they join.
      </p>
      {isClosed && (
        <p className="mt-1 text-sm font-extrabold">
          This trip is closed, but people can still join to see it and settle up.
        </p>
      )}
      <div className="mt-4 flex flex-col gap-3 rounded-2xl border-2 border-ink bg-paper p-3.5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold text-muted-foreground">Join code</div>
            <div
              className="font-mono text-3xl font-extrabold tracking-[0.2em]"
              aria-label={`Join code ${trip.joinCode.split("").join(" ")}`}
            >
              {trip.joinCode}
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={() => copy(trip.joinCode, "code")}>
            {copied === "code" ? <Check /> : <Copy />} {copied === "code" ? "Copied" : "Copy"}
          </Button>
        </div>
        <div className="flex items-center gap-2 rounded-xl bg-cream px-3 py-2">
          <span className="min-w-0 flex-1 truncate text-sm font-semibold" title={link}>
            {link || "…"}
          </span>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Copy invite link"
            onClick={() => copy(link, "link")}
          >
            {copied === "link" ? <Check /> : <Copy />}
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="ink" onClick={share} className="flex-1">
            <Share2 /> Share invite
          </Button>
          <Button variant="outline" onClick={() => setShowQr(true)}>
            <QrCode /> QR
          </Button>
        </div>
      </div>
      <ResponsiveSheet open={showQr} onOpenChange={setShowQr} title="Scan to join" size="sm">
        <div className="flex flex-col items-center gap-3 pb-2 text-center">
          <div className="rounded-2xl border-2 border-ink bg-white p-3 shadow-pop-sm">
            {link && (
              <QRCodeSVG
                value={link}
                size={220}
                marginSize={1}
                title={`QR code to join ${trip.name}`}
              />
            )}
          </div>
          <p className="text-sm font-semibold">Point a phone camera here to open the invite.</p>
          <p className="font-mono text-2xl font-extrabold tracking-[0.2em]">{trip.joinCode}</p>
        </div>
      </ResponsiveSheet>
    </section>
  );
}

/** Who-was-there-when: one row per person across the trip days. */
function PresenceTimeline() {
  const { view, trip, day, me } = useTrip();
  const days = eachDay(trip.startDate, trip.endDate);
  const todayIdx = days.indexOf(trip.today);
  return (
    <section className="rounded-3xl border-2 border-ink bg-paper p-4 shadow-pop-sm">
      <SectionTitle>Who&apos;s there when</SectionTitle>
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-y-1.5 text-xs">
          <caption className="sr-only">Days each person shares costs</caption>
          <thead>
            <tr>
              <th scope="col" className="sr-only">
                Person
              </th>
              {days.map((d, i) => (
                <th
                  key={d}
                  scope="col"
                  className={cn(
                    "px-0.5 text-center font-bold text-muted-foreground",
                    i === todayIdx && "text-ink",
                  )}
                >
                  <span aria-label={day(d)}>D{i + 1}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {view.members.map((m) => (
              <tr key={m.id}>
                <th scope="row" className="pr-2 text-left font-bold whitespace-nowrap">
                  {m.id === me.id ? "You" : m.displayName}
                </th>
                {days.map((d, i) => {
                  const on = isActiveOn(m, d);
                  const prevOn = i > 0 && isActiveOn(m, days[i - 1]);
                  const nextOn = i < days.length - 1 && isActiveOn(m, days[i + 1]);
                  return (
                    <td key={d} className="h-6 min-w-7 p-0">
                      <span
                        className={cn(
                          "block h-5",
                          on ? "border-y-2 border-ink" : "mx-auto h-1 w-1 rounded-full bg-hairline",
                          on && !prevOn && "ml-0.5 rounded-l-full border-l-2",
                          on && !nextOn && "mr-0.5 rounded-r-full border-r-2",
                        )}
                        style={
                          on
                            ? { background: MEMBER_COLORS[m.color % MEMBER_COLORS.length] }
                            : undefined
                        }
                      >
                        <span className="sr-only">{on ? "On the trip" : "Not on the trip"}</span>
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs font-semibold text-muted-foreground">
        Expenses split automatically only include people on the trip that day.
      </p>
    </section>
  );
}

function LeaveSheet({ member, onClose }: { member: MemberView | null; onClose: () => void }) {
  const { trip, view, defaultDate, me, day } = useTrip();
  const [lastDay, setLastDay] = React.useState<string | null>(defaultDate);
  // Expenses after their last day that name them explicitly stay charged: say so up front.
  const stillCharged =
    member && lastDay
      ? view.expenses.filter(
          (e) =>
            e.spentOn > lastDay &&
            e.participantMode === "custom" &&
            e.splits.some((s) => s.memberId === member.id),
        )
      : [];
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();
  const [last, setLast] = React.useState(member);
  if (member !== last) {
    setLast(member);
    setError(null);
    if (member) setLastDay(defaultDate < member.activeFrom ? member.activeFrom : defaultDate);
  }
  const self = member?.id === me.id;
  return (
    <ResponsiveSheet
      open={Boolean(member)}
      onOpenChange={(o) => !o && onClose()}
      size="sm"
      title={self ? "Leaving the trip?" : `Mark ${member?.displayName} as left`}
      description="They stop sharing costs after their last day. Everything before stays as it is."
      footer={
        <>
          {error && (
            <p role="alert" className="flex-1 text-sm font-bold text-destructive">
              {error}
            </p>
          )}
          <Button
            size="lg"
            className="ml-auto"
            disabled={pending || !lastDay}
            onClick={() =>
              member &&
              startTransition(async () => {
                const res = await setMemberLeft({ tripId: trip.id, memberId: member.id, lastDay });
                if (!res.ok) return setError(res.error);
                toast.success(`${self ? "You're" : `${member.displayName} is`} marked as left`);
                onClose();
              })
            }
          >
            {pending ? "Saving…" : "Mark as left"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor="last-day" className="font-bold">
          Last day on the trip
        </Label>
        <DaySelect id="last-day" value={lastDay} onChange={setLastDay} min={member?.activeFrom} />
        {stillCharged.length > 0 && (
          <p className="rounded-2xl border-2 border-ink bg-pop-yellow p-3 text-sm font-semibold">
            {stillCharged.length === 1 ? "1 expense" : `${stillCharged.length} expenses`} after{" "}
            {lastDay && day(lastDay)} {stillCharged.length === 1 ? "names" : "name"}{" "}
            {self ? "you" : member?.displayName} in the split (
            {stillCharged.map((e) => e.title).join(", ")}). Those stay charged — edit them to take{" "}
            {self ? "yourself" : "them"} out.
          </p>
        )}
      </div>
    </ResponsiveSheet>
  );
}

function MemberRow({
  m,
  onEdit,
  onLeave,
  onRemove,
}: {
  m: MemberView;
  onEdit: () => void;
  onLeave: () => void;
  onRemove: () => void;
}) {
  const { trip, me, isAdmin, day, isClosed } = useTrip();
  const self = m.id === me.id;
  const [pending, startTransition] = React.useTransition();

  function act(fn: () => Promise<{ ok: boolean; error?: string }>, done: string) {
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) toast.error(res.error);
      else toast.success(done);
    });
  }

  const canManage = isAdmin || self;
  return (
    <li className={cn("flex items-center gap-3 py-3", pending && "opacity-60")}>
      <MemberAvatar
        name={m.displayName}
        color={m.color}
        image={m.image}
        size="md"
        dimmed={Boolean(m.activeUntil && m.activeUntil < trip.today)}
      />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="truncate font-extrabold">
            {self ? `${m.displayName} (you)` : m.displayName}
          </span>
          {m.role === "admin" && (
            <Badge variant="cobalt" className="h-5 px-1.5 text-[10px]">
              <Crown /> Admin
            </Badge>
          )}
          {m.isPlaceholder && (
            <Badge
              variant="outline"
              className="h-5 px-1.5 text-[10px]"
              title="Added by name — they can claim this spot when they open the invite"
            >
              Not on the app yet
            </Badge>
          )}
        </div>
        <div className="text-xs font-semibold text-muted-foreground">
          {[
            m.activeFrom > trip.startDate
              ? `Joined ${day(m.activeFrom)}`
              : !m.activeUntil
                ? "Whole trip"
                : "From Day 1",
            m.activeUntil && `left after ${day(m.activeUntil)}`,
            m.upiId && "UPI ✓",
          ]
            .filter(Boolean)
            .join(" · ")}
        </div>
      </div>
      {canManage && (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <button
                type="button"
                aria-label={`Options for ${m.displayName}`}
                className="flex size-10 shrink-0 items-center justify-center rounded-full hover:bg-muted"
              />
            }
          >
            <MoreVertical className="size-5" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuItem onClick={onEdit}>
              <Pencil /> {self ? "Edit my details" : "Edit details & dates"}
            </DropdownMenuItem>
            {!isClosed &&
              (m.activeUntil ? (
                <DropdownMenuItem
                  onClick={() =>
                    act(
                      () => setMemberLeft({ tripId: trip.id, memberId: m.id, lastDay: null }),
                      `${m.displayName} is back on the trip`,
                    )
                  }
                >
                  <LogIn /> Back on the trip
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem onClick={onLeave}>
                  <DoorOpen /> {self ? "I'm leaving the trip" : "Mark as left"}
                </DropdownMenuItem>
              ))}
            {isAdmin && !self && !m.isPlaceholder && (
              <DropdownMenuItem
                onClick={() =>
                  act(
                    () =>
                      setMemberRole({
                        tripId: trip.id,
                        memberId: m.id,
                        role: m.role === "admin" ? "member" : "admin",
                      }),
                    m.role === "admin"
                      ? `${m.displayName} is now a member`
                      : `${m.displayName} is now an admin`,
                  )
                }
              >
                {m.role === "admin" ? <UserRound /> : <Crown />}{" "}
                {m.role === "admin" ? "Make member" : "Make admin"}
              </DropdownMenuItem>
            )}
            {isAdmin && self && (
              <DropdownMenuItem
                onClick={() =>
                  act(
                    () => setMemberRole({ tripId: trip.id, memberId: m.id, role: "member" }),
                    "You're now a member",
                  )
                }
              >
                <UserRound /> Step down as admin
              </DropdownMenuItem>
            )}
            {isAdmin && !self && !isClosed && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onClick={onRemove}>
                  <Trash2 /> Remove from trip
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </li>
  );
}

export function PeopleView() {
  const { view, trip, isAdmin, isClosed } = useTrip();
  const [sheet, setSheet] = React.useState<MemberSheetTarget>(null);
  const [leaving, setLeaving] = React.useState<MemberView | null>(null);
  const [removing, setRemoving] = React.useState<MemberView | null>(null);

  return (
    <div>
      <PageHeader
        title="People"
        subtitle={`${view.members.length} on this trip · ${view.members.filter((m) => m.role === "admin").length} admin`}
        actions={
          isAdmin &&
          !isClosed && (
            <Button variant="cobalt" onClick={() => setSheet({ kind: "add" })}>
              <UserPlus /> Add someone
            </Button>
          )
        }
      />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="flex flex-col gap-5 lg:col-span-7">
          <section className="rounded-3xl border-2 border-ink bg-paper px-4 shadow-pop-sm">
            <ul className="divide-y-2 divide-hairline">
              {view.members.map((m) => (
                <MemberRow
                  key={m.id}
                  m={m}
                  onEdit={() => setSheet({ kind: "edit", memberId: m.id })}
                  onLeave={() => setLeaving(m)}
                  onRemove={() => setRemoving(m)}
                />
              ))}
            </ul>
          </section>
          <PresenceTimeline />
        </div>
        <div className="flex flex-col gap-5 lg:col-span-5">
          <InviteCard />
          <section className="rounded-3xl border-2 border-dashed border-ink/40 p-4 text-sm font-semibold text-muted-foreground">
            <h2 className="mb-1 font-extrabold text-ink">Roles</h2>
            <p>
              <span className="font-extrabold text-ink">Admins</span> manage people, join/leave
              days, trip settings, and can include someone in an expense from before they joined.{" "}
              <span className="font-extrabold text-ink">Members</span> add and edit expenses and the
              route.
            </p>
          </section>
        </div>
      </div>

      <MemberSheet target={sheet} onClose={() => setSheet(null)} />
      <LeaveSheet member={leaving} onClose={() => setLeaving(null)} />
      <ConfirmSheet
        open={Boolean(removing)}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Remove ${removing?.displayName}?`}
        confirmLabel="Remove"
        onConfirm={async () => {
          if (!removing) return;
          const res = await removeMember({ tripId: trip.id, memberId: removing.id });
          if (!res.ok) {
            toast.error(res.error);
            return false;
          }
          toast.success(`Removed ${removing.displayName}`);
        }}
      >
        Only for people added by mistake. Anyone who already paid for or shared an expense should be
        marked as left instead, so the numbers stay right. Expenses split automatically will be
        re-split among the others.
      </ConfirmSheet>
    </div>
  );
}

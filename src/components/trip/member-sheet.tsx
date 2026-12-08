"use client";

import { AlertTriangle } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";
import { ResponsiveSheet } from "@/components/responsive-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { addMember, updateMember } from "@/server/actions/members";
import { DaySelect } from "./day-select";
import { useTrip } from "./trip-provider";

export type MemberSheetTarget = { kind: "edit"; memberId: string } | { kind: "add" } | null;

const UPI_RE = /^[\w.\-]{2,256}@[a-zA-Z][a-zA-Z0-9.\-]{1,64}$/;

export function MemberSheet({
  target,
  onClose,
}: {
  target: MemberSheetTarget;
  onClose: () => void;
}) {
  const { trip, memberById, isAdmin, me, defaultDate } = useTrip();
  const router = useRouter();
  const editing = target?.kind === "edit" ? memberById.get(target.memberId) : undefined;
  const isSelf = editing?.id === me.id;

  const [name, setName] = React.useState("");
  const [from, setFrom] = React.useState<string>(trip.startDate);
  const [until, setUntil] = React.useState<string | null>(null);
  const [upi, setUpi] = React.useState("");
  const [version, setVersion] = React.useState(0);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  const key = target ? JSON.stringify(target) : "";
  const [lastKey, setLastKey] = React.useState(key);
  if (key !== lastKey) {
    setLastKey(key);
    setError(null);
    if (editing) {
      setName(editing.displayName);
      setFrom(editing.activeFrom);
      setUntil(editing.activeUntil);
      setUpi(editing.upiId ?? "");
      setVersion(editing.version);
    } else if (target?.kind === "add") {
      setName("");
      setFrom(defaultDate);
      setUntil(null);
      setUpi("");
    }
  }

  const stale = editing && editing.version !== version;
  const canEditDates = isAdmin;

  function save() {
    setError(null);
    if (!name.trim()) return setError("Enter a name");
    if (upi.trim() && !UPI_RE.test(upi.trim()))
      return setError("That doesn't look like a UPI ID (e.g. name@okicici)");
    startTransition(async () => {
      if (target?.kind === "add") {
        const res = await addMember({
          tripId: trip.id,
          displayName: name.trim(),
          activeFrom: from,
        });
        if (!res.ok) return setError(res.error);
        toast.success(
          `Added ${name.trim()}. They can claim this spot when they join with the link.`,
        );
      } else if (editing) {
        const res = await updateMember({
          tripId: trip.id,
          memberId: editing.id,
          version,
          displayName: name.trim(),
          activeFrom: from,
          activeUntil: until,
          upiId: upi.trim() || null,
        });
        if (!res.ok) {
          setError(res.error);
          if (res.code === "conflict") router.refresh();
          return;
        }
        toast.success("Saved");
      }
      onClose();
    });
  }

  return (
    <ResponsiveSheet
      open={Boolean(target)}
      onOpenChange={(o) => !o && onClose()}
      size="sm"
      title={
        target?.kind === "add"
          ? "Add someone"
          : isSelf
            ? "Your details"
            : `Edit ${editing?.displayName ?? ""}`
      }
      description={
        target?.kind === "add"
          ? "For friends who aren't on the app yet. They can claim this spot when they open the invite link."
          : undefined
      }
      footer={
        <>
          {error && (
            <p role="alert" className="flex-1 text-sm font-bold text-destructive">
              {error}
            </p>
          )}
          <Button size="lg" className="ml-auto" onClick={save} disabled={pending}>
            {pending ? "Saving…" : target?.kind === "add" ? "Add person" : "Save"}
          </Button>
        </>
      }
    >
      <fieldset disabled={pending} className="flex flex-col gap-4">
        {stale && (
          <div className="flex items-start gap-2 rounded-2xl border-2 border-ink bg-pop-yellow p-3 text-sm font-semibold">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span className="flex-1">Someone else just changed this person.</span>
            <button
              type="button"
              className="font-extrabold underline"
              onClick={() => {
                setName(editing.displayName);
                setFrom(editing.activeFrom);
                setUntil(editing.activeUntil);
                setUpi(editing.upiId ?? "");
                setVersion(editing.version);
              }}
            >
              Load latest
            </button>
          </div>
        )}
        <div className="flex flex-col gap-2">
          <Label htmlFor="member-name" className="font-bold">
            Name
          </Label>
          <Input
            id="member-name"
            value={name}
            maxLength={40}
            autoFocus={target?.kind === "add"}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Kabir"
          />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="member-from" className="font-bold">
              Shares costs from
            </Label>
            <DaySelect
              id="member-from"
              value={from}
              onChange={(v) => v && setFrom(v)}
              disabled={!canEditDates}
            />
          </div>
          {target?.kind === "edit" && (
            <div className="flex flex-col gap-2">
              <Label htmlFor="member-until" className="font-bold">
                Last day
              </Label>
              <DaySelect
                id="member-until"
                value={until}
                onChange={setUntil}
                disabled={!canEditDates}
                emptyLabel="Still on the trip"
                min={from}
              />
            </div>
          )}
        </div>
        <p className="-mt-1 text-xs font-semibold text-muted-foreground">
          {canEditDates
            ? "Expenses split automatically only include people on the trip that day. Changing these dates re-splits those expenses for everyone."
            : "Only an admin can change join and leave days."}
        </p>
        {target?.kind === "edit" && (isSelf || isAdmin) && (
          <div className="flex flex-col gap-2">
            <Label htmlFor="member-upi" className="font-bold">
              UPI ID (optional)
            </Label>
            <Input
              id="member-upi"
              value={upi}
              maxLength={80}
              placeholder="name@okaxis"
              autoComplete="off"
              onChange={(e) => setUpi(e.target.value)}
            />
            <p className="text-xs font-semibold text-muted-foreground">
              Lets friends pay you back with one tap from the settle-up screen.
            </p>
          </div>
        )}
      </fieldset>
    </ResponsiveSheet>
  );
}

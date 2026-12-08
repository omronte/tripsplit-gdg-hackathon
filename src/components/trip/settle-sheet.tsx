"use client";

import { ArrowRight, Smartphone } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import * as React from "react";
import { toast } from "sonner";
import { MemberAvatar } from "@/components/member-avatar";
import { ResponsiveSheet } from "@/components/responsive-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { parseAmount, toInputValue } from "@/lib/money";
import { recordSettlement } from "@/server/actions/settlements";
import { cn } from "cn";
import { useTrip } from "./trip-provider";

export interface SettleTarget {
  fromId: string;
  toId: string;
  amountMinor: number;
}

/** UPI deep link (NPCI spec). Only meaningful for INR. */
export function upiLink(opts: { upiId: string; name: string; amountMinor: number; note: string }) {
  const params = new URLSearchParams({
    pa: opts.upiId,
    pn: opts.name,
    am: (opts.amountMinor / 100).toFixed(2),
    cu: "INR",
    tn: opts.note.slice(0, 50),
  });
  return `upi://pay?${params.toString()}`;
}

const METHODS = ["UPI", "Cash", "Bank transfer", "Other"] as const;

export function SettleSheet({
  target,
  onClose,
}: {
  target: SettleTarget | null;
  onClose: () => void;
}) {
  const { trip, memberById, money, me } = useTrip();
  const from = target ? memberById.get(target.fromId) : undefined;
  const to = target ? memberById.get(target.toId) : undefined;
  const [amount, setAmount] = React.useState("");
  const [method, setMethod] = React.useState<(typeof METHODS)[number]>("UPI");
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  const [last, setLast] = React.useState(target);
  if (target !== last) {
    setLast(target);
    if (target) {
      setAmount(toInputValue(target.amountMinor, trip.currency));
      setError(null);
      setMethod(trip.currency === "INR" && memberById.get(target.toId)?.upiId ? "UPI" : "Cash");
    }
  }

  const amountMinor = parseAmount(amount, trip.currency);
  const canUpi = trip.currency === "INR" && Boolean(to?.upiId);
  const link =
    canUpi && to && amountMinor && amountMinor > 0
      ? upiLink({
          upiId: to.upiId!,
          name: to.displayName,
          amountMinor,
          note: `${trip.name} settle-up`,
        })
      : null;

  function save() {
    if (!target || !amountMinor || amountMinor <= 0)
      return setError("Enter the amount that was paid");
    startTransition(async () => {
      const res = await recordSettlement({
        tripId: trip.id,
        fromId: target.fromId,
        toId: target.toId,
        amountMinor,
        paidOn: trip.today,
        method,
      });
      if (!res.ok) return setError(res.error);
      toast.success(`Recorded: ${from?.displayName} paid ${to?.displayName} ${money(amountMinor)}`);
      onClose();
    });
  }

  const payerIsMe = target?.fromId === me.id;

  return (
    <ResponsiveSheet
      open={Boolean(target)}
      onOpenChange={(o) => !o && onClose()}
      title="Record a payment"
      description="Once it's recorded, everyone's balances update."
      size="sm"
      footer={
        <>
          {error && (
            <p role="alert" className="flex-1 text-sm font-bold text-destructive">
              {error}
            </p>
          )}
          <Button size="lg" className="ml-auto" onClick={save} disabled={pending}>
            {pending ? "Saving…" : "Mark as paid"}
          </Button>
        </>
      }
    >
      {from && to && (
        <div className="flex flex-col gap-5">
          <div className="flex items-center justify-center gap-3 rounded-2xl border-2 border-ink bg-paper p-4">
            <div className="flex flex-col items-center gap-1 text-sm font-bold">
              <MemberAvatar
                name={from.displayName}
                color={from.color}
                image={from.image}
                size="lg"
              />
              {from.id === me.id ? "You" : from.displayName}
            </div>
            <ArrowRight className="size-6 shrink-0" />
            <div className="flex flex-col items-center gap-1 text-sm font-bold">
              <MemberAvatar name={to.displayName} color={to.color} image={to.image} size="lg" />
              {to.id === me.id ? "You" : to.displayName}
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="settle-amount" className="font-bold">
              Amount
            </Label>
            <Input
              id="settle-amount"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
              className="text-lg font-extrabold money"
            />
            {amountMinor !== null &&
              target &&
              amountMinor < target.amountMinor &&
              amountMinor > 0 && (
                <p className="text-xs font-semibold text-muted-foreground">
                  Partial payment — {money(target.amountMinor - amountMinor)} will still be owed.
                </p>
              )}
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-sm font-bold" id="method-label">
              Paid with
            </span>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-labelledby="method-label">
              {METHODS.map((m) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={method === m}
                  onClick={() => setMethod(m)}
                  className={cn(
                    "h-9 rounded-full border-2 border-ink px-3.5 text-sm font-bold",
                    method === m ? "bg-ink text-cream" : "bg-paper",
                  )}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
          {method === "UPI" &&
            (link ? (
              <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-ink bg-pop-mint/50 p-4 text-center">
                {payerIsMe && (
                  <Button variant="ink" render={<a href={link} />} className="sm:hidden">
                    <Smartphone /> Open UPI app
                  </Button>
                )}
                <div className="rounded-xl border-2 border-ink bg-white p-2">
                  <QRCodeSVG
                    value={link}
                    size={148}
                    marginSize={1}
                    title={`UPI QR to pay ${to.displayName}`}
                  />
                </div>
                <p className="text-xs font-semibold">
                  Scan with any UPI app to pay <span className="font-extrabold">{to.upiId}</span>.
                  Come back and tap “Mark as paid” when it&apos;s done.
                </p>
              </div>
            ) : (
              <p className="rounded-2xl border-2 border-dashed border-ink/40 p-3 text-xs font-semibold text-muted-foreground">
                {trip.currency !== "INR"
                  ? "UPI works for INR trips only."
                  : `${to.displayName} hasn't added a UPI ID yet. They can add one on the People page — or just record the payment.`}
              </p>
            ))}
        </div>
      )}
    </ResponsiveSheet>
  );
}

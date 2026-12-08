"use client";

import { ArrowRight } from "lucide-react";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { signInAsGuest } from "@/server/actions/auth";

export function GuestForm({
  callbackUrl,
  cta = "Continue",
}: {
  callbackUrl: string;
  cta?: string;
}) {
  const [state, action, pending] = React.useActionState(signInAsGuest, { error: null });
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="callbackUrl" value={callbackUrl} />
      <Label htmlFor="guest-name" className="font-bold">
        Your name
      </Label>
      <div className="flex gap-2">
        <Input
          id="guest-name"
          name="name"
          placeholder="e.g. Riya"
          autoComplete="given-name"
          maxLength={40}
          required
          aria-invalid={Boolean(state.error)}
          aria-describedby={state.error ? "guest-error" : undefined}
        />
        <Button type="submit" variant="ink" disabled={pending} className="shrink-0">
          {pending ? "…" : cta} <ArrowRight />
        </Button>
      </div>
      {state.error && (
        <p id="guest-error" role="alert" className="text-sm font-bold text-destructive">
          {state.error}
        </p>
      )}
    </form>
  );
}

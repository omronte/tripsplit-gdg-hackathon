"use client";

import { ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { normaliseJoinCode } from "@/lib/ids";
import { previewJoinCode } from "@/server/actions/trips";

export function JoinCodeForm() {
  const router = useRouter();
  const [code, setCode] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        startTransition(async () => {
          const res = await previewJoinCode(code);
          if (!res.ok) return setError(res.error);
          router.push(`/join/${res.data.code}`);
        });
      }}
    >
      <div className="flex gap-2">
        <Input
          aria-label="Invite code"
          placeholder="K7M2QX"
          value={code}
          maxLength={12}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => setCode(normaliseJoinCode(e.target.value))}
          className="font-mono text-lg font-extrabold tracking-[0.2em] uppercase"
          aria-invalid={Boolean(error)}
        />
        <Button
          type="submit"
          variant="ink"
          disabled={pending || code.length < 4}
          aria-label="Find trip"
        >
          <ArrowRight />
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm font-bold text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}

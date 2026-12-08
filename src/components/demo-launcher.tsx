"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { openDemoTrip } from "@/server/actions/demo";

/** Creates (or reopens) the visitor's demo trip and goes there. */
export function DemoLauncher({ fresh }: { fresh: boolean }) {
  const router = useRouter();
  const [error, setError] = React.useState<string | null>(null);
  const started = React.useRef(false);

  const launch = React.useCallback(
    async (makeFresh: boolean) => {
      setError(null);
      const res = await openDemoTrip({ fresh: makeFresh });
      if (!res.ok) return setError(res.error);
      if (res.data.tripId) router.replace(`/t/${res.data.tripId}`);
    },
    [router],
  );

  React.useEffect(() => {
    if (started.current) return;
    started.current = true;
    void launch(fresh);
  }, [launch, fresh]);

  if (error) {
    return (
      <div className="flex flex-col gap-3">
        <p role="alert" className="font-bold text-destructive">
          {error}
        </p>
        <Button onClick={() => launch(fresh)}>Try again</Button>
      </div>
    );
  }
  return (
    <p className="flex items-center justify-center gap-2 font-bold" role="status">
      <span className="size-3 animate-ping rounded-full bg-tangerine" /> Setting up your trip…
    </p>
  );
}

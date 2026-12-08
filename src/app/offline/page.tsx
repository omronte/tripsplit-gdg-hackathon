import type { Metadata } from "next";
import { WifiOff } from "lucide-react";
import { Logo } from "@/components/logo";
import { ReloadButton } from "./reload-button";

export const metadata: Metadata = { title: "You're offline · TripKhata" };

/** Served by the service worker when there's no connection. */
export default function OfflinePage() {
  return (
    <main
      id="main"
      tabIndex={-1}
      className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-6 px-6 py-16 text-center"
    >
      <Logo />
      <div className="flex size-20 items-center justify-center rounded-3xl border-2 border-ink bg-pop-yellow shadow-pop">
        <WifiOff className="size-9" />
      </div>
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-extrabold tracking-tight">You&apos;re offline</h1>
        <p className="font-semibold text-muted-foreground">
          TripKhata needs a connection so everyone sees the same balances. Your trip is safe —
          reconnect and pick up where you left off.
        </p>
      </div>
      <ReloadButton />
    </main>
  );
}

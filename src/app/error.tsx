"use client";

import { RefreshCw } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";

export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main
      id="main"
      tabIndex={-1}
      className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-16"
    >
      <EmptyState
        icon={<RefreshCw />}
        title="That didn't load"
        action={
          <Button onClick={reset}>
            <RefreshCw /> Try again
          </Button>
        }
      >
        Something went wrong on our side. Your data is safe — try again in a moment.
      </EmptyState>
    </main>
  );
}

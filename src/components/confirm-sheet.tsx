"use client";

import * as React from "react";
import { ResponsiveSheet } from "@/components/responsive-sheet";
import { Button } from "@/components/ui/button";

/** Small confirmation step for destructive actions (no browser dialogs). */
export function ConfirmSheet({
  open,
  onOpenChange,
  title,
  children,
  confirmLabel,
  onConfirm,
  destructive = true,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children?: React.ReactNode;
  confirmLabel: string;
  /** Return false to keep the sheet open (e.g. when the action failed). */
  onConfirm: () => Promise<boolean | void> | boolean | void;
  destructive?: boolean;
}) {
  const [pending, startTransition] = React.useTransition();
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            Cancel
          </Button>
          <Button
            variant={destructive ? "destructive" : "default"}
            className="ml-auto"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const ok = await onConfirm();
                if (ok !== false) onOpenChange(false);
              })
            }
          >
            {pending ? "Working…" : confirmLabel}
          </Button>
        </>
      }
    >
      {children && <div className="text-sm font-medium text-muted-foreground">{children}</div>}
    </ResponsiveSheet>
  );
}

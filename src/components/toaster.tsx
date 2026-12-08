"use client";

import { Toaster as Sonner } from "sonner";

export function Toaster() {
  return (
    <Sonner
      position="top-center"
      offset={16}
      mobileOffset={12}
      visibleToasts={3}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            "flex w-full items-center gap-3 rounded-2xl border-2 border-ink bg-paper px-4 py-3 font-sans text-sm font-semibold text-ink shadow-pop-sm",
          success: "bg-pop-mint",
          error: "bg-pop-pink",
          title: "flex-1",
          actionButton:
            "press ml-auto shrink-0 rounded-full border-2 border-ink bg-ink px-3 py-1 text-xs font-bold text-cream",
          icon: "shrink-0",
        },
      }}
    />
  );
}

import * as React from "react"
import { cn } from "cn"

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex field-sizing-content min-h-20 w-full rounded-xl border-2 border-ink bg-paper px-3.5 py-2.5 text-base font-medium transition-shadow outline-none placeholder:font-normal placeholder:text-muted-foreground focus-visible:shadow-pop-sm focus-visible:outline-none disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-60 aria-invalid:border-destructive aria-invalid:shadow-[3px_3px_0_0_var(--destructive)]",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }

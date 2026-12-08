import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const badgeVariants = cva(
  "group/badge inline-flex h-6 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-lg border-2 border-ink px-2 text-xs font-bold whitespace-nowrap text-ink has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&>svg]:pointer-events-none [&>svg]:size-3.5!",
  {
    variants: {
      variant: {
        default: "bg-paper",
        secondary: "bg-muted",
        tangerine: "bg-tangerine",
        cobalt: "bg-cobalt text-white",
        ink: "border-ink bg-ink text-cream",
        yellow: "bg-pop-yellow",
        mint: "bg-pop-mint",
        pink: "bg-pop-pink",
        lilac: "bg-pop-lilac",
        sky: "bg-pop-sky",
        destructive: "bg-destructive text-white",
        outline: "border-dashed bg-transparent",
        ghost: "border-transparent bg-transparent",
        link: "border-transparent text-cobalt-deep underline-offset-4 hover:underline",
      },
      tilt: {
        none: "",
        left: "-rotate-2",
        right: "rotate-2",
      },
    },
    defaultVariants: {
      variant: "default",
      tilt: "none",
    },
  }
)

function Badge({
  className,
  variant = "default",
  tilt = "none",
  render,
  ...props
}: useRender.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(
      {
        className: cn(badgeVariants({ variant, tilt }), className),
      },
      props
    ),
    render,
    state: {
      slot: "badge",
      variant,
    },
  })
}

export { Badge, badgeVariants }

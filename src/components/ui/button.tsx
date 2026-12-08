import * as React from "react"
import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-full border-2 border-ink font-bold whitespace-nowrap outline-none select-none disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5",
  {
    variants: {
      variant: {
        /** Main call to action — tangerine sticker. */
        default: "press bg-tangerine text-ink shadow-pop-sm",
        /** Strong secondary action — cobalt. */
        cobalt: "press bg-cobalt text-white shadow-pop-sm",
        /** Neutral action — white sticker. */
        outline: "press bg-paper text-ink shadow-pop-sm hover:bg-cream",
        secondary: "press bg-paper text-ink shadow-pop-xs hover:bg-cream",
        /** Solid black — nav, toggles. */
        ink: "bg-ink text-cream hover:bg-ink/90",
        ghost: "border-transparent bg-transparent hover:bg-muted aria-expanded:bg-muted",
        destructive: "press bg-destructive text-white shadow-pop-sm",
        link: "h-auto border-transparent px-0 text-cobalt-deep underline-offset-4 hover:underline",
        /** For use on cobalt/dark surfaces. */
        inverse: "border-white bg-transparent text-white hover:bg-white/10",
      },
      size: {
        default: "h-11 gap-2 px-5 text-[15px]",
        sm: "h-9 gap-1.5 px-3.5 text-sm [&_svg:not([class*='size-'])]:size-4",
        lg: "h-13 gap-2 px-6 text-base",
        icon: "size-11",
        "icon-sm": "size-9 [&_svg:not([class*='size-'])]:size-4",
        "icon-lg": "size-14 [&_svg:not([class*='size-'])]:size-6",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  render,
  nativeButton,
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  // Rendered as something else (e.g. a <Link>): not a native <button>.
  const isNative =
    nativeButton ?? (render === undefined || (React.isValidElement(render) && render.type === "button"))
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      render={render}
      nativeButton={isNative}
      {...props}
    />
  )
}

export { Button, buttonVariants }

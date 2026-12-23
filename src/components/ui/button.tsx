// klar:primitive — generator-owned (Klar design system). An update replaces this file; edits here do not survive.
import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

/*
 * The look is the Klar DS's recipe classes (`klar-ds.css`, loaded in the cascade layer `klar-ds` BELOW
 * Tailwind's utilities): the recipe gives shape, colour, hover, focus and disabled; a utility a page sets
 * (width, height, padding, its own colour) still wins. variant × size picks the recipe:
 *
 *   text sizes (default, sm, lg)                 icon sizes (icon, icon-sm, icon-lg)
 *   default      klar-button                     klar-icon-button
 *   destructive  klar-button klar-button-danger  klar-icon-button klar-button-danger
 *   secondary    klar-button-secondary           klar-icon-button-secondary
 *   ghost, link  klar-button-ghost               klar-icon-button-transparent
 *   outline      neutral frame, no recipe yet    klar-icon-button-secondary (the DS's neutral framed pill)
 *
 * `sm` stays at 14px (the DS's small button is 12px/22px — open with the DS owner). The 5px corner of a
 * text button holds against a page's `rounded-*` (index.css, `[data-slot="button"]:not([data-icon])`).
 */
const TEXT = ["default", "sm", "lg"] as const
const ICON = ["icon", "icon-sm", "icon-lg"] as const

const buttonVariants = cva(
  "shrink-0 whitespace-nowrap disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: { default: "", destructive: "", outline: "", secondary: "", ghost: "", link: "" },
      size: {
        default: "",
        sm: "h-8 text-sm font-medium",
        lg: "h-10 px-4",
        icon: "",
        "icon-sm": "klar-icon-button-small",
        "icon-lg": "",
      },
    },
    compoundVariants: [
      { variant: "default", size: [...TEXT], class: "klar-button" },
      { variant: "destructive", size: [...TEXT], class: "klar-button klar-button-danger" },
      { variant: "secondary", size: [...TEXT], class: "klar-button klar-button-secondary" },
      { variant: ["ghost", "link"], size: [...TEXT], class: "klar-button klar-button-ghost" },
      {
        variant: "outline",
        size: [...TEXT],
        class:
          "klar-button border border-input bg-transparent py-[calc(0.5rem-1px)] font-medium text-foreground hover:bg-muted disabled:text-muted-foreground",
      },
      { variant: "default", size: [...ICON], class: "klar-icon-button" },
      { variant: "destructive", size: [...ICON], class: "klar-icon-button klar-button-danger" },
      { variant: ["outline", "secondary"], size: [...ICON], class: "klar-icon-button klar-icon-button-secondary" },
      { variant: ["ghost", "link"], size: [...ICON], class: "klar-icon-button-transparent" },
    ],
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot : "button"

  return (
    <Comp
      data-slot="button"
      data-icon={size === "icon" || size === "icon-sm" || size === "icon-lg" ? "" : undefined}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }

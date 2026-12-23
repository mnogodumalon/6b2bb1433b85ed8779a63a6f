// klar:primitive — generator-owned (Klar design system). An update replaces this file; edits here do not survive.
import * as React from "react"

import { cn } from "@/lib/utils"

/* `klar-input-field` (16px, 8px padding, 10px corner, frame border-default-secondary, no ring: the frame
   darkens on focus). The recipe sits below Tailwind's utilities, so a page's `pl-9`, `h-8`, `text-sm` hold. */
function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "klar-input-field w-full min-w-0 selection:bg-primary selection:text-primary-foreground",
        "file:mr-2 file:inline-flex file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground",
        "aria-invalid:border-destructive disabled:pointer-events-none disabled:cursor-not-allowed disabled:text-muted-foreground",
        className
      )}
      {...props}
    />
  )
}

export { Input }

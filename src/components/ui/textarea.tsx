// klar:primitive — generator-owned (Klar design system). An update replaces this file; edits here do not survive.
import * as React from "react"

import { cn } from "@/lib/utils"

/* `klar-input-field`, like <Input>. */
function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "klar-input-field flex field-sizing-content min-h-16 w-full",
        "aria-invalid:border-destructive disabled:cursor-not-allowed disabled:text-muted-foreground",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }

// klar:primitive — generator-owned (Klar design system). An update replaces this file; edits here do not survive.
import * as React from "react"
import * as LabelPrimitive from "@radix-ui/react-label"

import { cn } from "@/lib/utils"

/* `klar-input-label` (12px / 400, text-default-secondary). The recipe's 8px below the label is left to the
   form's own spacing (`pb-0`): a label also sits BESIDE a control. The text of a checkbox or switch is no
   field label — next to or around one it reads as body text. */
function Label({
  className,
  ...props
}: React.ComponentProps<typeof LabelPrimitive.Root>) {
  return (
    <LabelPrimitive.Root
      data-slot="label"
      className={cn(
        "klar-input-label flex items-center gap-2 pb-0 select-none",
        "peer-data-[slot=checkbox]:text-sm peer-data-[slot=checkbox]:text-foreground has-[[data-slot=checkbox]]:text-sm has-[[data-slot=checkbox]]:text-foreground",
        "peer-data-[slot=switch]:text-sm peer-data-[slot=switch]:text-foreground has-[[data-slot=switch]]:text-sm has-[[data-slot=switch]]:text-foreground",
        "group-data-[disabled=true]:pointer-events-none peer-disabled:cursor-not-allowed",
        className
      )}
      {...props}
    />
  )
}

export { Label }

import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { Slot } from "radix-ui"

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "group/badge inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-full border border-transparent px-2 py-0.5 text-xs font-medium whitespace-nowrap transition-all focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&>svg]:pointer-events-none [&>svg]:size-3!",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground [a]:hover:bg-primary/80",
        secondary:
          "bg-secondary text-secondary-foreground [a]:hover:bg-secondary/80",
        destructive:
          "bg-destructive/10 text-destructive focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:focus-visible:ring-destructive/40 [a]:hover:bg-destructive/20",
        outline:
          "border-border text-foreground [a]:hover:bg-muted [a]:hover:text-muted-foreground",
        ghost:
          "hover:bg-muted hover:text-muted-foreground dark:hover:bg-muted/50",
        link: "text-rb-gold underline-offset-4 hover:underline",
        // Durum etiketleri (DESIGN.md "Durum etiketi"): soluk dolgu + koyu yazı tonu, her temada ≥4,5:1.
        // Renk tek başına anlam taşımaz: etiketin metni durumu söyler ("Hazır", "Gecikti").
        neutral: "bg-rb-neutral-bg text-muted-foreground",
        success: "bg-rb-green-bg text-rb-green",
        warning: "bg-rb-amber-bg text-rb-amber",
        danger: "bg-rb-red-bg text-rb-red",
        info: "bg-rb-info-bg text-rb-info",
        // "Dolu" masa: turuncu, uyarıdan (amber) ayrı. busy aynı görünümün anlamlı adı.
        orange: "bg-rb-orange-bg text-rb-orange",
        busy: "bg-rb-orange-bg text-rb-orange",
        brand: "bg-rb-gold-bg text-rb-gold",
        // Dolu, dikkat çeken sayaç/rozet (ör. menüdeki okunmamış sayısı).
        solid: "bg-foreground text-background",
      },
      size: {
        default: "",
        // Kart üstündeki okunur durum etiketi: 24 px, 13 px yazı.
        lg: "h-6 px-2.5 text-label font-semibold",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Badge({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "span"

  return (
    <Comp
      data-slot="badge"
      data-variant={variant}
      className={cn(badgeVariants({ variant, size }), className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants }

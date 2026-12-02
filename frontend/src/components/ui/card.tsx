import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import type { LucideIcon } from "lucide-react"

import { cn } from "@/lib/utils"

// Kart: uygulamanın tek kart kalıbı (DESIGN.md "Kart"). Kenarlıklı, gölgesiz, bg-card, rounded-xl.
// Elle "rounded-xl border border-border bg-card p-4" yazmak yerine <Card padding="md"> kullanılır.
const cardVariants = cva(
  "group/card flex flex-col rounded-xl border border-border bg-card text-card-foreground",
  {
    variants: {
      padding: {
        none: "",
        sm: "gap-2 p-3",
        md: "gap-3 p-4",
        lg: "gap-4 p-5",
      },
      // Tıklanabilir kart (masa, sipariş): üzerine gelince kenar koyulaşır. Kartın tamamı tıklanıyorsa div yerine
      // <button type="button" className={cardVariants({ interactive: true })}> çizin (klavye ve ekran okuyucu için).
      interactive: {
        true: "transition-colors hover:border-muted-foreground/40 focus-within:border-ring",
        false: "",
      },
      // Seçili kart (ör. ödeme yöntemi, seçili masa): tek seçili dili, koyu kenar + çok hafif dolgu.
      selected: {
        true: "border-selected ring-1 ring-selected",
        false: "",
      },
    },
    defaultVariants: { padding: "md", interactive: false, selected: false },
  }
)

function Card({
  className,
  padding,
  interactive,
  selected,
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof cardVariants>) {
  return (
    <div
      data-slot="card"
      className={cn(cardVariants({ padding, interactive, selected }), className)}
      {...props}
    />
  )
}

function CardHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-header"
      className={cn("flex items-start justify-between gap-3", className)}
      {...props}
    />
  )
}

function CardTitle({ className, ...props }: React.ComponentProps<"h3">) {
  return (
    <h3
      data-slot="card-title"
      className={cn("text-title font-semibold text-foreground", className)}
      {...props}
    />
  )
}

function CardDescription({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="card-description"
      className={cn("text-label text-muted-foreground", className)}
      {...props}
    />
  )
}

function CardAction({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-action"
      className={cn("flex shrink-0 items-center gap-2", className)}
      {...props}
    />
  )
}

function CardContent({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-content" className={cn("text-body", className)} {...props} />
}

function CardFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-footer"
      className={cn("mt-auto flex items-center gap-2 border-t border-border pt-3", className)}
      {...props}
    />
  )
}

type StatTone = "neutral" | "success" | "warning" | "danger" | "brand"

const STAT_ICON_TONE: Record<StatTone, string> = {
  neutral: "bg-muted text-muted-foreground",
  success: "bg-rb-green-bg text-rb-green",
  warning: "bg-rb-amber-bg text-rb-amber",
  danger: "bg-rb-red-bg text-rb-red",
  brand: "bg-rb-gold-bg text-rb-gold",
}

interface StatCardProps extends Omit<React.ComponentProps<"div">, "children"> {
  label: string
  value: React.ReactNode
  /** Sayının altındaki kısa not: "dünden +%12", "3 masa açık". */
  hint?: React.ReactNode
  icon?: LucideIcon
  /** Yalnız ikon kutusunu renklendirir; kartın zemini her zaman nötr (KPI kartları tek dilde). */
  tone?: StatTone
}

// KPI kartı: etiket + büyük sayı + alt not. Genel Bakış, Kasalar, Raporlar ve kasa özetinde aynı bileşen.
function StatCard({ label, value, hint, icon: Icon, tone = "neutral", className, ...props }: StatCardProps) {
  return (
    <Card padding="md" className={cn("gap-2", className)} {...props}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-label font-medium text-muted-foreground">{label}</p>
        {Icon && (
          <span className={cn("flex size-8 items-center justify-center rounded-lg", STAT_ICON_TONE[tone])}>
            <Icon className="size-4" aria-hidden="true" />
          </span>
        )}
      </div>
      <p className="text-display font-bold tabular-nums text-foreground">{value}</p>
      {hint && <p className="text-label text-muted-foreground">{hint}</p>}
    </Card>
  )
}

export {
  Card,
  CardHeader,
  CardFooter,
  CardTitle,
  CardAction,
  CardDescription,
  CardContent,
  StatCard,
  cardVariants,
}

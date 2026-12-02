import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

// Çip ve segment seçici: uygulamanın TEK "seçili" görünümü (DESIGN.md "Seçili durum").
// Seçili = koyu dolgu (bg-selected: açık temada koyu kahve, koyu temada krem). Seçili değil = çerçeveli, ikincil yazı.
// Mavi, altın ya da bej dolgulu seçili çip yazılmaz; altın ana eylem düğmesine ayrılmıştır.
const chipVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full border font-medium whitespace-nowrap transition-colors outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      selected: {
        true: "border-selected bg-selected text-selected-foreground",
        false: "border-border bg-card text-muted-foreground hover:border-muted-foreground/50 hover:text-foreground",
      },
      size: {
        // Panel (yönetim) ekranları: 36 px.
        default: "h-9 px-3.5 text-body",
        sm: "h-8 px-3 text-label",
        // Garson / kasa / mutfak ve müşteri ekranları: 44 px.
        touch: "h-11 px-4 text-body font-semibold",
      },
    },
    defaultVariants: { selected: false, size: "default" },
  }
)

interface ChipProps extends Omit<React.ComponentProps<"button">, "children">, Omit<VariantProps<typeof chipVariants>, "selected"> {
  selected?: boolean
  /** Etiketin yanında soluk sayı: "Tümü 24". */
  count?: number
  children: React.ReactNode
}

// Filtre çipi (Tümü / kategori / durum). Tek seçimli grupta SegmentedControl, çok seçimli ya da serbest dizilimde Chip.
function Chip({ selected = false, size, count, className, children, type, ...props }: ChipProps) {
  return (
    <button
      type={type ?? "button"}
      aria-pressed={selected}
      data-slot="chip"
      data-selected={selected || undefined}
      className={cn(chipVariants({ selected, size }), className)}
      {...props}
    >
      {children}
      {count !== undefined && (
        <span className={cn("tabular-nums", selected ? "opacity-75" : "text-muted-foreground")}>{count}</span>
      )}
    </button>
  )
}

interface SegmentOption<T extends string | number> {
  value: T
  label: React.ReactNode
  count?: number
  disabled?: boolean
}

interface SegmentedControlProps<T extends string | number> {
  options: SegmentOption<T>[]
  value: T
  onChange: (value: T) => void
  /** Ekran okuyucu için grubun adı ("Sipariş durumu"). */
  label: string
  size?: VariantProps<typeof chipVariants>["size"]
  className?: string
}

// Tek seçimli segment: role="radiogroup", ok tuşlarıyla gezilir. Görünüm Chip ile aynı.
function SegmentedControl<T extends string | number>({ options, value, onChange, label, size, className }: SegmentedControlProps<T>) {
  const refs = React.useRef<(HTMLButtonElement | null)[]>([])
  const enabled = options.map((o, i) => (o.disabled ? -1 : i)).filter(i => i >= 0)
  // Hiçbiri seçili değilse ilk etkin seçenek Tab ile odaklanabilir kalır.
  const focusIndex = options.findIndex(o => o.value === value && !o.disabled)
  const tabStop = focusIndex >= 0 ? focusIndex : enabled[0]

  const onKeyDown = (event: React.KeyboardEvent, index: number) => {
    const forward = event.key === "ArrowRight" || event.key === "ArrowDown"
    const back = event.key === "ArrowLeft" || event.key === "ArrowUp"
    if (!forward && !back) return
    event.preventDefault()
    const pos = enabled.indexOf(index)
    const next = enabled[(pos + (forward ? 1 : -1) + enabled.length) % enabled.length]
    if (next === undefined) return
    refs.current[next]?.focus()
    onChange(options[next].value)
  }

  return (
    <div role="radiogroup" aria-label={label} className={cn("flex flex-wrap gap-2", className)}>
      {options.map((option, index) => {
        const selected = option.value === value
        return (
          <button
            key={String(option.value)}
            ref={el => { refs.current[index] = el }}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={option.disabled}
            tabIndex={index === tabStop ? 0 : -1}
            onClick={() => onChange(option.value)}
            onKeyDown={event => onKeyDown(event, index)}
            data-selected={selected || undefined}
            className={chipVariants({ selected, size })}
          >
            {option.label}
            {option.count !== undefined && (
              <span className={cn("tabular-nums", selected ? "opacity-75" : "text-muted-foreground")}>{option.count}</span>
            )}
          </button>
        )
      })}
    </div>
  )
}

export { Chip, SegmentedControl, chipVariants }
export type { SegmentOption }

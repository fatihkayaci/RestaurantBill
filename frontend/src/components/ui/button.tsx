import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { Slot } from "radix-ui"
import { Loader2 } from "lucide-react"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-lg border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/80",
        // Kurallar: frontend/DESIGN.md. Ekranda tek ana eylem: primary (altın). Yanındakiler secondary ya da ghost.
        // success = "para alındı / servis edildi / hazır" onayı, danger = onay penceresindeki geri alınamaz son adım,
        // destructive = listede "Sil" gibi ikincil tehlikeli tetik. Mavi düğme rengi değildir.
        primary: "bg-rb-gold text-rb-gold-foreground hover:bg-rb-gold/85",
        success: "bg-rb-green-strong text-rb-green-foreground hover:bg-rb-green-strong/90",
        danger: "bg-rb-red text-rb-red-foreground hover:bg-rb-red/85",
        "danger-ghost": "border-rb-red/30 bg-transparent text-rb-red hover:bg-rb-red-bg",
        outline:
          "border-border bg-background shadow-xs hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50",
        // İkincil eylem (İptal, Düzenle, Filtrele): kart zemininde çerçeveli düğme.
        secondary:
          "border-border bg-card text-foreground hover:bg-muted aria-expanded:bg-muted dark:hover:bg-muted",
        ghost:
          "hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:hover:bg-muted/50",
        destructive:
          "bg-destructive/10 text-destructive hover:bg-destructive/20 focus-visible:border-destructive/40 focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:hover:bg-destructive/30 dark:focus-visible:ring-destructive/40",
        // Koyu yüzey (kenar çubuğu, üst bar: bg-sidebar, .rb-on-dark) üstündeki ikincil düğme: yarı saydam beyaz zemin,
        // altın odak halkası (ring-ring koyu zeminde 2,5:1 kalıyordu). Ana eylem koyu barda da primary'dir.
        "on-dark":
          "border-white/10 bg-white/5 text-sidebar-foreground/75 hover:bg-white/10 hover:text-sidebar-foreground aria-expanded:bg-white/10 aria-expanded:text-sidebar-foreground focus-visible:ring-rb-gold/70",
        // Bağlantı görünümlü eylem: koyu altın yazı (açık zeminde 5,6:1). Eskiden text-primary idi (2,2:1, okunmuyordu).
        // Satır içinde kullanılır: boyutu yazıdan gelir, size sınıflarının yükseklik/iç boşluğu uygulanmaz (compoundVariants).
        link: "text-rb-gold underline-offset-4 hover:underline",
      },
      size: {
        default:
          "h-9 gap-1.5 px-2.5 in-data-[slot=button-group]:rounded-md has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        xs: "h-6 gap-1 rounded-[min(var(--radius-md),8px)] px-2 text-xs in-data-[slot=button-group]:rounded-md has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1 rounded-[min(var(--radius-md),10px)] px-2.5 in-data-[slot=button-group]:rounded-md has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5",
        lg: "h-10 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        // Rol ekranları (garson / mutfak / kasa / kurye) ve müşteri ekranları için dokunmatik boyutlar (en az 44 px).
        touch: "h-12 gap-2 rounded-xl px-4 text-body font-semibold [&_svg:not([class*='size-'])]:size-5",
        "touch-lg": "h-14 gap-2 rounded-xl px-5 text-title font-semibold [&_svg:not([class*='size-'])]:size-5",
        icon: "size-9",
        "icon-xs":
          "size-6 rounded-[min(var(--radius-md),8px)] in-data-[slot=button-group]:rounded-md [&_svg:not([class*='size-'])]:size-3",
        "icon-sm":
          "size-8 rounded-[min(var(--radius-md),10px)] in-data-[slot=button-group]:rounded-md",
        "icon-lg": "size-10",
        // Dokunmatik ikon düğmesi: 44 px (kapat, adet −/+).
        "icon-touch": "size-11 rounded-xl [&_svg:not([class*='size-'])]:size-5",
      },
    },
    // compoundVariants size sınıflarından sonra yazılır; böylece link'te h-9/px-2.5 gibi boyutlar ezilir.
    compoundVariants: [
      { variant: "link", class: "h-auto gap-1 rounded-sm p-0 has-data-[icon=inline-end]:pr-0 has-data-[icon=inline-start]:pl-0" },
    ],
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
  asChild = false,
  loading = false,
  type,
  disabled,
  children,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
    /** İstek sürerken: düğme kilitlenir, metnin önünde dönen simge çıkar (aria-busy). */
    loading?: boolean
  }) {
  if (asChild) {
    return (
      <Slot.Root
        data-slot="button"
        data-variant={variant}
        data-size={size}
        className={cn(buttonVariants({ variant, size, className }))}
        {...props}
      >
        {children}
      </Slot.Root>
    )
  }

  return (
    <button
      data-slot="button"
      data-variant={variant}
      data-size={size}
      // Form içinde yanlışlıkla gönderim olmasın: tür verilmezse "button".
      type={type ?? "button"}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    >
      {loading && <Loader2 className="animate-spin" aria-hidden="true" />}
      {children}
    </button>
  )
}

export { Button, buttonVariants }

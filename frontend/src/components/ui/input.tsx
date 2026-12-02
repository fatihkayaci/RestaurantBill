import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { ChevronDown } from "lucide-react"

import { cn } from "@/lib/utils"

// Form alanları (DESIGN.md "Form"): bej "çukur" zemin (bg-field), ince kenar, odakta koyu altın halka.
// lib/formStyles.ts'teki inputClass ile aynı görünüm; yeni kodda bu bileşenler kullanılır.
const fieldControlVariants = cva(
  "w-full min-w-0 rounded-lg border border-input bg-field text-foreground transition-[color,box-shadow,border-color] outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40",
  {
    variants: {
      size: {
        // Panel: 40 px. 16 px altı yazı iOS'ta odakta yakınlaştırma yapar; telefonda text-base, md üstünde text-body.
        default: "h-10 px-3 text-base md:text-body",
        sm: "h-9 px-2.5 text-base md:text-label",
        // Garson / kasa / müşteri: 48 px.
        touch: "h-12 px-3.5 text-base",
      },
    },
    defaultVariants: { size: "default" },
  }
)

type FieldControlSize = VariantProps<typeof fieldControlVariants>["size"]

function Input({ className, type, size, ...props }: Omit<React.ComponentProps<"input">, "size"> & { size?: FieldControlSize }) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        fieldControlVariants({ size }),
        "file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-label file:font-medium file:text-foreground",
        className
      )}
      {...props}
    />
  )
}

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(fieldControlVariants({ size: "default" }), "h-auto min-h-20 py-2.5", className)}
      {...props}
    />
  )
}

// Yerel <select>: telefonda işletim sisteminin seçicisi açılır, kısa listelerde en iyisi. Uzun ya da aranabilir
// listelerde ui/select (Radix) kullanılır.
function NativeSelect({
  className,
  wrapperClassName,
  size,
  children,
  ...props
}: Omit<React.ComponentProps<"select">, "size"> & {
  size?: FieldControlSize
  /** Genişlik gibi yerleşim sınıfları buraya: wrapperClassName="w-40". */
  wrapperClassName?: string
}) {
  return (
    <div className={cn("relative w-full", wrapperClassName)} data-slot="native-select">
      <select
        className={cn(fieldControlVariants({ size }), "cursor-pointer appearance-none pr-9", className)}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
    </div>
  )
}

export { Input, Textarea, NativeSelect, fieldControlVariants }

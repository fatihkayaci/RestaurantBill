import * as React from "react"

import { cn } from "@/lib/utils"

// Form etiketi görünümü: Field etiketi ve FieldGroup başlığı (legend) aynı. Büyük harf yalnız burada (DESIGN.md §8).
const fieldLabelClass = "text-xs font-semibold tracking-widest uppercase text-muted-foreground"

interface FieldProps {
  label: React.ReactNode
  /** Alanın altındaki kalıcı açıklama: "Müşteri sitesinde görünür", "En az 8 karakter". */
  hint?: React.ReactNode
  /** Doluysa alan kırmızı çerçeve alır, ipucunun yerine hata metni çıkar ve ekran okuyucu okur. */
  error?: React.ReactNode
  required?: boolean
  /** Verilmezse otomatik üretilir; tek çocuğa (Input, NativeSelect, Textarea…) id olarak geçer. */
  id?: string
  className?: string
  /** Tek form denetimi. Field ona id, aria-invalid ve aria-describedby verir. */
  children: React.ReactElement<Record<string, unknown>>
}

// Etiket + denetim + ipucu/hata: etiket her zaman alana bağlı (htmlFor), hata alanın altında görünür.
// Yalnız toast'la doğrulama yapılmaz (DESIGN.md "Form").
function Field({ label, hint, error, required, id, className, children }: FieldProps) {
  const autoId = React.useId()
  const controlId = id ?? (children.props.id as string | undefined) ?? autoId
  const hintId = `${controlId}-hint`
  const errorId = `${controlId}-error`
  const describedBy = [error ? errorId : hint ? hintId : null, children.props["aria-describedby"] as string | undefined]
    .filter(Boolean)
    .join(" ") || undefined

  const control = React.cloneElement(children, {
    id: controlId,
    "aria-invalid": error ? true : (children.props["aria-invalid"] as boolean | undefined),
    "aria-describedby": describedBy,
    required: required ?? children.props.required,
  })

  return (
    <div data-slot="field" className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={controlId} className={fieldLabelClass}>
        {label}
        {required && <span className="ml-0.5 text-rb-red" aria-hidden="true">*</span>}
      </label>
      {control}
      {error ? (
        <p id={errorId} role="alert" className="text-label text-rb-red">{error}</p>
      ) : hint ? (
        <p id={hintId} className="text-label text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  )
}

interface FieldGroupProps {
  /** Grubun başlığı (legend): "Kategoriler", "Kasa kime atanacak?". */
  legend: React.ReactNode
  hint?: React.ReactNode
  /** Grup düzeyinde hata ("En az bir kategori seçin"): başlığın altına değil grubun altına yazılır. */
  error?: React.ReactNode
  required?: boolean
  /** <fieldset>'in sınıfı: içerik aralığı (`space-y-2`, `grid gap-2` gibi). */
  className?: string
  disabled?: boolean
  children: React.ReactNode
}

// Birden çok denetimi tek başlık altında toplar: onay kutusu/çip/seçenek kartı listeleri, radyo grupları.
// <fieldset> + <legend> (ekran okuyucu grubu başlığıyla okur); başlık Field etiketiyle aynı görünür.
// Tek denetim için Field kullanılır.
function FieldGroup({ legend, hint, error, required, className, disabled, children }: FieldGroupProps) {
  const id = React.useId()
  const noteId = `${id}-note`
  return (
    <fieldset
      data-slot="field-group"
      disabled={disabled}
      aria-describedby={error || hint ? noteId : undefined}
      aria-invalid={error ? true : undefined}
      className={cn("min-w-0", className)}
    >
      <legend className={cn(fieldLabelClass, "mb-1.5")}>
        {legend}
        {required && <span className="ml-0.5 text-rb-red" aria-hidden="true">*</span>}
      </legend>
      {children}
      {error ? (
        <p id={noteId} role="alert" className="text-label text-rb-red">{error}</p>
      ) : hint ? (
        <p id={noteId} className="text-label text-muted-foreground">{hint}</p>
      ) : null}
    </fieldset>
  )
}

export { Field, FieldGroup }

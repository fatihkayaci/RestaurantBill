import * as React from "react"

import { cn } from "@/lib/utils"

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
      <label htmlFor={controlId} className="text-xs font-semibold tracking-widest uppercase text-muted-foreground">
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

export { Field }

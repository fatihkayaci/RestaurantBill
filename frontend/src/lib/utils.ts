import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

// index.css'teki yazı ölçeği (text-label, text-body…) tailwind-merge'e tanıtılır. Tanıtılmazsa bu adlar renk sanılır ve
// cn('text-body', 'text-foreground') sonucunda text-body sessizce düşer.
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [{ text: ["label", "body", "title", "heading", "display", "hero", "poster", "billboard"] }],
    },
  },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

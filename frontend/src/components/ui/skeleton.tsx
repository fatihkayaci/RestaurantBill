import { cn } from "@/lib/utils"

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn("animate-pulse rounded-md bg-muted motion-reduce:animate-none", className)}
      {...props}
    />
  )
}

// Yükleme iskeletleri: sayfa açılırken "boş" ya da "0 ₺" görünmesin, verinin geleceği yerin şekli görünsün.

/** Kart ızgarası (ürünler, masalar, KPI). Izgara sınıfını sayfanın gerçek ızgarasıyla aynı verin. */
function SkeletonCards({
  count = 6,
  className = "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3",
  cardClassName = "h-40",
}: {
  count?: number
  className?: string
  cardClassName?: string
}) {
  return (
    <div role="status" aria-label="Yükleniyor" className={className}>
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} className={cn("rounded-xl", cardClassName)} />
      ))}
    </div>
  )
}

/** Satır listesi ya da tablo (çalışanlar, işlemler). */
function SkeletonList({ rows = 5, className }: { rows?: number; className?: string }) {
  return (
    <div role="status" aria-label="Yükleniyor" className={cn("divide-y divide-border rounded-xl border border-border bg-card", className)}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-3.5">
          <Skeleton className="size-9 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-1/3" />
            <Skeleton className="h-3 w-1/5" />
          </div>
          <Skeleton className="h-8 w-20 rounded-lg" />
        </div>
      ))}
    </div>
  )
}

export { Skeleton, SkeletonCards, SkeletonList }

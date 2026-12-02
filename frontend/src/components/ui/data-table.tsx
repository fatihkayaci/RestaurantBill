import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/utils';

// Veri tablosu kabı (DESIGN.md §6 "Tablo"): yalnız görünüm. Sıralama, sayfalama, seçim yok; düz <table> öğeleri,
// ortak sınıflarla. Kenara dayalı durur: Card padding="none" ya da ReportSection flush içine konur.
// Başlık 13 px ikincil renk (büyük harf yok), gövde 15 px, sayılar tabular-nums; ilk/son sütun kart kenarıyla hizalı (20 px).

const headClass = 'px-4 py-3 text-left text-label font-medium text-muted-foreground first:pl-5 last:pr-5';
const cellClass = 'px-4 py-3 first:pl-5 last:pr-5';
const rowClass = {
    /** Gövde satırı: alt çizgi, üstüne gelince hafif zemin. */
    default: 'border-b border-border last:border-0 transition-colors hover:bg-muted/30',
    /** Açılır ayrıntı gibi üstüne gelince değişmeyen satır. */
    static: 'border-b border-border last:border-0',
    /** Toplam satırı: üstte kalın çizgi. */
    total: 'border-t-2 border-border',
} as const;

interface DataTableProps extends ComponentProps<'table'> {
    /** Yatay kaydırma kabının sınıfı. Dar ekranda sütunlar sıkışmasın diye tabloya `min-w-[640px]` gibi genişlik verilir. */
    containerClassName?: string;
}

/** Yatay kaydırmalı kap + tablo. `className` tabloya gider (ör. `min-w-[720px]`). */
export function DataTable({ className, containerClassName, children, ...props }: DataTableProps) {
    return (
        <div data-slot="data-table" className={cn('overflow-x-auto', containerClassName)}>
            <table className={cn('w-full text-body tabular-nums', className)} {...props}>{children}</table>
        </div>
    );
}

/** <thead> ve tek başlık satırı. İçine DataTableHead'ler yazılır. */
export function DataTableHeader({ className, children }: { className?: string; children: ReactNode }) {
    return (
        <thead>
            <tr className={cn('border-b border-border', className)}>{children}</tr>
        </thead>
    );
}

export function DataTableRow({ variant = 'default', className, ...props }: ComponentProps<'tr'> & { variant?: keyof typeof rowClass }) {
    return <tr className={cn(rowClass[variant], className)} {...props} />;
}

/** Başlık hücresi; sayı sütununda `className="text-right"`. */
export function DataTableHead({ className, scope = 'col', ...props }: ComponentProps<'th'>) {
    return <th scope={scope} className={cn(headClass, className)} {...props} />;
}

export function DataTableCell({ className, ...props }: ComponentProps<'td'>) {
    return <td className={cn(cellClass, className)} {...props} />;
}

/** Veri yokken tablonun tamamına yayılan tek satırlık sakin not ("Bu aralıkta satış yok."). Eylemli boş durum için ui/empty-state EmptyStateRow. */
export function DataTableEmptyRow({ colSpan, children }: { colSpan: number; children: ReactNode }) {
    return (
        <tr>
            <td colSpan={colSpan} className="px-5 py-10 text-center text-body text-muted-foreground">{children}</td>
        </tr>
    );
}

import type { ReactNode } from 'react';
import { Card, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

interface ReportSectionProps {
    title: ReactNode;
    /** Başlığın sağında küçük denetim (sıralama segmenti gibi). */
    actions?: ReactNode;
    /** Tablo gibi kenara dayanan içerik: gövdeye iç boşluk verilmez. */
    flush?: boolean;
    className?: string;
    children: ReactNode;
}

// Rapor kartı: başlık satırı + gövde. Tablo kapları (flush) ve grafik kartları aynı başlık dilini kullanır.
export function ReportSection({ title, actions, flush, className, children }: ReportSectionProps) {
    return (
        <Card padding="none" className={cn('gap-0 overflow-hidden', className)}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3.5">
                <CardTitle className="text-body font-semibold">{title}</CardTitle>
                {actions}
            </div>
            <div className={flush ? undefined : 'p-5'}>{children}</div>
        </Card>
    );
}

/** Tablo başlık hücresi (13 px, ikincil renk; büyük harf yok). */
export const thClass = 'px-4 py-3 text-left text-label font-medium text-muted-foreground first:pl-5 last:pr-5';
/** Tablo gövde hücresi. */
export const tdClass = 'px-4 py-3 first:pl-5 last:pr-5';
/** Tablo satırı. */
export const trClass = 'border-b border-border last:border-0 transition-colors hover:bg-muted/30';

export function EmptyRow({ colSpan, children }: { colSpan: number; children: ReactNode }) {
    return (
        <tr>
            <td colSpan={colSpan} className="px-5 py-10 text-center text-body text-muted-foreground">{children}</td>
        </tr>
    );
}

/** Kart içinde veri olmadığında tek satırlık sakin not (grafik yerine). */
export function EmptyNote({ className, children }: { className?: string; children: ReactNode }) {
    return <div className={cn('flex items-center justify-center text-center text-body text-muted-foreground', className)}>{children}</div>;
}

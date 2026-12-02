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

// Rapor kartı: başlık satırı + gövde. Tablo kapları (flush, içinde ui/data-table) ve grafik kartları aynı başlık dilini kullanır.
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

/** Kart içinde veri olmadığında tek satırlık sakin not (grafik yerine). */
export function EmptyNote({ className, children }: { className?: string; children: ReactNode }) {
    return <div className={cn('flex items-center justify-center text-center text-body text-muted-foreground', className)}>{children}</div>;
}

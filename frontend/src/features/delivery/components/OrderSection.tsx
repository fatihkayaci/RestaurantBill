import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ICON_BOX, type Tone } from '../orderLook';

/**
 * Bölüm kartı: gri gövde üstünde beyaz kart; başlıkta renkli ikon kutusu + kalın başlık, sağda isteğe bağlı ek.
 * className ile kartın zemini/kenarı değiştirilebilir (not kartı amber).
 */
export function SectionCard({ icon: Icon, tone, title, aside, className, children }: {
    icon: LucideIcon;
    tone: Tone;
    title: ReactNode;
    aside?: ReactNode;
    className?: string;
    children: ReactNode;
}) {
    return (
        <section className={cn('rounded-2xl border border-border bg-card p-4 shadow-xs', className)}>
            <h3 className="mb-3 flex items-center gap-2.5 text-title font-bold text-foreground">
                <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-xl', ICON_BOX[tone])}>
                    <Icon className="size-[18px]" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">{title}</span>
                {aside && <span className="shrink-0 text-label font-semibold text-muted-foreground">{aside}</span>}
            </h3>
            {children}
        </section>
    );
}

/** Bilgi çipi: ikon + kısa metin; rengi anlamına göre. Liste (ul) içinde kullanılır. size="lg": kurye ekranı (36 px). */
export function FactChip({ icon: Icon, tone, size = 'md', children }: {
    icon: LucideIcon;
    tone: Tone;
    size?: 'md' | 'lg';
    children: ReactNode;
}) {
    return (
        <li className={cn(
            'inline-flex max-w-full items-center rounded-full font-semibold',
            size === 'lg' ? 'h-9 gap-2 px-3.5 text-body font-bold' : 'h-8 gap-1.5 px-3 text-label',
            ICON_BOX[tone]
        )}>
            <Icon className={cn('shrink-0', size === 'lg' ? 'size-[18px]' : 'size-4')} aria-hidden="true" />
            <span className="truncate">{children}</span>
        </li>
    );
}

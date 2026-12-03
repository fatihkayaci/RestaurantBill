import { RbPackage } from '@/components/icons';
import { cn } from '@/lib/utils';

// Müşteri QR menüde "Paket olsun" dediği kalemin rozeti: garsonun onay listesi, masa ekranları, kasa ve mutfak bileti.
// Küçük ve dolgulu; satırın adının hemen yanında durur. Alt sınır 12 px, büyük harf yok (DESIGN.md §3, §8).
export function TakeawayBadge({ className, size = 'sm' }: { className?: string; size?: 'sm' | 'lg' }) {
    return (
        <span className={cn('inline-flex shrink-0 items-center gap-1 rounded-md bg-rb-amber font-semibold leading-none text-rb-amber-foreground align-middle',
            size === 'lg' ? 'px-2 py-1 text-body' : 'px-1.5 py-0.5 text-xs', className)}>
            <RbPackage className={size === 'lg' ? 'h-3.5 w-3.5' : 'h-3 w-3'} aria-hidden="true" />
            Paket
        </span>
    );
}

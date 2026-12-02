import type { ReactNode } from 'react';
import { ArrowUpDown, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * Sayfa başlığındaki "Düzenle" / "Bitti" anahtarı: sıralama modu açıkken sürükleme sırayı değiştirir.
 * Açıkken seçili görünüm (koyu dolgu, DESIGN.md §2); mavi değil.
 */
export function SortModeButton({ active, onToggle, disabled }: { active: boolean; onToggle: () => void; disabled?: boolean }) {
    return (
        <Button
            variant="secondary"
            size="lg"
            onClick={onToggle}
            disabled={disabled}
            aria-pressed={active}
            className={cn('px-4', active && 'border-selected bg-selected text-selected-foreground hover:bg-selected/90 dark:hover:bg-selected/90')}
        >
            {active ? <Check aria-hidden="true" /> : <ArrowUpDown aria-hidden="true" />}
            {active ? 'Bitti' : 'Düzenle'}
        </Button>
    );
}

/** Sıralama modunun açık olduğunu belli eden şerit. */
export function SortModeBanner({ children }: { children: ReactNode }) {
    return (
        <div role="status" className="flex items-start gap-2.5 rounded-xl border border-border bg-muted px-4 py-3 text-body text-foreground">
            <ArrowUpDown className="mt-1 size-4 shrink-0 text-foreground" aria-hidden="true" />
            <div className="space-y-0.5">
                <p className="font-semibold">Düzenleme modu</p>
                <p className="text-label text-muted-foreground">{children}</p>
            </div>
        </div>
    );
}

import { Check } from 'lucide-react';
import { RbUserMinus } from '@/components/icons';
import type { CourierCashSummary } from '@/features/courier/types';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { courierLoadText } from '../deliveryStatus';

interface Props {
    couriers: CourierCashSummary[];
    /** Siparişin şu anki kuryesi. */
    selectedId?: string | null;
    disabled?: boolean;
    /** null: atama kaldırılır. */
    onPick: (courierUserId: string | null) => void;
}

// Kurye seçici: her kurye bir satır; adı ve şu anki yükü (Boşta / N sipariş bekliyor · M yolda). Boştakiler üstte.
// Kart üzerinde (pano) ve sipariş detayında aynı liste kullanılır.
export default function CourierPicker({ couriers, selectedId, disabled, onPick }: Props) {
    if (couriers.length === 0) {
        return <p className="text-body text-muted-foreground">Şubede kurye yok. Çalışanlar sayfasından Kurye rolüyle ekleyin.</p>;
    }

    const sorted = [...couriers].sort((a, b) => a.openOrderCount - b.openOrderCount || a.fullName.localeCompare(b.fullName, 'tr'));

    return (
        <div className="flex flex-col gap-1.5" role="radiogroup" aria-label="Kurye seç">
            {sorted.map(c => {
                const selected = c.userId === selectedId;
                const free = c.openOrderCount === 0;
                return (
                    <button
                        key={c.userId}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        disabled={disabled}
                        onClick={() => { if (!selected) onPick(c.userId); }}
                        className={cn(
                            'flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50',
                            selected ? 'border-selected ring-1 ring-selected bg-card' : 'border-border bg-card hover:border-muted-foreground/40'
                        )}
                    >
                        <span className="flex min-w-0 items-center gap-2">
                            <span className={cn('h-2 w-2 shrink-0 rounded-full', free ? 'bg-rb-green' : c.onTheWayCount > 0 ? 'bg-muted-foreground' : 'bg-rb-amber')} aria-hidden="true" />
                            <span className="truncate text-body font-semibold text-foreground">{c.fullName}</span>
                        </span>
                        <span className="flex shrink-0 items-center gap-1.5">
                            <span className={cn(
                                'rounded-md px-1.5 py-0.5 text-xs font-semibold',
                                free ? 'bg-rb-green-bg text-rb-green' : c.onTheWayCount > 0 ? 'bg-rb-neutral-bg text-foreground' : 'bg-rb-amber-bg text-rb-amber'
                            )}>
                                {courierLoadText(c)}
                            </span>
                            {selected && <Check className="size-4 text-foreground" aria-hidden="true" />}
                        </span>
                    </button>
                );
            })}
            {selectedId && (
                <Button
                    variant="ghost"
                    disabled={disabled}
                    onClick={() => onPick(null)}
                    className="h-11 border-dashed border-border text-label text-muted-foreground hover:text-rb-red"
                >
                    <RbUserMinus aria-hidden="true" />Atamayı kaldır
                </Button>
            )}
        </div>
    );
}

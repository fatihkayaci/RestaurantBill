import { Clock } from 'lucide-react';
import { formatMinutes, formatTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { deliveryLateness } from '../deliveryStatus';
import { DeliveryStatus, type DeliveryOrder } from '../types';

// Müşteriye söz verilen teslim saatine göre rozet: yeşil zamanında, sarı son 5 dk, kırmızı gecikti.
// Teslim edilmiş siparişte teslim anına göre: "Zamanında" ya da "N dk geç".
// Süre formatMinutes ile ("2 gün 3 sa"): unutulmuş eski siparişte "18885 dk" yazıp satırdan taşmasın. Dar sütunda
// rozet satır kırar (parçalar kendi içinde bölünmez).
export default function LatenessBadge({ order, now, className }: { order: DeliveryOrder; now: number; className?: string }) {
    const lateness = deliveryLateness(order, now);
    if (!lateness) return null;
    const delivered = order.status === DeliveryStatus.Delivered;
    const promised = formatTime(lateness.promisedAt);
    const duration = formatMinutes(lateness.minutes);

    const [main, rest] = delivered
        ? [lateness.level === 'late' ? `${duration} geç teslim` : 'Zamanında teslim', null]
        : [lateness.level === 'late' ? `${duration} gecikti` : `${duration} kaldı`, `söz ${promised}`];

    return (
        <span
            title={`Müşteriye söz verilen teslim saati ${promised}`}
            className={cn(
                'inline-flex w-fit max-w-full flex-wrap items-center gap-x-1 rounded-lg px-2 py-0.5 text-xs font-semibold tabular-nums',
                lateness.level === 'late' ? 'bg-rb-red text-rb-red-foreground'
                    : lateness.level === 'soon' ? 'bg-rb-amber-bg text-rb-amber'
                        : 'bg-rb-green-bg text-rb-green',
                delivered && lateness.level === 'late' && 'bg-rb-red-bg text-rb-red',
                className
            )}
        >
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
                <Clock className="size-3" aria-hidden="true" />
                {main}
            </span>
            {rest && <span className="whitespace-nowrap">· {rest}</span>}
        </span>
    );
}

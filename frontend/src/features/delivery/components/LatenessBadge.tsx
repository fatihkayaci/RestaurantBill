import { AlertTriangle } from 'lucide-react';
import { RbClock } from '@/components/icons';
import { formatMinutes, formatTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { deliveryLateness } from '../deliveryStatus';
import { DeliveryStatus, type DeliveryOrder } from '../types';

/** Bir günü geçen süre yalnız gün ("13 gün"), altında formatMinutes ("1 sa 5 dk"): rozet tek satırda kalsın. */
function shortDuration(minutes: number): string {
    return minutes >= 1440 ? `${Math.floor(minutes / 1440)} gün` : formatMinutes(minutes);
}

// Müşteriye söz verilen teslim saatine göre rozet: yeşil zamanında, sarı son 5 dk, kırmızı gecikti (açık dolgu).
// Teslim edilmiş siparişte teslim anına göre: "Zamanında" ya da "N dk geç".
// Tek satır ve kısa ("13 gün gecikti"); söz verilen saat title ve aria-label'da.
export default function LatenessBadge({ order, now, className }: { order: DeliveryOrder; now: number; className?: string }) {
    const lateness = deliveryLateness(order, now);
    if (!lateness) return null;
    const delivered = order.status === DeliveryStatus.Delivered;
    const late = lateness.level === 'late';
    const promised = formatTime(lateness.promisedAt);
    const duration = shortDuration(lateness.minutes);

    const text = delivered
        ? (late ? `${duration} geç teslim` : 'Zamanında teslim')
        : (late ? `${duration} gecikti` : `${duration} kaldı`);

    const Icon = late ? AlertTriangle : RbClock;
    return (
        <span
            title={`Müşteriye söz verilen teslim saati ${promised}`}
            aria-label={`${text} · söz verilen saat ${promised}`}
            className={cn(
                'inline-flex w-fit max-w-full items-center gap-1 whitespace-nowrap rounded-lg px-2 py-0.5 text-xs font-semibold tabular-nums',
                late ? 'bg-rb-red-bg text-rb-red'
                    : lateness.level === 'soon' ? 'bg-rb-amber-bg text-rb-amber'
                        : 'bg-rb-green-bg text-rb-green',
                className
            )}
        >
            <Icon className="size-3 shrink-0" aria-hidden="true" />
            {text}
        </span>
    );
}

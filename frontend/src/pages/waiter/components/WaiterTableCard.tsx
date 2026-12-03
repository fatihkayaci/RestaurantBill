import { AlertCircle, BellRing, HandPlatter, Lock, NotebookPen, QrCode, Receipt } from 'lucide-react';
import { RbClock } from '@/components/icons';
import type { Table } from '@/features/tables/types';
import { formatMinutes, formatPrice } from '@/lib/format';
import { cn } from '@/lib/utils';
import { STATE_STYLE, minutesSince, tableState } from '../waiterUi';

interface Props {
    table: Table;
    now: number;
    selected: boolean;
    /** Onay bekleyen QR sipariş sayısı. */
    qrCount: number;
    /** Rezerve masada saat ve misafir (biliniyorsa). */
    reservationLabel?: string;
    /** Tablette kart biraz daha büyük. */
    large?: boolean;
    /** Mutfaktan az önce "ürün hazır" geldi: kart rozet ve çerçeveyle vurgulanır. */
    ready?: boolean;
    /** Bu masada mutfağa gönderilmemiş taslak sepet var. */
    draft?: boolean;
    /** Müşteri QR'dan garson çağırdı (masa açılana kadar). */
    called?: boolean;
    /** Müşteri QR'dan hesap istedi (masa açılana kadar). */
    billAlert?: boolean;
    onClick: () => void;
}

// Kartın "yanması": iş bekleyen masada renkli halka + yavaş nabız (index.css: .table-alert-glow). Öncelik sırası:
// QR sipariş (altın) > garson çağrısı (kırmızı) > hesap isteği (bilgi rengi) > hazır ürün (yeşil).
type Glow = 'qr' | 'call' | 'bill' | 'ready';

export default function WaiterTableCard({ table, now, selected, qrCount, reservationLabel, large, ready, draft, called, billAlert, onClick }: Props) {
    const state = tableState(table);
    const style = STATE_STYLE[state];
    const overdue = (table.overdueItemCount ?? 0) > 0;
    const busy = state === 'occ' || state === 'bill';
    const minutes = busy && table.occupiedSince ? minutesSince(table.occupiedSince, now) : null;
    const meta = busy
        ? (minutes !== null ? formatMinutes(minutes) : '')
        : state === 'res' ? (reservationLabel ?? 'Rezervasyon var') : 'Boş';
    const amount = busy ? `${formatPrice(table.activeOrderTotal)} ₺` : '';
    const glow: Glow | null = qrCount > 0 ? 'qr' : called ? 'call' : billAlert ? 'bill' : ready ? 'ready' : null;

    return (
        <button
            type="button"
            onClick={onClick}
            aria-pressed={selected}
            data-glow={glow ?? undefined}
            aria-label={`${table.name}, ${style.label}${amount ? `, ${amount}` : ''}${overdue ? ', gecikme var' : ''}${qrCount ? `, ${qrCount} yeni QR sipariş onay bekliyor` : ''}${called ? ', garson çağırıyor' : ''}${billAlert ? ', hesap istiyor' : ''}${ready ? ', ürün hazır' : ''}${draft ? ', gönderilmemiş taslak var' : ''}${table.qrOrderingLocked ? ', QR siparişi kilitli' : ''}`}
            className={cn(
                'flex flex-col gap-2 rounded-2xl p-3 pl-3.5 text-left text-foreground transition-transform outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.98]',
                large ? 'min-h-37 gap-2.5 px-4 py-3.5' : 'min-h-32',
                style.card,
                glow && 'table-alert-glow',
                selected && 'outline-[3px] outline-offset-2 outline-selected',
            )}
        >
            <div className="flex w-full items-start justify-between gap-1.5">
                <div className="flex min-w-0 flex-col">
                    <span className="truncate text-xs font-medium text-muted-foreground">{table.regionName}</span>
                    <span className={cn('truncate font-serif font-bold leading-none', large ? 'text-display' : 'text-heading')}>{table.name}</span>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                    {qrCount > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rb-gold px-2 py-0.5 text-xs font-semibold text-rb-gold-foreground">
                            <QrCode className="size-3.5" strokeWidth={2.6} aria-hidden="true" />
                            {qrCount > 1 ? `${qrCount} yeni sipariş` : 'Yeni sipariş'}
                        </span>
                    )}
                    {called && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rb-red px-2 py-0.5 text-xs font-semibold text-rb-red-foreground">
                            <HandPlatter className="size-3.5" strokeWidth={2.6} aria-hidden="true" />Çağırıyor
                        </span>
                    )}
                    {billAlert && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rb-info px-2 py-0.5 text-xs font-semibold text-rb-info-foreground">
                            <Receipt className="size-3.5" strokeWidth={2.6} aria-hidden="true" />Hesap
                        </span>
                    )}
                    {ready && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rb-green-strong px-1.5 py-0.5 text-xs font-semibold text-rb-green-foreground">
                            <BellRing className="size-3" strokeWidth={2.6} aria-hidden="true" />Hazır
                        </span>
                    )}
                    {overdue && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rb-red px-1.5 py-0.5 text-xs font-semibold text-rb-red-foreground">
                            <AlertCircle className="size-3" strokeWidth={2.6} aria-hidden="true" />Gecikme
                        </span>
                    )}
                    {draft && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rb-gold-bg px-1.5 py-0.5 text-xs font-semibold text-rb-gold">
                            <NotebookPen className="size-3" strokeWidth={2.6} aria-hidden="true" />Taslak
                        </span>
                    )}
                </div>
            </div>
            <span className="flex items-center gap-1.5 self-start">
                <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold', style.pill)}>
                    <span className={cn('size-1.5 rounded-full', style.dot)} aria-hidden="true" />
                    {style.label}
                </span>
                {/* Personel masada QR siparişini kilitledi. */}
                {table.qrOrderingLocked && (
                    <span title="QR siparişi kilitli" className="inline-flex items-center gap-1 rounded-full bg-foreground/10 px-1.5 py-0.5 text-xs font-semibold text-foreground">
                        <Lock className="size-3" strokeWidth={2.6} aria-hidden="true" />QR
                    </span>
                )}
            </span>
            <div className="mt-auto flex w-full items-end justify-between gap-2">
                <span className={cn('inline-flex min-w-0 items-center gap-1 text-label font-medium tabular-nums', overdue ? 'text-rb-red' : 'text-muted-foreground')}>
                    {busy && <RbClock className="size-3.5 shrink-0" aria-hidden="true" />}
                    <span className="truncate">{meta}</span>
                </span>
                {amount && <span className="shrink-0 text-title font-bold tabular-nums">{amount}</span>}
            </div>
        </button>
    );
}

import { Check } from 'lucide-react';
import { RbAlarmClock } from '@/components/icons';
import type { OrderItem } from '@/features/orders/types';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { TakeawayBadge } from '@/features/orders/components/TakeawayBadge';
import { formatClock, groupTicketItems, isWaiting, itemCountText, NEW_BAND_MS, ticketTimer, type Ticket } from '../kitchenTickets';

interface TicketCardProps {
    ticket: Ticket;
    now: number;
    busy: boolean;
    onToggleItem: (ticket: Ticket, item: OrderItem) => void;
    /** Menü başlığındaki tik: menünün bütün ürünleri birden. */
    onToggleGroup: (ticket: Ticket, items: OrderItem[]) => void;
    onPass: (ticket: Ticket) => void;
}

// Raydaki tek bilet: açık "kâğıt" kart (koyu temada da). Üstte masa + geçen süre, hedef süre çubuğu,
// ürünler (dokunarak tek tek hazır), altta büyük PASAYA.
export default function TicketCard({ ticket, now, busy, onToggleItem, onToggleGroup, onPass }: TicketCardProps) {
    const { order, items } = ticket;
    const timer = ticketTimer(ticket, now);
    const late = timer?.state === 'late';
    const soon = timer?.state === 'soon';
    const isNew = ticket.seenAt > 0 && now - ticket.seenAt < NEW_BAND_MS;
    const waitingCount = items.filter(isWaiting).length;

    // Durum renkleri index.css'teki soluk mutfak tonları (--kitchen-*); gecikme ayrıca bant + ikon + etiketle ayrışır.
    const barColor = late ? 'bg-(--kitchen-late)' : soon ? 'bg-(--kitchen-warn)' : 'bg-rb-gold';
    const barText = late ? 'text-(--kitchen-late)' : soon ? 'text-(--kitchen-warn)' : 'text-muted-foreground';

    return (
        <article
            aria-label={`${order.tableName}${late ? ', gecikti' : ''}${isNew ? ', yeni geldi' : ''}`}
            data-ticket-key={ticket.key}
            className={cn('flex h-full w-[min(82vw,300px)] shrink-0 flex-col items-center sm:w-[272px]', isNew && 'kitchen-ticket-in')}
        >
            {/* Raya asılı mandal */}
            <div aria-hidden="true" className="h-5 w-14 shrink-0 rounded-b-md bg-muted-foreground dark:bg-muted-foreground/45" />

            <div
                className={cn(
                    'kitchen-paper flex min-h-80 w-full flex-1 flex-col overflow-hidden rounded-b-xl rounded-t-sm shadow-md',
                    late ? 'ring-3 ring-(--kitchen-late-line)' : isNew ? 'ring-4 ring-rb-gold' : 'ring-1 ring-border'
                )}
            >
                {isNew && (
                    <div className="shrink-0 bg-rb-gold py-1 text-center text-title font-bold text-rb-gold-foreground">
                        Yeni geldi
                    </div>
                )}

                <header className={cn('shrink-0 px-4 pb-2 pt-3', late && 'border-t-[6px] border-(--kitchen-late) bg-(--kitchen-late-soft) pt-2')}>
                    <div className="flex items-baseline justify-between gap-2">
                        <h2 className="min-w-0 truncate text-display font-bold leading-none sm:text-hero sm:leading-none">{order.tableName}</h2>
                        <span className="shrink-0 text-heading font-bold tabular-nums sm:text-display" aria-label="Geçen süre">
                            {formatClock(now - ticket.startedAt)}
                        </span>
                    </div>
                    <p className="mt-1 truncate text-label font-semibold text-muted-foreground">
                        {/* Online paket sipariş: masaya değil kuryeye çıkar (paketlenir). Gel al: müşteri kasadan alır (paketlenir). */}
                        {order.orderType === 2 && (
                            <Badge variant="info" size="lg" className="mr-1.5 align-middle">Paket</Badge>
                        )}
                        {order.orderType === 3 && (
                            <Badge variant="brand" size="lg" className="mr-1.5 align-middle">Gel al</Badge>
                        )}
                        {order.isPhoneOrder && (
                            <Badge variant="neutral" size="lg" className="mr-1.5 align-middle">Telefon</Badge>
                        )}
                        {[order.createdByUserName, itemCountText(items)].filter(Boolean).join(' · ')}
                    </p>
                </header>

                {timer && ticket.prepMinutes != null && (
                    <div className="shrink-0 px-4 pb-1 pt-2">
                        <div className={cn('flex justify-between text-label font-bold', barText)}>
                            <span className="flex items-center gap-1">
                                {late && <RbAlarmClock className="size-4" aria-hidden="true" />}
                                {late ? `Gecikti +${timer.minutes} dk` : soon ? 'Az kaldı' : 'Süre'}
                            </span>
                            <span>{late ? `hedef ${ticket.prepMinutes} dk` : `${timer.minutes} dk kaldı`}</span>
                        </div>
                        <div
                            role="img"
                            aria-label={`Hazırlık süresi ${ticket.prepMinutes} dakika, geçen ${Math.floor(timer.elapsedMs / 60_000)} dakika`}
                            className="mt-1.5 h-3.5 overflow-hidden rounded-full bg-muted"
                        >
                            <div className={cn('h-full rounded-full transition-[width] duration-1000', barColor)} style={{ width: `${Math.min(100, Math.max(4, timer.ratio * 100))}%` }} />
                        </div>
                    </div>
                )}

                <div className="min-h-0 flex-1 overflow-y-auto px-4 py-1">
                    {order.note && (
                        <p className="mt-2 rounded-lg border border-(--kitchen-warn)/35 bg-(--kitchen-warn-soft) px-2.5 py-1.5 text-body font-semibold">
                            <span className="font-bold">Masa notu: </span>{order.note}
                        </p>
                    )}
                    <ul>
                        {groupTicketItems(items).map(group => group.setMenuName === null ? renderItem(group.items[0]) : (
                            <li key={group.key} className="border-b-2 border-dashed border-border py-2 last:border-b-0">
                                {/* Set menü başlığı: aşçı uzaktan "bu ürünler bir menünün" diye görsün; ürün adına yakın boy.
                                    Sağdaki tik menünün bütün ürünlerini birden hazır yapar (hepsi hazırsa geri alır). */}
                                <div className="flex items-center gap-3 pb-1">
                                    <p className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-title font-bold leading-tight text-foreground">
                                        <span className="rounded-md bg-foreground px-1.5 py-0.5 text-label font-bold tracking-wide text-card">MENÜ</span>
                                        <span className="min-w-0">{group.setMenuName}</span>
                                        {group.setMenuNote && (
                                            <span className="rounded-md bg-foreground px-1.5 py-0.5 text-label text-rb-gold">{group.setMenuNote}</span>
                                        )}
                                    </p>
                                    {checkButton(
                                        !group.items.some(isWaiting),
                                        () => onToggleGroup(ticket, group.items),
                                        `${group.setMenuName}: menünün tamamı`,
                                        'Menünün tamamı hazır',
                                    )}
                                </div>
                                <ul className="border-l-4 border-foreground/25 pl-3">
                                    {group.items.map(renderItem)}
                                </ul>
                            </li>
                        ))}
                    </ul>
                </div>

                <div className="shrink-0 px-3 pb-3 pt-2">
                    {/* Kâğıdın koyu mürekkebi (bg-foreground): her bilette bir tane olduğu için altın değil; "yeni" altına ayrılı. */}
                    <Button
                        size="touch-lg"
                        disabled={busy}
                        onClick={() => onPass(ticket)}
                        className="h-16 w-full gap-2.5 bg-foreground text-heading font-bold text-card hover:bg-foreground/90"
                    >
                        <Check className="size-7" strokeWidth={3} aria-hidden="true" />
                        Pasaya
                        {waitingCount < items.length && (
                            <span className="text-label font-semibold opacity-75">({waitingCount} kaldı)</span>
                        )}
                    </Button>
                </div>
            </div>
        </article>
    );

    // Bilet satırı: dokununca tek tek hazır (ya da geri alınır). Menü içeriği de aynı satırla, menü başlığının altında çizilir.
    function renderItem(item: OrderItem) {
        const ready = !isWaiting(item);
        return (
            <li key={item.id} className="flex items-start gap-3 border-b-2 border-dashed border-border py-2.5 last:border-b-0">
                <div className="min-w-0 flex-1">
                    <p className={cn(
                        'text-heading font-bold',
                        ready && 'text-muted-foreground line-through decoration-2'
                    )}>
                        <span className="tabular-nums">{item.quantity}×</span> {item.productName}
                        {item.isTakeaway && <TakeawayBadge size="lg" className="ml-2" />}
                    </p>
                    {item.note && (
                        <span className="mt-1.5 inline-block rounded-md bg-foreground px-2 py-0.5 text-body font-bold text-rb-gold">
                            {item.note}
                        </span>
                    )}
                </div>
                {checkButton(ready, () => onToggleItem(ticket, item), item.productName, 'Bu ürün hazır')}
            </li>
        );
    }

    // Yeşil yuvarlak tik: ürün satırında ve menü başlığında aynı.
    function checkButton(ready: boolean, onClick: () => void, name: string, readyTitle: string) {
        return (
            <Button
                variant="ghost"
                size="icon-touch"
                disabled={busy}
                onClick={onClick}
                aria-pressed={ready}
                aria-label={ready ? `${name}: hazır işaretini geri al` : `${name} hazır`}
                title={ready ? 'Geri al' : readyTitle}
                className={cn(
                    'size-12 shrink-0 rounded-full border-2',
                    ready
                        ? 'border-(--kitchen-ok) bg-(--kitchen-ok) text-card hover:bg-(--kitchen-ok)/90 hover:text-card dark:hover:bg-(--kitchen-ok)/90'
                        : 'border-(--kitchen-ok)/50 text-(--kitchen-ok) hover:bg-(--kitchen-ok-soft) hover:text-(--kitchen-ok) dark:hover:bg-(--kitchen-ok-soft)'
                )}
            >
                <Check className="size-6" strokeWidth={3} aria-hidden="true" />
            </Button>
        );
    }
}

import { useEffect, useRef } from 'react';
import { ChevronDown, Undo2 } from 'lucide-react';
import { Dialog as DialogPrimitive } from 'radix-ui';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { formatClock, groupTicketItems, itemCountText, type Ticket } from '../kitchenTickets';

interface PassOverviewProps {
    tickets: Ticket[];
    now: number;
    busyKeys: ReadonlySet<string>;
    /** Açılırken bu masanın kartına kaydırılır ve vurgulanır (şeritte karta dokunulduysa). */
    focusKey: string | null;
    onClose: () => void;
    onTaken: (ticket: Ticket) => void;
    onUndo: (ticket: Ticket) => void;
}

// Büyütülmüş pasa: şeride dokununca pasa alttan yukarı kayarak ekranın çoğunu kaplar; pasadaki tüm masalar, tam ürün
// listesiyle. Başlığa, "Küçült"e, Escape'e ya da üstte kalan karartmaya dokununca şeride geri iner.
// Eylemler şeritteki ile aynı ("Raya geri al", "Alındı").
export default function PassOverview({ tickets, now, busyKeys, focusKey, onClose, onTaken, onUndo }: PassOverviewProps) {
    const bodyRef = useRef<HTMLDivElement>(null);

    // Yalnız açılışta: dokunulan masanın kartını ortala.
    useEffect(() => {
        if (!focusKey) return;
        const frame = requestAnimationFrame(() => {
            bodyRef.current
                ?.querySelector<HTMLElement>(`[data-pass-key="${CSS.escape(focusKey)}"]`)
                ?.scrollIntoView({ block: 'center' });
        });
        return () => cancelAnimationFrame(frame);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return (
        <DialogPrimitive.Root open onOpenChange={next => { if (!next) onClose(); }}>
            <DialogPrimitive.Portal>
                <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/45 animate-in fade-in duration-200" />
                <DialogPrimitive.Content
                    aria-describedby={undefined}
                    className="fixed inset-x-0 bottom-0 z-50 flex h-[85dvh] flex-col overflow-hidden rounded-t-2xl border-t-4 border-(--kitchen-ok) bg-background shadow-2xl outline-none animate-in slide-in-from-bottom duration-300"
                >
                    {/* Başlık şeridin devamı: dokununca pasa aşağı iner. */}
                    <button
                        type="button"
                        onClick={onClose}
                        className="flex min-h-16 w-full shrink-0 items-center gap-4 bg-(--kitchen-ok)/12 px-4 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:px-6"
                    >
                        <DialogPrimitive.Title className="text-heading font-bold text-(--kitchen-ok) sm:text-display">Pasa</DialogPrimitive.Title>
                        <span className="rounded-full border-2 border-(--kitchen-ok) px-3 py-0.5 text-body font-bold tabular-nums text-foreground">{tickets.length} masa</span>
                        <span className="hidden text-label font-semibold text-muted-foreground sm:inline">Garson alınca masanın “Alındı” düğmesine dokunun.</span>
                        <span className="ml-auto flex items-center gap-1.5 text-body font-bold text-foreground">
                            Küçült <ChevronDown className="size-5" aria-hidden="true" />
                        </span>
                    </button>
                    <div ref={bodyRef} className="min-h-0 flex-1 overflow-y-auto bg-muted p-4 dark:bg-sidebar sm:p-6">
                        {tickets.length === 0 ? (
                            <p className="py-10 text-center text-title font-semibold text-muted-foreground">Pasada bekleyen tabak yok.</p>
                        ) : (
                            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                                {tickets.map(ticket => {
                                    const busy = busyKeys.has(ticket.key);
                                    const focused = ticket.key === focusKey;
                                    return (
                                        <li
                                            key={ticket.key}
                                            data-pass-key={ticket.key}
                                            className={cn(
                                                'kitchen-paper flex flex-col gap-3 rounded-xl p-4 shadow-md',
                                                focused && 'ring-4 ring-(--kitchen-ok)'
                                            )}
                                        >
                                            <div className="flex items-baseline justify-between gap-2">
                                                <h3 className="min-w-0 truncate text-heading font-bold leading-none">{ticket.order.tableName}</h3>
                                                <span className="shrink-0 text-label font-bold tabular-nums text-muted-foreground">
                                                    {itemCountText(ticket.items)} · {formatClock(now - ticket.startedAt)}
                                                </span>
                                            </div>

                                            <ul className="flex flex-col gap-1.5">
                                                {groupTicketItems(ticket.items).map(group => group.setMenuName === null ? (
                                                    <li key={group.key} className="text-body font-semibold leading-snug">
                                                        <span className="tabular-nums">{group.items[0].quantity}×</span> {group.items[0].productName}
                                                        {group.items[0].note && (
                                                            <span className="mt-0.5 block text-label font-bold text-(--kitchen-warn)">{group.items[0].note}</span>
                                                        )}
                                                    </li>
                                                ) : (
                                                    <li key={group.key}>
                                                        <p className="flex min-w-0 flex-wrap items-center gap-1.5 text-label font-bold leading-tight">
                                                            <span className="rounded bg-foreground px-1 py-px text-xs font-bold tracking-wide text-card">MENÜ</span>
                                                            <span className="min-w-0">{group.setMenuName}</span>
                                                            {group.setMenuNote && (
                                                                <span className="rounded-md bg-foreground px-1.5 py-0.5 text-label text-rb-gold">{group.setMenuNote}</span>
                                                            )}
                                                        </p>
                                                        <ul className="mt-1 flex flex-col gap-1 border-l-4 border-foreground/25 pl-2">
                                                            {group.items.map(item => (
                                                                <li key={item.id} className="text-body font-semibold leading-snug">
                                                                    <span className="tabular-nums">{item.quantity}×</span> {item.productName}
                                                                    {item.note && (
                                                                        <span className="mt-0.5 block text-label font-bold text-(--kitchen-warn)">{item.note}</span>
                                                                    )}
                                                                </li>
                                                            ))}
                                                        </ul>
                                                    </li>
                                                ))}
                                            </ul>

                                            {ticket.pendingCount > 0 && (
                                                <p className="rounded-md bg-(--kitchen-warn-soft) px-2 py-1 text-body font-bold text-(--kitchen-warn)">
                                                    Mutfakta {ticket.pendingCount} ürün daha var
                                                </p>
                                            )}

                                            <div className="mt-auto flex gap-2">
                                                <Button
                                                    variant="secondary"
                                                    size="icon-touch"
                                                    disabled={busy}
                                                    onClick={() => onUndo(ticket)}
                                                    aria-label={`${ticket.order.tableName}: raya geri al`}
                                                    title="Raya geri al"
                                                    className="size-12 border-2 text-muted-foreground"
                                                >
                                                    <Undo2 aria-hidden="true" />
                                                </Button>
                                                <Button
                                                    variant="success"
                                                    size="touch"
                                                    disabled={busy}
                                                    onClick={() => onTaken(ticket)}
                                                    aria-label={`${ticket.order.tableName}: garson aldı`}
                                                    className="flex-1 bg-(--kitchen-ok) text-title font-bold text-card hover:bg-(--kitchen-ok)/90"
                                                >
                                                    Alındı
                                                </Button>
                                            </div>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </div>
                </DialogPrimitive.Content>
            </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
    );
}

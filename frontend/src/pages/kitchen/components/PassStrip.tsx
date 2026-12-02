import { useState } from 'react';
import { ChevronDown, Undo2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { formatClock, itemCountText, type Ticket } from '../kitchenTickets';

interface PassStripProps {
    tickets: Ticket[];
    now: number;
    busyKeys: ReadonlySet<string>;
    onTaken: (ticket: Ticket) => void;
    onUndo: (ticket: Ticket) => void;
}

// Alttaki pasa şeridi: hazırlanmış, garsonun almasını bekleyen biletler. "Alındı" ürünleri servis edildi yapar,
// "Geri al" bileti bekleyen haline döndürüp raya geri koyar. Telefonda katlanır (varsayılan kapalı).
export default function PassStrip({ tickets, now, busyKeys, onTaken, onUndo }: PassStripProps) {
    const [open, setOpen] = useState(false);

    return (
        <section
            aria-label="Pasa, garson bekliyor"
            className="shrink-0 border-t-4 border-(--kitchen-ok) bg-(--kitchen-ok)/12 sm:flex sm:min-h-40 sm:items-center sm:gap-5 sm:px-6"
        >
            {/* Telefon: katlanır başlık */}
            <button
                type="button"
                onClick={() => setOpen(o => !o)}
                aria-expanded={open}
                className="flex min-h-14 w-full items-center gap-3 px-4 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:hidden"
            >
                <span className="text-heading font-bold text-(--kitchen-ok)">Pasa</span>
                <span className="rounded-full bg-(--kitchen-ok) px-2.5 py-0.5 text-label font-bold tabular-nums text-card">{tickets.length}</span>
                <span className="text-label font-semibold text-muted-foreground">Garson alınca dokun</span>
                <ChevronDown className={cn('ml-auto size-5 text-muted-foreground transition-transform', open && 'rotate-180')} aria-hidden="true" />
            </button>

            {/* Tablet: sabit etiket */}
            <div className="hidden w-36 shrink-0 sm:block">
                <p className="text-hero font-bold leading-none text-(--kitchen-ok)">Pasa</p>
                <p className="mt-1.5 text-label font-semibold text-muted-foreground">Garson alınca dokun</p>
            </div>

            <div className={cn(
                'kitchen-rail-scroll min-w-0 flex-1 gap-3 overflow-x-auto px-4 pb-4 sm:flex sm:px-0 sm:py-3',
                open ? 'flex' : 'hidden'
            )}>
                {tickets.length === 0 ? (
                    <p className="self-center py-2 text-body font-semibold text-muted-foreground">Pasada bekleyen tabak yok.</p>
                ) : tickets.map(ticket => {
                    const busy = busyKeys.has(ticket.key);
                    const summary = ticket.items.map(i => `${i.quantity}× ${i.productName}`).join(', ');
                    return (
                        <div key={ticket.key} className="kitchen-paper flex w-60 shrink-0 flex-col gap-2 rounded-xl p-3 shadow-md">
                            <div className="flex items-baseline justify-between gap-2">
                                <span className="min-w-0 truncate text-heading font-bold leading-none">{ticket.order.tableName}</span>
                                <span className="shrink-0 text-label font-bold tabular-nums text-muted-foreground">{formatClock(now - ticket.startedAt)}</span>
                            </div>
                            <p className="line-clamp-2 min-h-10 text-label font-semibold text-muted-foreground" title={summary}>
                                <span className="text-foreground">{itemCountText(ticket.items)}</span> · {summary}
                            </p>
                            <div className="flex gap-2">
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
                        </div>
                    );
                })}
            </div>
        </section>
    );
}

import { useState } from 'react';
import { ChevronDown, ChevronUp, Undo2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { formatClock, groupTicketItems, itemCountText, type Ticket, type TicketLineGroup } from '../kitchenTickets';
import PassOverview from './PassOverview';

// Pasa kartında en fazla bu kadar satır görünür (menü tek satır sayılır); kalanı "+N ürün daha" olur.
// Şerit sabit yükseklikte (sm:h-48): pasaya tabak indikçe büyüyüp rayı sıkıştırmasın. Tamamı "Bütün pasa"da.
const MAX_LINES = 2;

function summary(ticket: Ticket): { groups: TicketLineGroup[]; hiddenQty: number } {
    const all = groupTicketItems(ticket.items);
    const hiddenQty = all.slice(MAX_LINES).reduce((s, g) => s + g.items.reduce((q, i) => q + i.quantity, 0), 0);
    return { groups: all.slice(0, MAX_LINES), hiddenQty };
}

interface PassStripProps {
    tickets: Ticket[];
    now: number;
    busyKeys: ReadonlySet<string>;
    onTaken: (ticket: Ticket) => void;
    onUndo: (ticket: Ticket) => void;
}

// Alttaki pasa şeridi: hazırlanmış, garsonun almasını bekleyen biletler. "Alındı" ürünleri servis edildi yapar,
// "Geri al" bileti bekleyen haline döndürüp raya geri koyar. Telefonda katlanır (varsayılan kapalı).
// Kartlar kısa özet gösterir; "Bütün pasayı gör" ya da karta dokunmak tam listeyi açar.
export default function PassStrip({ tickets, now, busyKeys, onTaken, onUndo }: PassStripProps) {
    const [open, setOpen] = useState(false);
    // null: kapalı; '' : genel açılış; bilet anahtarı: o masaya odaklı açılış.
    const [overview, setOverview] = useState<string | null>(null);
    const countText = `${tickets.length} masa`;

    return (
        <section
            aria-label="Pasa, garson bekliyor"
            // Tablette pasanın boş bir yerine dokunmak da pasayı yukarı açar (düğmeler kendi işini yapar).
            onClick={e => {
                if (tickets.length === 0 || window.matchMedia('(max-width: 639px)').matches) return;
                if ((e.target as HTMLElement).closest('button, a, input')) return;
                setOverview('');
            }}
            className={cn(
                'shrink-0 border-t-4 border-(--kitchen-ok) bg-(--kitchen-ok)/12 sm:flex sm:h-48 sm:items-stretch sm:gap-5 sm:overflow-hidden sm:px-6',
                tickets.length > 0 && 'sm:cursor-pointer'
            )}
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

            {/* Tablet: sabit etiket + bütün pasa düğmesi */}
            <div className="hidden w-44 shrink-0 flex-col justify-center gap-2 sm:flex">
                <div>
                    <p className="text-hero font-bold leading-none text-(--kitchen-ok)">Pasa</p>
                    <p className="mt-1 text-label font-semibold text-muted-foreground">Garson alınca dokun</p>
                </div>
                {tickets.length > 0 && (
                    <div>
                        <Button
                            variant="outline"
                            onClick={() => setOverview('')}
                            aria-label={`Pasayı büyüt, ${countText}`}
                            className="h-auto min-h-11 w-full justify-start gap-2 rounded-xl border-2 border-(--kitchen-ok) px-3 py-1.5 text-left text-label font-bold leading-tight whitespace-normal text-(--kitchen-ok)"
                        >
                            <ChevronUp className="size-4 shrink-0" aria-hidden="true" />
                            <span>Pasayı büyüt <span className="tabular-nums">({countText})</span></span>
                        </Button>
                        <p className="mt-1 text-xs font-semibold text-muted-foreground">Pasanın herhangi bir yerine dokunun</p>
                    </div>
                )}
            </div>

            {/* Telefon: açıkken bütün pasa düğmesi */}
            {open && tickets.length > 0 && (
                <div className="px-4 pb-3 sm:hidden">
                    <Button
                        variant="outline"
                        size="touch"
                        onClick={() => setOverview('')}
                        aria-label={`Pasayı büyüt, ${countText}`}
                        className="w-full border-2 border-(--kitchen-ok) font-bold text-(--kitchen-ok)"
                    >
                        <ChevronUp aria-hidden="true" />
                        Pasayı büyüt ({countText})
                    </Button>
                    <p className="mt-1 text-center text-xs font-semibold text-muted-foreground">Bütün masalar, tüm ürünleriyle</p>
                </div>
            )}

            <div className={cn(
                'kitchen-rail-scroll min-w-0 flex-1 gap-3 overflow-x-auto overflow-y-hidden px-4 pb-4 sm:flex sm:px-0 sm:py-2.5',
                open ? 'flex' : 'hidden'
            )}>
                {tickets.length === 0 ? (
                    <p className="self-center py-2 text-body font-semibold text-muted-foreground">Pasada bekleyen tabak yok.</p>
                ) : tickets.map(ticket => {
                    const busy = busyKeys.has(ticket.key);
                    const { groups, hiddenQty } = summary(ticket);
                    return (
                        <div key={ticket.key} className="kitchen-paper flex w-[min(82vw,18rem)] shrink-0 flex-col gap-1.5 overflow-hidden rounded-xl p-2.5 shadow-md sm:h-full sm:w-72">
                            {/* Kart gövdesi: dokununca bütün pasa bu masaya odaklı açılır. */}
                            <button
                                type="button"
                                onClick={() => setOverview(ticket.key)}
                                title="Tamamını gör"
                                className="flex min-h-0 flex-1 flex-col gap-1 rounded-lg text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                            >
                                <span className="flex w-full items-baseline justify-between gap-2">
                                    <span className="min-w-0 truncate text-title font-bold leading-none">{ticket.order.tableName}</span>
                                    <span className="shrink-0 text-label font-bold tabular-nums text-muted-foreground">
                                        {itemCountText(ticket.items)} · {formatClock(now - ticket.startedAt)}
                                    </span>
                                </span>
                                <span className="flex w-full flex-col">
                                    {groups.map(group => group.setMenuName === null ? (
                                        <span key={group.key} className="truncate text-body font-semibold">
                                            <span className="tabular-nums">{group.items[0].quantity}×</span> {group.items[0].productName}
                                        </span>
                                    ) : (
                                        <span key={group.key} className="flex min-w-0 items-center gap-1.5 text-body font-semibold">
                                            <span className="shrink-0 rounded bg-foreground px-1 py-px text-xs font-bold tracking-wide text-card">MENÜ</span>
                                            <span className="min-w-0 truncate">{group.setMenuName}</span>
                                            <span className="shrink-0 text-label font-bold tabular-nums text-muted-foreground">({itemCountText(group.items)})</span>
                                        </span>
                                    ))}
                                </span>
                                {(hiddenQty > 0 || ticket.pendingCount > 0) && (
                                    <span className="flex w-full flex-wrap items-center gap-1.5">
                                        {hiddenQty > 0 && (
                                            <span className="text-label font-bold text-muted-foreground">+{hiddenQty} ürün daha</span>
                                        )}
                                        {/* Aynı masanın kalanı hâlâ rayda. */}
                                        {ticket.pendingCount > 0 && (
                                            <span className="rounded-md bg-(--kitchen-warn-soft) px-1.5 text-label font-bold text-(--kitchen-warn)">
                                                Mutfakta {ticket.pendingCount} daha
                                            </span>
                                        )}
                                    </span>
                                )}
                                <span className="sr-only">Tamamını görmek için dokunun</span>
                            </button>
                            <div className="flex shrink-0 gap-2">
                                <Button
                                    variant="secondary"
                                    size="icon-touch"
                                    disabled={busy}
                                    onClick={() => onUndo(ticket)}
                                    aria-label={`${ticket.order.tableName}: raya geri al`}
                                    title="Raya geri al"
                                    className="border-2 text-muted-foreground"
                                >
                                    <Undo2 aria-hidden="true" />
                                </Button>
                                <Button
                                    variant="success"
                                    disabled={busy}
                                    onClick={() => onTaken(ticket)}
                                    aria-label={`${ticket.order.tableName}: garson aldı`}
                                    className="h-11 flex-1 rounded-xl bg-(--kitchen-ok) text-title font-bold text-card hover:bg-(--kitchen-ok)/90"
                                >
                                    Alındı
                                </Button>
                            </div>
                        </div>
                    );
                })}
            </div>

            {overview !== null && (
                <PassOverview
                    tickets={tickets}
                    now={now}
                    busyKeys={busyKeys}
                    focusKey={overview || null}
                    onClose={() => setOverview(null)}
                    onTaken={onTaken}
                    onUndo={onUndo}
                />
            )}
        </section>
    );
}

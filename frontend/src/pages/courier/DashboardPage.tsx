import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, Check, ChevronDown, ChevronLeft, RefreshCw, Undo2, type LucideIcon } from 'lucide-react';
import {
    RbBag, RbBank, RbBanknote, RbCashRegister, RbChefHat, RbClipboardCheck, RbCourier, RbCreditCard, RbHome, RbMapPin, RbMessage, RbPackage, RbPhone,
} from '@/components/icons';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { InlineError, PageError } from '@/components/ui/page-state';
import { Skeleton } from '@/components/ui/skeleton';
import { courierService } from '@/features/courier/api/courierService';
import {
    DoorPayment, directionsUrl, doorPaymentLabel, doorPaymentWord, telUrl,
    type CourierDaySummary, type CourierOrder, type DoorPaymentMethod,
} from '@/features/courier/types';
import { createHubConnection } from '@/lib/signalrConnection';
import { getApiErrorMessage } from '@/lib/apiError';
import { formatElapsed, formatPrice, formatTime, parseAmount } from '@/lib/format';
import { cn } from '@/lib/utils';

const Status = { Delivered: 6 } as const;

// Hub olayı kaçarsa (mutfak "hazır" dediğinde kuryeye ayrıca olay gitmez) liste bu aralıkla da tazelenir.
const POLL_MS = 30_000;
// Süreler ve "Geri al" düğmesi kendiliğinden güncellensin diye.
const TICK_MS = 5_000;
// Teslim bildirimindeki "Geri al" ne kadar ekranda kalır (sunucuda geri alma süresi 2 dk; sonrası listedeki düğmeden).
const UNDO_TOAST_MS = 20_000;

// Kurye ekranının dili: her paket restoranın fişi gibi çizilir (krem kâğıt, kenarı çentikli yırtma çizgisi, büyük
// serif numara ve tutar). Renk yalnız ikonlarda ve anlam taşır: hazır/nakit yeşil, yolda/kart altın, mutfak/not amber.

type Tone = 'green' | 'gold' | 'amber' | 'neutral';

const PAY_ICON: Record<DoorPaymentMethod, LucideIcon> = {
    [DoorPayment.Nakit]: RbBanknote,
    [DoorPayment.Kart]: RbCreditCard,
    [DoorPayment.Iban]: RbBank,
};

const PAY_TONE: Record<DoorPaymentMethod, Tone> = {
    [DoorPayment.Nakit]: 'green',
    [DoorPayment.Kart]: 'gold',
    [DoorPayment.Iban]: 'neutral',
};

/** Açık renkli zemin + aynı renkte çift tonlu ikon (ikon kutusu ve yuvarlak rozet). */
const TONE_SOFT: Record<Tone, string> = {
    green: 'bg-rb-green-bg text-rb-green [--icon-fill:var(--rb-green)]',
    gold: 'bg-rb-gold/18 text-(--rb-gold-text) [--icon-fill:var(--rb-gold)]',
    amber: 'bg-rb-amber-bg text-rb-amber [--icon-fill:var(--rb-amber)]',
    neutral: 'bg-rb-neutral-bg text-muted-foreground',
};

/** Yalnız yazı/ikon rengi (ödeme etiketi gibi küçük yerler). */
const TONE_TEXT: Record<Tone, string> = {
    green: 'text-rb-green [--icon-fill:var(--rb-green)]',
    gold: 'text-(--rb-gold-text) [--icon-fill:var(--rb-gold)]',
    amber: 'text-rb-amber [--icon-fill:var(--rb-amber)]',
    neutral: 'text-muted-foreground',
};

function Badge({ icon: Icon, tone, size = 'md', className }: { icon: LucideIcon; tone: Tone; size?: 'sm' | 'md' | 'lg'; className?: string }) {
    const box = size === 'lg' ? 'size-11 [&_svg]:size-6' : size === 'sm' ? 'size-8 [&_svg]:size-[18px]' : 'size-10 [&_svg]:size-[22px]';
    return (
        <span aria-hidden="true" className={cn('flex shrink-0 items-center justify-center rounded-full', box, TONE_SOFT[tone], className)}>
            <Icon />
        </span>
    );
}

function stageTone(order: CourierOrder): Tone {
    return order.canDeliver ? 'gold' : order.canDispatch ? 'green' : 'amber';
}

function stageIcon(order: CourierOrder): LucideIcon {
    return order.canDeliver ? RbCourier : order.canDispatch ? RbPackage : RbChefHat;
}

function timeOf(iso?: string | null): string {
    return iso ? formatTime(iso) : '';
}

/** Geri alma süresi hâlâ açık mı (sunucunun verdiği son ana göre). */
function canUndo(order: CourierOrder, now: number): boolean {
    return !!order.undoDeliverUntil && new Date(order.undoDeliverUntil).getTime() > now;
}

/** Söz verilen saate kalan (artı) ya da geçen (eksi) dakika; söz yoksa null. */
function promiseMinutes(order: CourierOrder, now: number): number | null {
    if (!order.estimatedDeliveryAt) return null;
    const diff = (new Date(order.estimatedDeliveryAt).getTime() - now) / 60_000;
    return diff >= 0 ? Math.ceil(diff) : -Math.max(1, Math.floor(-diff));
}

function itemCount(order: CourierOrder): number {
    return order.lines.reduce((sum, l) => sum + l.quantity, 0);
}

// Sıra: yoldakiler, hazırlar, mutfaktakiler; grup içinde söz verilen saate göre (sözü olmayan en sona).
function jobRank(order: CourierOrder): number {
    return order.canDeliver ? 0 : order.canDispatch ? 1 : 2;
}

function byNextJob(a: CourierOrder, b: CourierOrder): number {
    const rank = jobRank(a) - jobRank(b);
    if (rank !== 0) return rank;
    const at = (o: CourierOrder) => o.estimatedDeliveryAt ?? o.acceptedAt ?? '9999';
    return at(a).localeCompare(at(b));
}

/**
 * Hangi ekran açık: "auto" yolda paket varsa ilkinin fişi, yoksa liste; "list" liste; "order" seçilen paket;
 * "deliver" teslim (ödeme) ekranı.
 */
type View = { kind: 'auto' } | { kind: 'list' } | { kind: 'order'; id: string } | { kind: 'deliver'; id: string };

// Kurye ekranı: telefonda, tek elle, güneş altında. Üç ekran: Paketlerim (liste), paket fişi (yolda/hazır) ve teslim.
// Her ekranda tek altın düğme, hep altta başparmağın altında. Kurye yalnızca kendisine atanmış siparişleri görür.
export default function CourierDashboardPage() {
    const [orders, setOrders] = useState<CourierOrder[]>([]);
    const [summary, setSummary] = useState<CourierDaySummary | null>(null);
    const [loading, setLoading] = useState(true);
    const [loadFailed, setLoadFailed] = useState(false);
    /** En az bir kez veri geldi mi: ilk yükleme hatası "sipariş yok" gibi görünmesin. */
    const [loadedOnce, setLoadedOnce] = useState(false);
    const [busyId, setBusyId] = useState<string | null>(null);
    const [bulkBusy, setBulkBusy] = useState(false);
    const [view, setView] = useState<View>({ kind: 'auto' });
    const [dayPanel, setDayPanel] = useState<DayPanelKind | null>(null);
    const [now, setNow] = useState(() => Date.now());
    const loadSeq = useRef(0);

    useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), TICK_MS);
        return () => window.clearInterval(timer);
    }, []);

    const load = useCallback(() => {
        const seq = ++loadSeq.current;
        Promise.all([courierService.getOrders(), courierService.getSummary()])
            .then(([nextOrders, nextSummary]) => {
                if (seq !== loadSeq.current) return;
                setOrders(nextOrders);
                setSummary(nextSummary);
                setLoadFailed(false);
                setLoadedOnce(true);
            })
            .catch(() => { if (seq === loadSeq.current) setLoadFailed(true); })
            .finally(() => { if (seq === loadSeq.current) setLoading(false); });
    }, []);

    useEffect(() => {
        load();

        const { connection, stop } = createHubConnection('/courier-hub');
        connection.on('CourierOrdersChanged', load);
        connection.onreconnected(load);
        let cancelled = false;
        connection.start().catch(err => { if (!cancelled) console.error('SignalR:', err); });

        // Telefon kilitten açılınca ya da sekmeye dönünce güncel listeyi çek.
        const onVisible = () => { if (document.visibilityState === 'visible') load(); };
        window.addEventListener('focus', load);
        document.addEventListener('visibilitychange', onVisible);
        const poll = window.setInterval(() => { if (document.visibilityState === 'visible') load(); }, POLL_MS);

        return () => {
            cancelled = true;
            stop();
            window.removeEventListener('focus', load);
            document.removeEventListener('visibilitychange', onVisible);
            window.clearInterval(poll);
        };
    }, [load]);

    // Ekran değişince sayfanın başına dön (uzun listeden tek pakete geçerken ortada kalmasın).
    useEffect(() => { window.scrollTo({ top: 0 }); }, [view]);

    // Alt çubuktaki kutu açılınca çubuk yapışıklığı bırakır ve sayfanın sonuna iner; kutu görünsün diye oraya kay.
    useEffect(() => {
        if (!dayPanel) return;
        const frame = window.requestAnimationFrame(() =>
            window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' }));
        return () => window.cancelAnimationFrame(frame);
    }, [dayPanel]);

    const toggleDayPanel = (panel: DayPanelKind) => setDayPanel(v => (v === panel ? null : panel));

    const active = orders.filter(o => o.status !== Status.Delivered).sort(byNextJob);
    const delivered = orders.filter(o => o.status === Status.Delivered);
    const onTheWay = active.filter(o => o.canDeliver);
    const ready = active.filter(o => o.canDispatch);
    const inKitchen = active.filter(o => !o.canDeliver && !o.canDispatch);
    const undoable = delivered.filter(o => canUndo(o, now));

    const findActive = (id: string) => active.find(o => o.id === id) ?? null;
    const shownOrder =
        view.kind === 'order' || view.kind === 'deliver' ? findActive(view.id)
            : view.kind === 'auto' ? onTheWay[0] ?? null
                : null;
    const deliverOrder = view.kind === 'deliver' && shownOrder?.canDeliver ? shownOrder : null;

    const dispatchOne = async (order: CourierOrder) => {
        setBusyId(order.id);
        try {
            await courierService.dispatch(order.id);
            toast.success(`#${order.number} yolda.`);
            setView({ kind: 'order', id: order.id });
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Yola çıkış kaydedilemedi. Tekrar dene.'));
        } finally {
            setBusyId(null);
            load();
        }
    };

    const dispatchAll = async () => {
        if (ready.length === 1) return dispatchOne(ready[0]);
        setBulkBusy(true);
        try {
            const result = await courierService.dispatchMany(ready.map(o => o.id));
            const numbers = result.dispatchedNumbers.map(n => `#${n}`).join(', ');
            toast.success(`${result.dispatchedCount} paket yolda: ${numbers}.`);
            if (result.skippedCount > 0) {
                toast.warning(`${result.skippedCount} paket artık hazır değil ya da sana atanmamış; listeye bak.`);
            }
            setView({ kind: 'auto' });
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Yola çıkış kaydedilemedi. Tekrar dene.'));
        } finally {
            setBulkBusy(false);
            load();
        }
    };

    const undoDeliver = async (order: CourierOrder) => {
        setBusyId(order.id);
        try {
            await courierService.undoDeliver(order.id);
            toast.success(`#${order.number} teslimi geri alındı, paket yeniden yolda.`);
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Teslim geri alınamadı.'));
        } finally {
            setBusyId(null);
            load();
        }
    };

    const deliver = async (order: CourierOrder, method: DoorPaymentMethod) => {
        setBusyId(order.id);
        try {
            await courierService.deliver(order.id, method);
            setView({ kind: 'auto' });
            // Yanlış düğmeye basıldıysa: bildirimde 20 sn "Geri al" durur; 2 dk dolana kadar listede de düğme var.
            toast.success(`#${order.number} teslim edildi · ${doorPaymentWord(method)} ${formatPrice(order.total)} ₺`, {
                duration: UNDO_TOAST_MS,
                action: { label: 'Geri al', onClick: () => { void undoDeliver(order); } },
            });
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Teslim kaydedilemedi. Tekrar dene.'));
        } finally {
            setBusyId(null);
            load();
        }
    };

    const anyBusy = bulkBusy || busyId !== null;
    const openOrder = (order: CourierOrder) => setView({ kind: 'order', id: order.id });

    const staleWarning = loadFailed && loadedOnce && (
        <InlineError size="touch" message="Liste yenilenemedi; gördüğün bilgiler eski olabilir." onRetry={load} />
    );

    // ── Teslim ekranı ──
    if (deliverOrder) {
        return (
            <DeliverView
                order={deliverOrder}
                busy={busyId === deliverOrder.id}
                onBack={() => setView({ kind: 'order', id: deliverOrder.id })}
                onConfirm={method => deliver(deliverOrder, method)}
            />
        );
    }

    // ── Paket fişi ──
    if (shownOrder) {
        const others = active.length - 1;
        return (
            <Screen
                bar={
                    <OrderActions
                        order={shownOrder}
                        ready={ready}
                        now={now}
                        busy={anyBusy}
                        onDeliver={() => setView({ kind: 'deliver', id: shownOrder.id })}
                        onDispatchAll={dispatchAll}
                        onDispatchOne={() => dispatchOne(shownOrder)}
                    />
                }
            >
                <div className="flex items-center justify-between gap-2">
                    <BackButton onClick={() => setView({ kind: 'list' })}>Paketlerim</BackButton>
                    {others > 0 && <span className="text-body text-muted-foreground">{others} paket daha bekliyor</span>}
                </div>
                {staleWarning}
                <RouteSteps order={shownOrder} now={now} />
                <OrderTicket order={shownOrder} now={now} />
            </Screen>
        );
    }

    // ── Paketlerim (liste) ──
    const owedCash = summary?.outstandingCash ?? 0;
    const owedCard = summary?.outstandingCard ?? 0;
    const hasDelivered = delivered.length > 0 || (summary?.deliveredTodayCount ?? 0) > 0 || owedCash + owedCard > 0;
    return (
        <Screen
            barStatic={dayPanel !== null && hasDelivered}
            bar={(ready.length > 0 || hasDelivered) && (
                <>
                    {dayPanel && hasDelivered && (
                        <div className="mb-2.5">
                            <DayPanel
                                open={dayPanel}
                                orders={delivered.filter(o => !canUndo(o, now))}
                                unsettled={delivered.filter(o => !o.settledAt)}
                                count={summary?.deliveredTodayCount ?? delivered.length}
                                summary={summary}
                            />
                        </div>
                    )}
                    {hasDelivered && (
                        <DayButtons
                            open={dayPanel}
                            count={summary?.deliveredTodayCount ?? delivered.length}
                            owed={owedOf(summary)}
                            onToggle={toggleDayPanel}
                        />
                    )}
                    {ready.length > 0 && (
                        <div className={cn(hasDelivered && 'mt-2.5')}>
                            <DispatchButton ready={ready} busy={anyBusy} onDispatchAll={dispatchAll} />
                        </div>
                    )}
                </>
            )}
        >
            <header className="flex items-center justify-between gap-3 pt-1">
                <h1 className="text-heading font-bold text-foreground">Paketlerim</h1>
                <Button variant="secondary" size="icon-touch" onClick={load} aria-label="Yenile" className="rounded-full bg-card">
                    <RefreshCw aria-hidden="true" />
                </Button>
            </header>

            {staleWarning}

            {loading ? (
                <div role="status" aria-label="Paketler yükleniyor" className="flex flex-col gap-3">
                    <Skeleton className="h-28 rounded-2xl" />
                    <Skeleton className="h-20 rounded-2xl" />
                    <Skeleton className="h-20 rounded-2xl" />
                </div>
            ) : loadFailed && !loadedOnce ? (
                <div className="rounded-2xl border border-border bg-card">
                    <PageError
                        size="touch"
                        title="Paketler yüklenemedi"
                        message="İnternet bağlantını kontrol edip tekrar dene."
                        onRetry={load}
                    />
                </div>
            ) : (
                <>
                    <SummaryTiles
                        ready={ready.length}
                        onTheWay={onTheWay.length}
                        kitchen={inKitchen.length}
                        cash={summary?.outstandingCash ?? null}
                    />


                    {active.length === 0 && (
                        <div className="rounded-2xl border border-border bg-card">
                            <EmptyState
                                icon={RbCourier}
                                title="Üzerinde paket yok"
                                description="Kasiyer sana paket atadığında burada görünür."
                            />
                        </div>
                    )}

                    {onTheWay.length > 0 && (
                        <OrderGroup title="Yolda">
                            {onTheWay.map(o => <OrderRow key={o.id} order={o} now={now} onOpen={() => openOrder(o)} />)}
                        </OrderGroup>
                    )}

                    {ready.length > 0 && (
                        <OrderGroup title="Hazır, alabilirsin">
                            {ready.map(o => <OrderRow key={o.id} order={o} now={now} onOpen={() => openOrder(o)} />)}
                        </OrderGroup>
                    )}

                    {inKitchen.length > 0 && (
                        <OrderGroup title="Mutfakta, birazdan hazır" muted>
                            {inKitchen.map(o => <OrderRow key={o.id} order={o} now={now} onOpen={() => openOrder(o)} />)}
                        </OrderGroup>
                    )}

                    {undoable.length > 0 && (
                        <OrderGroup title="Az önce teslim ettin">
                            <ul className="divide-y divide-border rounded-2xl border border-border bg-card px-4">
                                {undoable.map(order => (
                                    <DeliveredRow
                                        key={order.id}
                                        order={order}
                                        canUndo
                                        undoing={busyId === order.id}
                                        onUndo={() => undoDeliver(order)}
                                    />
                                ))}
                            </ul>
                        </OrderGroup>
                    )}

                </>
            )}
        </Screen>
    );
}

// ── Ekran iskeleti ──────────────────────────────────────────────────────────────────────────────

// barStatic: alt çubukta uzun bir kutu açıkken çubuk ekrana yapışmaz, sayfayla birlikte kayar (içinde ayrı kaydırma olmaz).
function Screen({ children, bar, barStatic }: { children: ReactNode; bar?: ReactNode; barStatic?: boolean }) {
    return (
        <div className="flex min-h-[calc(100dvh-4rem)] flex-col bg-background">
            <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-4 px-4 pt-3 pb-6">
                {children}
            </main>
            {bar && (
                <footer className={cn(!barStatic && 'sticky bottom-0 z-10', 'border-t border-border bg-card px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-sm')}>
                    <div className="mx-auto w-full max-w-xl">{bar}</div>
                </footer>
            )}
        </div>
    );
}

function BackButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
    return (
        <Button variant="ghost" size="touch" onClick={onClick} className="-ml-3 px-3 text-body font-semibold text-foreground">
            <ChevronLeft className="size-5" aria-hidden="true" />
            {children}
        </Button>
    );
}

/** Fiş kâğıdı: krem yüzey, yumuşak köşe. İçine `TicketTear` ile yırtma çizgisi konur. */
function Ticket({ children, className, ...rest }: { children: ReactNode; className?: string; 'aria-label'?: string }) {
    return (
        <article {...rest} className={cn('relative rounded-2xl border border-border bg-card', className)}>
            {children}
        </article>
    );
}

/** Fişin yırtma çizgisi: kesik çizgi, iki yanda zemin renginde yarım daire çentik. */
function TicketTear({ onCard }: { onCard?: boolean }) {
    return (
        <div aria-hidden="true" className="relative mx-5 h-0 border-t-2 border-dashed border-border">
            <span className={cn('absolute -top-3 -left-8 size-[22px] rounded-full border-r border-border', onCard ? 'bg-card' : 'bg-background')} />
            <span className={cn('absolute -top-3 -right-8 size-[22px] rounded-full border-l border-border', onCard ? 'bg-card' : 'bg-background')} />
        </div>
    );
}

const SERIF_NUMBER = 'font-serif font-bold tabular-nums tracking-tight';

// ── Liste parçaları ─────────────────────────────────────────────────────────────────────────────

// Üç kutu: hazır, yolda/mutfakta, üzerimdeki nakit (dolu yeşil; ekranın en çok bakılan sayısı).
function SummaryTiles({ ready, onTheWay, kitchen, cash }: { ready: number; onTheWay: number; kitchen: number; cash: number | null }) {
    const tile = 'flex min-w-0 flex-col gap-1 rounded-2xl px-3.5 py-3';
    const cashText = cash === null ? '–' : `${formatPrice(cash)} ₺`;
    const middle = onTheWay > 0
        ? { n: onTheWay, label: 'yolda', icon: RbCourier, tone: 'gold' as Tone }
        : { n: kitchen, label: 'mutfakta', icon: RbChefHat, tone: 'amber' as Tone };
    const MiddleIcon = middle.icon;
    return (
        <dl className="grid grid-cols-[1fr_1fr_1.35fr] gap-2">
            <div className={cn(tile, 'border border-border bg-card')}>
                <RbPackage className={cn('size-6', TONE_TEXT.green)} aria-hidden="true" />
                <dd className={cn(SERIF_NUMBER, 'text-display leading-none text-foreground')}>{ready}</dd>
                <dt className="text-label text-muted-foreground">hazır</dt>
            </div>
            <div className={cn(tile, 'border border-border bg-card')}>
                <MiddleIcon className={cn('size-6', TONE_TEXT[middle.tone])} aria-hidden="true" />
                <dd className={cn(SERIF_NUMBER, 'text-display leading-none text-foreground')}>{middle.n}</dd>
                <dt className="text-label text-muted-foreground">{middle.label}</dt>
            </div>
            <div className={cn(tile, 'bg-rb-green-strong text-rb-green-foreground')}>
                <RbBanknote className="size-6 [--icon-fill:currentColor]" aria-hidden="true" />
                <dd className={cn(SERIF_NUMBER, 'truncate leading-none', cashText.length > 8 ? 'text-heading' : 'text-display')}>{cashText}</dd>
                <dt className="text-label opacity-90">üzerimde nakit</dt>
            </div>
        </dl>
    );
}

function OrderGroup({ title, muted, children }: { title: string; muted?: boolean; children: ReactNode }) {
    return (
        <section className="flex flex-col gap-2.5 pt-2">
            <h2 className={cn('px-1 text-title font-bold', muted ? 'text-muted-foreground' : 'text-foreground')}>{title}</h2>
            {children}
        </section>
    );
}

// Satır: solda durumun ikon karesi, serif numara + mahalle, altında ürün sayısı ya da mutfak süresi; sağda tutar ve
// ödeme. Mutfaktaki paket kesik çizgili çerçevede durur: "henüz hazır değil".
function OrderRow({ order, now, onOpen }: { order: CourierOrder; now: number; onOpen: () => void }) {
    const kitchen = !order.canDeliver && !order.canDispatch;
    const PayIcon = PAY_ICON[order.paymentPreference];
    const sub = kitchen
        ? (order.acceptedAt ? `${formatElapsed(order.acceptedAt, now)}dır hazırlanıyor` : 'Hazırlanıyor')
        : `${itemCount(order)} ürün`;
    return (
        <button
            type="button"
            onClick={onOpen}
            className={cn(
                'flex min-h-19 w-full items-center gap-3.5 rounded-2xl py-3 pr-4 pl-3 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                kitchen ? 'border-[1.5px] border-dashed border-border' : 'border border-border bg-card active:bg-muted',
            )}
        >
            <Badge icon={stageIcon(order)} tone={stageTone(order)} className="size-13 rounded-xl [&_svg]:size-7" />
            <span className="flex min-w-0 flex-1 flex-col">
                <span className="flex min-w-0 items-baseline gap-2">
                    <span className={cn(SERIF_NUMBER, 'text-[28px] leading-[30px]', kitchen ? 'text-muted-foreground' : 'text-foreground')}>#{order.number}</span>
                    <span className={cn('truncate text-title font-semibold', kitchen ? 'text-muted-foreground' : 'text-foreground')}>
                        {order.zoneName || order.address}
                    </span>
                </span>
                <span className="text-body text-muted-foreground">{sub}</span>
            </span>
            {!kitchen && (
                <span className="flex shrink-0 flex-col items-end gap-0.5">
                    <span className="text-title font-bold tabular-nums text-foreground">{formatPrice(order.total)} ₺</span>
                    <span className={cn('flex items-center gap-1 text-label font-semibold', TONE_TEXT[PAY_TONE[order.paymentPreference]])}>
                        <PayIcon className="size-4" aria-hidden="true" />
                        {order.paymentPreference === DoorPayment.Iban ? 'IBAN' : doorPaymentLabel(order.paymentPreference)}
                    </span>
                </span>
            )}
        </button>
    );
}

// Özetin altındaki iki düğme: solda "Bugün 5 teslim" (dokununca teslim listesi), sağda "Kasam" düğmesi (kasiyere teslim
// edeceği para: nakit + kart/IBAN dökümü ve henüz kasaya verilmemiş paketler). İkisi de sayfanın içinde aşağı doğru açılır (ayrı kaydırma yok).
type DayPanelKind = 'list' | 'kasa';

/** Kasaya teslim edilecek toplam: nakit + kart/IBAN. */
function owedOf(summary: CourierDaySummary | null): number {
    return (summary?.outstandingCash ?? 0) + (summary?.outstandingCard ?? 0);
}

function DayPanel({ open, orders, unsettled, count, summary }: {
    open: DayPanelKind; orders: CourierOrder[]; unsettled: CourierOrder[]; count: number; summary: CourierDaySummary | null;
}) {
    const cash = summary?.outstandingCash ?? 0;
    const card = summary?.outstandingCard ?? 0;
    const owed = cash + card;
    const canList = orders.length > 0;
    const doneTotal = orders.reduce((sum, o) => sum + (o.collectedAmount ?? o.total), 0);

    return (
        <div className="flex flex-col gap-2">
            {open === 'list' && (
                <div className="rounded-2xl border border-border bg-background">
                    <div className="flex items-end justify-between gap-3 px-4 pt-4 pb-4">
                        <div className="flex flex-col">
                            <span className="text-body text-muted-foreground">Bugün teslim ettiklerin</span>
                            <span className={cn(SERIF_NUMBER, 'text-[44px] leading-[44px] text-foreground')}>{count} paket</span>
                        </div>
                        {doneTotal > 0 && (
                            <span className="pb-1 text-title font-bold tabular-nums text-foreground">{formatPrice(doneTotal)} ₺</span>
                        )}
                    </div>
                    <TicketTear onCard />
                    {canList ? (
                        <ul className="mx-4 divide-y divide-dashed divide-border">
                            {orders.map(order => (
                                <DeliveredRow key={order.id} order={order} canUndo={false} undoing={false} onUndo={() => {}} />
                            ))}
                        </ul>
                    ) : (
                        <p className="px-4 py-4 text-body text-muted-foreground">Bugün teslim ettiğin paket yok.</p>
                    )}
                </div>
            )}

            {open === 'kasa' && (
                <div className="rounded-2xl border border-border bg-background">
                    <div className="flex items-end justify-between gap-3 px-4 pt-4 pb-4">
                        <div className="flex flex-col">
                            <span className="text-body text-muted-foreground">Kasaya teslim edeceğin</span>
                            <span className={cn(SERIF_NUMBER, 'text-[44px] leading-[44px] text-foreground')}>{formatPrice(owed)} ₺</span>
                        </div>
                        <Badge icon={RbCashRegister} tone="gold" size="lg" />
                    </div>
                    <TicketTear onCard />
                    <dl className="flex flex-col gap-2 px-4 pt-4 pb-3">
                        <KasaLine icon={RbBanknote} tone="green" label="Nakit" count={summary?.outstandingCashOrderCount ?? 0} amount={cash} />
                        <KasaLine icon={RbCreditCard} tone="gold" label="Kart / IBAN" count={summary?.outstandingCardOrderCount ?? 0} amount={card} />
                    </dl>
                    {unsettled.length > 0 && (
                        <ul aria-label="Kasaya verilmemiş paketler" className="mx-4 divide-y divide-dashed divide-border border-t border-dashed border-border">
                            {unsettled.map(order => (
                                <DeliveredRow key={order.id} order={order} canUndo={false} undoing={false} onUndo={() => {}} />
                            ))}
                        </ul>
                    )}
                    <p className="px-4 pt-1 pb-4 text-label text-muted-foreground">
                        {owed > 0 ? 'Kasiyer parayı teslim alınca burası sıfırlanır.' : 'Kasaya borcun yok.'}
                    </p>
                </div>
            )}

        </div>
    );
}

// Alt çubuktaki iki eş düğme. Basınca kutu sayfanın en altında açılır (alt çubukta ayrı kaydırma yok).
function DayButtons({ open, count, owed, onToggle }: { open: DayPanelKind | null; count: number; owed: number; onToggle: (p: DayPanelKind) => void }) {
    return (
        <div className="grid grid-cols-2 gap-2">
            <DayButton
                icon={RbClipboardCheck}
                tone="green"
                label="Teslim ettiklerim"
                value={`${count} paket`}
                open={open === 'list'}
                onClick={() => onToggle('list')}
            />
            <DayButton
                icon={RbCashRegister}
                tone="gold"
                label="Kasam"
                value={`${formatPrice(owed)} ₺`}
                open={open === 'kasa'}
                onClick={() => onToggle('kasa')}
            />
        </div>
    );
}

// İki eş düğme: ikon, küçük ad, altında büyük değer; açıkken koyu (seçili) görünür.
function DayButton({ icon, tone, label, value, open, onClick }: {
    icon: LucideIcon; tone: Tone; label: string; value: string; open: boolean; onClick: () => void;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            aria-expanded={open}
            className={cn(
                'flex min-h-15 min-w-0 items-center gap-2.5 rounded-2xl border px-3 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                open ? 'border-selected bg-selected text-selected-foreground' : 'border-border bg-card text-foreground active:bg-muted',
            )}
        >
            <Badge icon={icon} tone={tone} className="bg-card" />
            <span className="flex min-w-0 flex-1 flex-col">
                <span className={cn('truncate text-label', open ? 'opacity-80' : 'text-muted-foreground')}>{label}</span>
                <span className={cn(SERIF_NUMBER, 'truncate text-[22px] leading-6')}>{value}</span>
            </span>
            <ChevronDown className={cn('size-5 shrink-0 transition-transform', open ? '' : 'rotate-180 text-muted-foreground')} aria-hidden="true" />
        </button>
    );
}

function KasaLine({ icon, tone, label, count, amount }: { icon: LucideIcon; tone: Tone; label: string; count: number; amount: number }) {
    return (
        <div className="flex items-center gap-3">
            <Badge icon={icon} tone={tone} size="sm" />
            <dt className="flex-1 text-body text-foreground">
                {label} <span className="text-muted-foreground tabular-nums">({count} paket)</span>
            </dt>
            <dd className="text-title font-bold tabular-nums text-foreground">{formatPrice(amount)} ₺</dd>
        </div>
    );
}

function DeliveredRow({ order, canUndo, undoing, onUndo }: { order: CourierOrder; canUndo: boolean; undoing: boolean; onUndo: () => void }) {
    const method = order.collectedMethod ?? order.paymentPreference;
    const PayIcon = PAY_ICON[method];
    return (
        <li className="flex min-h-16 items-center justify-between gap-3 py-3">
            <div className="min-w-0">
                <p className="flex min-w-0 items-baseline gap-2 text-foreground">
                    <span className={cn(SERIF_NUMBER, 'text-[22px] leading-6')}>#{order.number}</span>
                    {order.zoneName && <span className="truncate text-body font-semibold">{order.zoneName}</span>}
                </p>
                <p className="flex flex-wrap items-center gap-x-2 text-label text-muted-foreground">
                    <span className="tabular-nums">{timeOf(order.deliveredAt)}</span>
                    <span className={cn('inline-flex items-center gap-1 font-semibold', TONE_TEXT[PAY_TONE[method]])}>
                        <PayIcon className="size-4" aria-hidden="true" />{doorPaymentLabel(method)}
                    </span>
                    {order.settledAt && (
                        <span className="inline-flex items-center gap-1 font-semibold text-rb-green">
                            <Check className="size-4" aria-hidden="true" />kasada
                        </span>
                    )}
                </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
                <span className="text-title font-bold tabular-nums text-foreground">{formatPrice(order.collectedAmount ?? order.total)} ₺</span>
                {canUndo && (
                    <Button variant="secondary" size="touch" onClick={onUndo} loading={undoing} className="px-3">
                        {!undoing && <Undo2 aria-hidden="true" />}
                        Geri al
                    </Button>
                )}
            </div>
        </li>
    );
}

// ── Paket fişi ──────────────────────────────────────────────────────────────────────────────────

// Üç adımlı yol: Restoran → Yolda → Kapı. Biten adım koyu tikli, şimdiki altın halkalı, gelecek boş çerçeve.
function RouteSteps({ order, now }: { order: CourierOrder; now: number }) {
    const current = order.canDeliver ? 1 : 0;
    const steps = [
        {
            label: current === 0 ? (order.canDispatch ? 'Paket hazır' : 'Mutfakta') : 'Restoran',
            icon: order.canDispatch || current > 0 ? RbPackage : RbChefHat,
        },
        { label: current === 1 && order.dispatchedAt ? `Yoldasın, ${formatElapsed(order.dispatchedAt, now)}` : 'Yolda', icon: RbCourier },
        { label: 'Kapı', icon: RbHome },
    ];
    return (
        <ol aria-label="Paketin yolu" className="grid grid-cols-3 px-2">
            {steps.map((step, i) => {
                const done = i < current;
                const isNow = i === current;
                const Icon = step.icon;
                return (
                    <li key={i} aria-current={isNow ? 'step' : undefined} className="relative flex flex-col items-center gap-1.5">
                        {i < steps.length - 1 && (
                            <span aria-hidden="true" className={cn(
                                'absolute top-[17px] left-1/2 w-full',
                                done ? 'h-0.5 bg-foreground' : 'h-0 border-t-2 border-dashed border-border',
                            )} />
                        )}
                        <span aria-hidden="true" className={cn(
                            'relative flex size-9 items-center justify-center rounded-full',
                            done && 'bg-foreground text-background',
                            isNow && 'bg-primary text-primary-foreground ring-5 ring-primary/25 [--icon-fill:transparent]',
                            !done && !isNow && 'border-2 border-border bg-background text-muted-foreground',
                        )}>
                            {done ? <Check className="size-[18px]" strokeWidth={2.4} /> : <Icon className="size-5" />}
                        </span>
                        <span className={cn('text-center text-label', isNow ? 'font-bold text-foreground' : 'text-muted-foreground')}>
                            {step.label}
                        </span>
                    </li>
                );
            })}
        </ol>
    );
}

const COLLECT_TEXT: Record<DoorPaymentMethod, string> = {
    [DoorPayment.Nakit]: 'Kapıda nakit al',
    [DoorPayment.Kart]: 'Kapıda kartla al',
    [DoorPayment.Iban]: 'IBAN ile ödendi, para alma',
};

function OrderTicket({ order, now }: { order: CourierOrder; now: number }) {
    const PayIcon = PAY_ICON[order.paymentPreference];
    const payTone = PAY_TONE[order.paymentPreference];
    const promise = promiseMinutes(order, now);
    const count = itemCount(order);
    const noteCount = order.lines.filter(l => l.note).length;
    const subLine = [order.addressDirections, order.customerName].filter(Boolean).join('. ');

    return (
        <>
            <Ticket aria-label={`Paket #${order.number}`}>
                <div className="flex flex-col gap-4 px-5 pt-4 pb-5">
                    <div className="flex items-end justify-between gap-3">
                        <p className={cn(SERIF_NUMBER, 'text-[56px] leading-[48px] text-foreground')}>#{order.number}</p>
                        {promise !== null && (
                            <p className="flex flex-col items-end text-label text-muted-foreground">
                                <span className="tabular-nums">Söz verilen {timeOf(order.estimatedDeliveryAt)}</span>
                                <span className={cn('flex items-center gap-1 text-body font-bold tabular-nums', promise < 0 ? 'text-rb-red' : 'text-foreground')}>
                                    {promise < 0 && <AlertTriangle className="size-4" aria-hidden="true" />}
                                    {promise < 0 ? `${-promise} dk gecikti` : `${promise} dk kaldı`}
                                </span>
                            </p>
                        )}
                    </div>

                    <div className="flex gap-3">
                        <Badge icon={RbMapPin} tone="gold" size="lg" />
                        <div className="flex min-w-0 flex-col gap-0.5">
                            {order.zoneName && <p className="text-[23px] leading-7 font-bold text-foreground">{order.zoneName}</p>}
                            <p className="break-words text-[17px] leading-[23px] text-foreground">{order.address}</p>
                            {subLine && <p className="break-words text-body text-muted-foreground">{subLine}</p>}
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                        <a href={telUrl(order.customerPhone)} className={TICKET_LINK}>
                            <span aria-hidden="true" className="flex size-8 items-center justify-center rounded-full bg-rb-green-strong text-rb-green-foreground [--icon-fill:transparent]">
                                <RbPhone className="size-[17px]" />
                            </span>
                            Ara
                            <span className="sr-only">: {order.customerName}, {order.customerPhone}</span>
                        </a>
                        <a href={directionsUrl(order.mapsQuery)} target="_blank" rel="noopener noreferrer" className={TICKET_LINK}>
                            <span aria-hidden="true" className="flex size-8 items-center justify-center rounded-full bg-foreground text-rb-gold">
                                <svg viewBox="0 0 24 24" className="size-[17px]" fill="currentColor"><path d="M20.5 3.5 3.5 10.6l7 2.4 2.4 7z" /></svg>
                            </span>
                            Yol tarifi
                            <span className="sr-only"> (yeni sekmede)</span>
                        </a>
                    </div>
                </div>

                <TicketTear />

                {/* Tahsilat: kapıda ne alınacak, büyük serif tutar */}
                <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-1">
                    <div className="flex min-w-0 items-center gap-2.5">
                        <Badge icon={PayIcon} tone={payTone} />
                        <div className="flex min-w-0 flex-col">
                            <p className={cn('text-body font-bold', TONE_TEXT[payTone], payTone === 'neutral' && 'text-foreground')}>
                                {COLLECT_TEXT[order.paymentPreference]}
                            </p>
                            <p className="text-label text-muted-foreground">
                                {count} ürün{noteCount > 0 ? `, ${noteCount} not` : ''}
                            </p>
                        </div>
                    </div>
                    <p className={cn(SERIF_NUMBER, 'shrink-0 text-[46px] leading-[46px] text-foreground')}>{formatPrice(order.total)} ₺</p>
                </div>

                {/* Ürünler: kapalı durur, dokununca fişin içinde açılır */}
                <details className="group">
                    <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between rounded-b-2xl px-5 text-body font-semibold text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
                        <span className="flex items-center gap-2">
                            <RbBag className="size-5" aria-hidden="true" />
                            <span className="group-open:hidden">Ürünleri göster</span>
                            <span className="hidden group-open:inline">Ürünleri gizle</span>
                        </span>
                        <ChevronDown className="size-5 transition-transform group-open:rotate-180" aria-hidden="true" />
                    </summary>
                    <ul className="mx-5 mb-4 divide-y divide-dashed divide-border border-t border-dashed border-border">
                        {order.lines.map((line, index) => (
                            <li key={index} className="py-2.5">
                                <p className="flex items-start gap-2 break-words text-title text-foreground">
                                    <span className="min-w-8 shrink-0 font-bold tabular-nums">{line.quantity}×</span>
                                    <span className="min-w-0">{line.name}</span>
                                </p>
                                {line.selections.length > 0 && (
                                    <p className="mt-0.5 pl-10 text-body text-muted-foreground">{line.selections.join(', ')}</p>
                                )}
                                {line.note && (
                                    <p className="mt-1 pl-10 text-body font-semibold text-foreground">Not: {line.note}</p>
                                )}
                            </li>
                        ))}
                    </ul>
                </details>
            </Ticket>

            {order.note && (
                <p className="flex items-center gap-3 rounded-2xl bg-rb-amber-bg px-4 py-3 break-words text-title font-semibold text-foreground">
                    <Badge icon={RbMessage} tone="amber" size="sm" className="bg-card" />
                    <span className="min-w-0">{order.note}</span>
                </p>
            )}
        </>
    );
}

const TICKET_LINK = 'flex h-14 items-center justify-center gap-2.5 rounded-xl bg-background text-title font-bold text-foreground transition-colors outline-none active:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50';

// Alttaki tek düğme: yoldaysa "Teslim ettim", hazırsa "yola çık", mutfaktaysa bekleme yazısı (düğme yok).
function OrderActions({ order, ready, now, busy, onDeliver, onDispatchAll, onDispatchOne }: {
    order: CourierOrder; ready: CourierOrder[]; now: number; busy: boolean;
    onDeliver: () => void; onDispatchAll: () => void; onDispatchOne: () => void;
}) {
    if (order.canDeliver) {
        return (
            <Button variant="primary" size="touch-lg" onClick={onDeliver} disabled={busy} className={MAIN_BUTTON}>
                <Check className="size-6" strokeWidth={2.4} aria-hidden="true" />
                Teslim ettim
            </Button>
        );
    }
    if (order.canDispatch) {
        return (
            <>
                <DispatchButton ready={ready} busy={busy} onDispatchAll={onDispatchAll} />
                {ready.length > 1 && (
                    <Button variant="link" onClick={onDispatchOne} disabled={busy} className="mx-auto mt-1 flex min-h-11 px-3 text-body font-semibold">
                        Yalnız #{order.number} ile çık
                    </Button>
                )}
            </>
        );
    }
    return (
        <p className="flex min-h-14 items-center gap-3 rounded-2xl bg-rb-amber-bg px-4 py-2 text-body text-muted-foreground">
            <Badge icon={RbChefHat} tone="amber" className="bg-card" />
            <span>
                <span className="font-semibold text-foreground">
                    {order.acceptedAt ? `Mutfakta, ${formatElapsed(order.acceptedAt, now)}` : 'Mutfakta'}
                </span>
                . Hazır olunca yola çıkabilirsin.
            </span>
        </p>
    );
}

const MAIN_BUTTON = 'h-15 w-full gap-2.5 rounded-2xl text-title font-bold';

function DispatchButton({ ready, busy, onDispatchAll }: { ready: CourierOrder[]; busy: boolean; onDispatchAll: () => void }) {
    return (
        <Button variant="primary" size="touch-lg" onClick={onDispatchAll} loading={busy} className={MAIN_BUTTON}>
            {!busy && <RbCourier className="size-7 [--icon-fill:transparent]" aria-hidden="true" />}
            {busy ? 'Kaydediliyor…' : ready.length > 1 ? `${ready.length} paketi aldım, yola çık` : 'Paketi aldım, yola çık'}
        </Button>
    );
}

// ── Teslim: ödeme türü ve para üstü ─────────────────────────────────────────────────────────────

/** Müşterinin verebileceği yuvarlak tutarlar: tutarın üstündeki ilk 50'lik, 100'lük, 500'lük ve 1000'lik. */
function cashGivenOptions(total: number): number[] {
    const values = [50, 100, 500, 1000]
        .map(step => Math.ceil(total / step) * step)
        .filter(v => v > total);
    return [...new Set(values)].slice(0, 2);
}

const CONFIRM_TEXT: Record<DoorPaymentMethod, string> = {
    [DoorPayment.Nakit]: 'Teslim ettim, nakiti aldım',
    [DoorPayment.Kart]: 'Teslim ettim, kartı çektim',
    [DoorPayment.Iban]: 'Teslim ettim',
};

// Ödeme türü müşterinin tercihiyle seçili gelir, kapıda değiştiyse kurye değiştirir. Nakitte "Müşteri kaç TL verdi?"
// ile para üstü hesaplanır (yalnız kuryeye yardım; sunucuya gitmez). IBAN yalnız müşteri IBAN seçtiyse çıkar.
function DeliverView({ order, busy, onBack, onConfirm }: {
    order: CourierOrder; busy: boolean; onBack: () => void; onConfirm: (method: DoorPaymentMethod) => void;
}) {
    const [method, setMethod] = useState<DoorPaymentMethod>(order.paymentPreference);
    /** Seçilen hızlı tutar; "other" = elle yazılacak. */
    const [given, setGiven] = useState<number | 'other' | null>(null);
    const [custom, setCustom] = useState('');
    const cash = method === DoorPayment.Nakit;
    const paid = given === 'other' ? parseAmount(custom) : given;
    const change = paid !== null ? Math.round((paid - order.total) * 100) / 100 : null;
    const differs = method !== order.paymentPreference;

    const methods: { value: DoorPaymentMethod; label: string }[] = [
        { value: DoorPayment.Nakit, label: 'Nakit' },
        { value: DoorPayment.Kart, label: 'Kart' },
        ...(order.paymentPreference === DoorPayment.Iban ? [{ value: DoorPayment.Iban as DoorPaymentMethod, label: 'IBAN' }] : []),
    ];
    const gives: { key: string; label: string; value: number | 'other' }[] = [
        { key: 'tam', label: 'Tam', value: order.total },
        ...cashGivenOptions(order.total).map(v => ({ key: String(v), label: `${formatPrice(v)} ₺`, value: v })),
        { key: 'other', label: 'Başka', value: 'other' as const },
    ];

    return (
        <Screen
            bar={
                <>
                    <Button variant="primary" size="touch-lg" onClick={() => onConfirm(method)} loading={busy} className={MAIN_BUTTON}>
                        {!busy && <Check className="size-6" strokeWidth={2.4} aria-hidden="true" />}
                        {busy ? 'Kaydediliyor…' : CONFIRM_TEXT[method]}
                    </Button>
                    <p className="mt-2 text-center text-label text-muted-foreground">Yanlış seçersen 2 dakika içinde geri alabilirsin.</p>
                </>
            }
        >
            <div className="flex items-center justify-between gap-2">
                <BackButton onClick={onBack}>Vazgeç</BackButton>
                {order.zoneName && <span className="text-body text-muted-foreground">{order.zoneName}</span>}
            </div>

            <Ticket aria-label={`Paket #${order.number} teslim`}>
                <div className="flex items-end justify-between gap-3 px-5 pt-4 pb-5">
                    <div className="flex flex-col gap-0.5">
                        <span className="text-body text-muted-foreground">#{order.number} için alınacak</span>
                        <span className={cn(SERIF_NUMBER, 'text-[56px] leading-[52px] text-foreground')}>{formatPrice(order.total)} ₺</span>
                    </div>
                    <span className="pb-1.5 text-label text-muted-foreground">{itemCount(order)} ürün</span>
                </div>

                <TicketTear />

                <div className="flex flex-col gap-3 px-4 pt-4 pb-4">
                    <h2 className="px-1 text-title font-bold text-foreground">Nasıl ödendi?</h2>
                    <div className={cn('grid gap-2', methods.length === 3 ? 'grid-cols-3' : 'grid-cols-2')}>
                        {methods.map(m => {
                            const Icon = PAY_ICON[m.value];
                            const selected = method === m.value;
                            return (
                                <button
                                    key={m.value}
                                    type="button"
                                    aria-pressed={selected}
                                    disabled={busy}
                                    onClick={() => setMethod(m.value)}
                                    className={cn(
                                        'flex h-25 flex-col items-center justify-center gap-2 rounded-2xl border-2 text-title font-bold transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                                        selected ? 'border-selected bg-selected text-selected-foreground' : 'border-transparent bg-background text-foreground active:bg-muted',
                                    )}
                                >
                                    <Badge icon={Icon} tone={PAY_TONE[m.value]} size="lg" className="bg-card" />
                                    {m.label}
                                </button>
                            );
                        })}
                    </div>
                    {differs && (
                        <p role="alert" className="flex items-start gap-2 rounded-xl bg-rb-amber-bg px-4 py-3 text-body text-foreground">
                            <AlertTriangle className="mt-0.5 size-5 shrink-0 text-rb-amber" aria-hidden="true" />
                            Müşteri {order.paymentPreference === DoorPayment.Iban ? 'IBAN ile ödeyeceğini' : `kapıda ${doorPaymentWord(order.paymentPreference)}`} demişti.
                        </p>
                    )}
                </div>
            </Ticket>

            {method === DoorPayment.Iban && (
                <p className="px-1 text-body text-muted-foreground">Kapıda para alma. Havalenin geldiğini kasa kontrol eder.</p>
            )}

            {cash && (
                <section aria-labelledby="deliver-given-title" className="flex flex-col gap-2.5">
                    <h2 id="deliver-given-title" className="px-1 text-body font-semibold text-muted-foreground">Müşteri kaç TL verdi?</h2>
                    <div className="grid grid-cols-4 gap-2">
                        {gives.map(g => {
                            const selected = given === g.value;
                            return (
                                <button
                                    key={g.key}
                                    type="button"
                                    aria-pressed={selected}
                                    onClick={() => setGiven(g.value)}
                                    className={cn(
                                        'h-13 rounded-xl border text-body font-bold tabular-nums transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                                        selected ? 'border-selected bg-selected text-selected-foreground' : 'border-border bg-card text-foreground active:bg-muted',
                                    )}
                                >
                                    {g.label}
                                </button>
                            );
                        })}
                    </div>
                    {given === 'other' && (
                        <Input
                            size="touch"
                            type="text"
                            inputMode="decimal"
                            autoFocus
                            value={custom}
                            onChange={e => setCustom(e.target.value)}
                            placeholder="Verilen tutar"
                            aria-label="Müşterinin verdiği tutar"
                            className="tabular-nums"
                        />
                    )}
                    {change !== null && (
                        <div className="mt-1 flex items-baseline gap-2.5 rounded-2xl border border-border bg-card px-4 py-3.5">
                            <span className="text-title font-semibold text-foreground">
                                {change > 0 ? 'Para üstü ver' : change === 0 ? 'Para üstü yok' : 'Eksik ödeme'}
                            </span>
                            <span aria-hidden="true" className="flex-1 -translate-y-1 border-b-2 border-dotted border-border" />
                            {change !== 0 && (
                                <span className={cn(SERIF_NUMBER, 'text-[40px] leading-10', change > 0 ? 'text-rb-green' : 'text-rb-red')}>
                                    {formatPrice(Math.abs(change))} ₺
                                </span>
                            )}
                        </div>
                    )}
                </section>
            )}
        </Screen>
    );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, Check, ChevronDown, Navigation, RefreshCw, Undo2 } from 'lucide-react';
import { RbBank, RbBanknote, RbChefHat, RbCourier, RbCreditCard, RbPhone } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, cardVariants } from '@/components/ui/card';
import { Chip, SegmentedControl } from '@/components/ui/chip';
import { EmptyState } from '@/components/ui/empty-state';
import { FieldGroup } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Modal, ModalHeader, ModalPanel } from '@/components/ui/modal';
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

const Status = { Accepted: 2, Preparing: 3, Ready: 4, OnTheWay: 5, Delivered: 6 } as const;

// Hub olayı kaçarsa (mutfak "hazır" dediğinde kuryeye ayrıca olay gitmez) liste bu aralıkla da tazelenir.
const POLL_MS = 30_000;

function timeOf(iso?: string | null): string {
    return iso ? formatTime(iso) : '';
}

/** "12 dk" / "1 sa 5 dk": verilen andan bu yana geçen süre. */
function elapsedText(iso: string, now: number): string {
    return formatElapsed(iso, now);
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

function promiseText(order: CourierOrder, now: number): string | null {
    const minutes = promiseMinutes(order, now);
    if (minutes === null) return null;
    const at = timeOf(order.estimatedDeliveryAt);
    return minutes >= 0 ? `Söz verilen saat ${at} · ${minutes} dk kaldı` : `Söz verilen saat ${at} · ${-minutes} dk gecikti`;
}

// Sıradaki iş: önce yoldaki paketler (teslim), sonra hazır olanlar (yola çık), en son mutfaktakiler. Grup içinde söz
// verilen saate göre (sözü olmayan en sona).
function jobRank(order: CourierOrder): number {
    return order.canDeliver ? 0 : order.canDispatch ? 1 : 2;
}

function byNextJob(a: CourierOrder, b: CourierOrder): number {
    const rank = jobRank(a) - jobRank(b);
    if (rank !== 0) return rank;
    const at = (o: CourierOrder) => o.estimatedDeliveryAt ?? o.acceptedAt ?? '9999';
    return at(a).localeCompare(at(b));
}

// Mutfaktaki sürenin ve geri alma düğmesinin kendiliğinden güncellenmesi için.
const TICK_MS = 5_000;
// Teslim bildirimindeki "Geri al" ne kadar ekranda kalır (sunucuda geri alma süresi 2 dk; sonrası listedeki düğmeden).
const UNDO_TOAST_MS = 20_000;

function methodWord(method: DoorPaymentMethod): string {
    return doorPaymentWord(method);
}

// Kurye ekranı: telefonda, tek elle ve güneş altında. Ekranda tek iş (sıradaki paket) büyük kartta; ana düğme hep
// aynı yerde, ekranın altında başparmağın altında. Kurye yalnızca kendisine atanmış siparişleri görür.
export default function CourierDashboardPage() {
    const [orders, setOrders] = useState<CourierOrder[]>([]);
    const [summary, setSummary] = useState<CourierDaySummary | null>(null);
    const [loading, setLoading] = useState(true);
    const [loadFailed, setLoadFailed] = useState(false);
    /** En az bir kez veri geldi mi: ilk yükleme hatası "sipariş yok" gibi görünmesin. */
    const [loadedOnce, setLoadedOnce] = useState(false);
    const [busyId, setBusyId] = useState<string | null>(null);
    const [deliverTarget, setDeliverTarget] = useState<CourierOrder | null>(null);
    const [bulkBusy, setBulkBusy] = useState(false);
    /** Kuryenin "Sonra" listesinden öne aldığı sipariş; yoksa sıra kendiliğinden. */
    const [focusId, setFocusId] = useState<string | null>(null);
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

    const dispatch = async (order: CourierOrder) => {
        setBusyId(order.id);
        try {
            await courierService.dispatch(order.id);
            toast.success(`PAKET #${order.number} yolda.`);
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Yola çıkış kaydedilemedi. Tekrar deneyin.'));
        } finally {
            setBusyId(null);
            load();
        }
    };

    const undoDeliver = async (order: CourierOrder) => {
        setBusyId(order.id);
        try {
            await courierService.undoDeliver(order.id);
            toast.success(`PAKET #${order.number} teslimi geri alındı, sipariş yeniden yolda.`);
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
            setDeliverTarget(null);
            setFocusId(null);
            // Yanlış düğmeye basıldıysa: bildirimde 20 sn "Geri al" durur; 2 dk dolana kadar listede de düğme var.
            toast.success(`PAKET #${order.number} teslim edildi · ${methodWord(method)} ${formatPrice(order.total)} ₺`, {
                duration: UNDO_TOAST_MS,
                action: { label: 'Geri al', onClick: () => { void undoDeliver(order); } },
            });
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Teslim kaydedilemedi. Tekrar deneyin.'));
        } finally {
            setBusyId(null);
            load();
        }
    };

    const active = orders.filter(o => o.status !== Status.Delivered).sort(byNextJob);
    const delivered = orders.filter(o => o.status === Status.Delivered);
    const ready = active.filter(o => o.canDispatch);
    const current = active.find(o => o.id === focusId) ?? active[0] ?? null;
    const later = current ? active.filter(o => o.id !== current.id) : [];

    const dispatchAll = async () => {
        setBulkBusy(true);
        try {
            const result = await courierService.dispatchMany(ready.map(o => o.id));
            const numbers = result.dispatchedNumbers.map(n => `#${n}`).join(', ');
            toast.success(`${result.dispatchedCount} paket yolda: ${numbers}.`);
            if (result.skippedCount > 0) {
                toast.warning(`${result.skippedCount} sipariş artık hazır değil ya da size atanmamış; listeye bakın.`);
            }
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Yola çıkış kaydedilemedi. Tekrar deneyin.'));
        } finally {
            setBulkBusy(false);
            setFocusId(null);
            load();
        }
    };

    const anyBusy = bulkBusy || busyId !== null;

    return (
        <div className="flex min-h-[calc(100dvh-4rem)] flex-col">
            <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-3 px-3 pt-3 pb-4 sm:px-4">
                {/* Üst satır: sıra bilgisi, üzerindeki nakit ve yenile */}
                <div className="flex items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 text-label font-semibold text-muted-foreground">
                        {active.length > 0 && <span className="size-1.5 rounded-full bg-rb-gold" aria-hidden="true" />}
                        {active.length > 0 ? `Sıradaki · 1 / ${active.length}` : 'Siparişlerim'}
                    </p>
                    <div className="flex items-center gap-2">
                        {/* Veri gelmeden "0 ₺" gösterilmez. */}
                        {summary && (
                            <span
                                className="inline-flex h-11 items-center gap-2 rounded-full bg-rb-green-bg px-3.5 text-label font-bold tabular-nums text-rb-green"
                                title="Kasaya teslim edeceğiniz nakit"
                            >
                                <RbBanknote className="size-4" aria-hidden="true" />
                                {formatPrice(summary.outstandingCash)} ₺ üzerimde
                            </span>
                        )}
                        <Button variant="secondary" size="icon-touch" onClick={load} aria-label="Yenile" className="rounded-full border-2">
                            <RefreshCw aria-hidden="true" />
                        </Button>
                    </div>
                </div>

                {loadFailed && loadedOnce && (
                    <InlineError
                        size="touch"
                        message="Siparişler yenilenemedi; gördüğünüz liste eski olabilir."
                        onRetry={load}
                    />
                )}

                {loading ? (
                    <div role="status" aria-label="Siparişler yükleniyor" className="flex flex-col gap-2">
                        <Skeleton className="h-80 rounded-xl" />
                        <Skeleton className="h-16 rounded-xl" />
                    </div>
                ) : loadFailed && !loadedOnce ? (
                    <PageError
                        size="touch"
                        title="Siparişler yüklenemedi"
                        message="İnternet bağlantınızı kontrol edip tekrar deneyin."
                        onRetry={load}
                    />
                ) : !current ? (
                    <EmptyState
                        icon={RbCourier}
                        title="Üzerinizde sipariş yok"
                        description="Kasiyer size paket sipariş atadığında burada görünür."
                    />
                ) : (
                    <>
                        <NextJobCard order={current} now={now} />

                        {later.length > 0 && (
                            <section aria-labelledby="courier-later-title" className="flex flex-col gap-2">
                                <h2 id="courier-later-title" className="pt-1 text-label font-semibold text-muted-foreground">Sonra</h2>
                                {later.map((order, index) => (
                                    <LaterRow
                                        key={order.id}
                                        order={order}
                                        position={index + 2}
                                        now={now}
                                        onFocus={() => setFocusId(order.id)}
                                    />
                                ))}
                            </section>
                        )}
                    </>
                )}

                {(delivered.length > 0 || (summary?.deliveredTodayCount ?? 0) > 0) && (
                    <section className="mt-3" aria-labelledby="courier-delivered-title">
                        <div className="mb-2 flex items-baseline justify-between gap-2">
                            <h2 id="courier-delivered-title" className="text-label font-semibold text-muted-foreground">
                                Bugün teslim ettiklerim · {summary?.deliveredTodayCount ?? delivered.length}
                            </h2>
                            {(summary?.outstandingCard ?? 0) > 0 && (
                                <span className="text-label font-semibold tabular-nums text-muted-foreground">Kart/IBAN {formatPrice(summary?.outstandingCard ?? 0)} ₺</span>
                            )}
                        </div>
                        {delivered.length > 0 && (
                            <ul className="divide-y divide-border rounded-xl border border-border bg-card">
                                {delivered.map(order => (
                                    <li key={order.id} className="flex min-h-14 items-center justify-between gap-3 px-4 py-2.5">
                                        <div className="min-w-0">
                                            <p className="truncate text-body font-bold text-foreground">#{order.number} · {order.zoneName}</p>
                                            <p className="text-label text-muted-foreground">
                                                <span className="tabular-nums">{timeOf(order.deliveredAt)}</span> · {doorPaymentLabel(order.collectedMethod)}
                                                {order.settledAt ? ' · kasaya teslim edildi' : ''}
                                            </p>
                                        </div>
                                        <div className="flex shrink-0 items-center gap-2">
                                            <span className="text-title font-bold tabular-nums text-foreground">{formatPrice(order.collectedAmount ?? order.total)} ₺</span>
                                            {canUndo(order, now) && (
                                                <Button
                                                    variant="secondary"
                                                    size="touch"
                                                    onClick={() => undoDeliver(order)}
                                                    loading={busyId === order.id}
                                                    className="border-2 border-foreground px-3"
                                                >
                                                    {busyId !== order.id && <Undo2 aria-hidden="true" />}
                                                    Geri al
                                                </Button>
                                            )}
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>
                )}
            </main>

            {current && (
                <ActionBar
                    order={current}
                    ready={ready}
                    now={now}
                    busy={anyBusy}
                    bulkBusy={bulkBusy}
                    onDispatchAll={dispatchAll}
                    onDispatchOne={() => dispatch(current)}
                    onDeliver={() => setDeliverTarget(current)}
                />
            )}

            {deliverTarget && (
                <DeliverSheet
                    order={deliverTarget}
                    busy={busyId === deliverTarget.id}
                    onClose={() => setDeliverTarget(null)}
                    onConfirm={method => deliver(deliverTarget, method)}
                />
            )}
        </div>
    );
}

// ── Sıradaki iş kartı ─────────────────────────────────────────────────────────────────────────

function StatusPill({ order, now }: { order: CourierOrder; now: number }) {
    if (order.canDeliver) {
        return (
            <Badge variant="info" size="lg">
                <RbCourier aria-hidden="true" />Yolda{order.dispatchedAt ? ` · ${timeOf(order.dispatchedAt)}` : ''}
            </Badge>
        );
    }
    if (order.canDispatch) {
        return (
            <Badge variant="success" size="lg">
                <Check aria-hidden="true" />Paket hazır
            </Badge>
        );
    }
    return (
        <Badge variant="warning" size="lg">
            <RbChefHat aria-hidden="true" />
            Mutfakta{order.acceptedAt ? ` · ${elapsedText(order.acceptedAt, now)}` : ''}
        </Badge>
    );
}

function NextJobCard({ order, now }: { order: CourierOrder; now: number }) {
    const cash = order.paymentPreference === DoorPayment.Nakit;
    // Müşteri IBAN'a havale yapar; kurye kapıda para almaz.
    const iban = order.paymentPreference === DoorPayment.Iban;
    const promise = promiseText(order, now);
    const late = (promiseMinutes(order, now) ?? 0) < 0;
    const itemCount = order.lines.reduce((sum, l) => sum + l.quantity, 0);
    const noteCount = order.lines.filter(l => l.note).length + (order.note ? 1 : 0);

    return (
        <Card padding="none" className="overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-4 pt-4">
                <span className="min-w-0 truncate text-label font-bold text-muted-foreground">#{order.number} · {order.customerName}</span>
                <StatusPill order={order} now={now} />
            </div>

            <div className="px-4 pt-3">
                <p className="text-display font-bold text-foreground">{order.zoneName}</p>
                <p className="mt-1 text-title font-normal text-foreground">{order.address}</p>
                {order.addressDirections && (
                    <p className="mt-2 rounded-xl bg-rb-amber-bg px-3 py-2 text-body font-semibold text-foreground">{order.addressDirections}</p>
                )}
            </div>

            <div className="grid grid-cols-2 gap-2 p-4">
                <Button asChild variant="secondary" size="touch" className="h-18 flex-col gap-1 border-2 border-foreground text-body font-bold">
                    <a href={directionsUrl(order.mapsQuery)} target="_blank" rel="noopener noreferrer">
                        <Navigation className="size-6" aria-hidden="true" />
                        Yol tarifi
                    </a>
                </Button>
                <Button asChild variant="secondary" size="touch" className="h-18 flex-col gap-1 border-2 border-foreground text-body font-bold">
                    <a href={telUrl(order.customerPhone)}>
                        <RbPhone className="size-6" aria-hidden="true" />
                        Ara
                    </a>
                </Button>
            </div>

            <div className={cn(
                'mx-4 mb-4 flex items-center justify-between gap-3 rounded-xl px-4 py-3',
                cash ? 'bg-rb-green-bg' : iban ? 'bg-rb-purple-bg' : 'bg-muted'
            )}>
                <div className="min-w-0">
                    <p className={cn('flex items-center gap-1.5 text-body font-bold', cash ? 'text-rb-green' : iban ? 'text-rb-purple' : 'text-foreground')}>
                        {cash ? <RbBanknote className="size-4" aria-hidden="true" /> : iban ? <RbBank className="size-4" aria-hidden="true" /> : <RbCreditCard className="size-4" aria-hidden="true" />}
                        {cash ? 'Kapıda nakit al' : iban ? 'IBAN (havale) · para almayın' : 'Kapıda kart (POS)'}
                    </p>
                    {promise && <p className={cn('text-label tabular-nums', late ? 'font-bold text-rb-red' : 'text-muted-foreground')}>{promise}</p>}
                </div>
                <p className="shrink-0 text-display font-bold tabular-nums text-foreground">{formatPrice(order.total)} ₺</p>
            </div>

            <details className="group border-t border-border">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between px-4 text-body font-semibold text-foreground outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
                    <span>{itemCount} ürün{noteCount > 0 ? ` · ${noteCount} not` : ''}</span>
                    <ChevronDown className="size-5 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <ul className="px-4 pb-3">
                    {order.lines.map((line, index) => (
                        <li key={index} className="py-1 text-body text-foreground">
                            <span className="font-bold tabular-nums">{line.quantity}×</span> {line.name}
                            {line.selections.length > 0 && <span className="text-muted-foreground"> ({line.selections.join(', ')})</span>}
                            {line.note && <span className="block pl-6 text-label font-semibold text-rb-orange">Not: {line.note}</span>}
                        </li>
                    ))}
                    {order.note && <li className="pt-1 text-body font-semibold text-rb-orange">Sipariş notu: {order.note}</li>}
                </ul>
            </details>
        </Card>
    );
}

function LaterRow({ order, position, now, onFocus }: { order: CourierOrder; position: number; now: number; onFocus: () => void }) {
    const state = order.canDeliver
        ? 'Yolda'
        : order.canDispatch
            ? 'Hazır'
            : `Mutfakta${order.acceptedAt ? ` · ${elapsedText(order.acceptedAt, now)}` : ''}`;
    return (
        <button
            type="button"
            onClick={onFocus}
            className={cn(cardVariants({ padding: 'none', interactive: true }), 'min-h-16 w-full flex-row items-center gap-3 px-4 py-3 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:bg-muted')}
            aria-label={`#${order.number} ${order.zoneName} siparişini öne al`}
        >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-label font-bold tabular-nums text-foreground">{position}</span>
            <span className="min-w-0 flex-1">
                <span className="block truncate text-body font-bold text-foreground">{order.zoneName} · #{order.number}</span>
                <span className="block truncate text-label text-muted-foreground">{doorPaymentLabel(order.paymentPreference)} · {state}</span>
            </span>
            <span className="shrink-0 text-title font-bold tabular-nums text-foreground">{formatPrice(order.total)} ₺</span>
        </button>
    );
}

// ── Alttaki tek eylem çubuğu ──────────────────────────────────────────────────────────────────

interface ActionBarProps {
    order: CourierOrder;
    ready: CourierOrder[];
    now: number;
    busy: boolean;
    bulkBusy: boolean;
    onDispatchAll: () => void;
    onDispatchOne: () => void;
    onDeliver: () => void;
}

// Ana düğme her zaman aynı yerde: sıradaki paket yoldaysa "Teslim ettim", hazırsa "Yola çıktım" (hazır paketlerin
// hepsiyle birlikte), mutfaktaysa bekleme durumu.
function ActionBar({ order, ready, now, busy, bulkBusy, onDispatchAll, onDispatchOne, onDeliver }: ActionBarProps) {
    const main = 'h-17 w-full gap-3 text-title font-bold';

    return (
        <footer className="sticky bottom-0 border-t border-border bg-card px-3 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-sm sm:px-4">
            <div className="mx-auto w-full max-w-xl">
                {order.canDeliver ? (
                    <>
                        <Button variant="success" size="touch-lg" onClick={onDeliver} disabled={busy} className={main}>
                            <Check className="size-7" aria-hidden="true" />
                            Teslim ettim · #{order.number}
                        </Button>
                        <p className="mt-2 text-center text-xs font-semibold text-muted-foreground">Ödemeyi bir sonraki ekranda seçersiniz.</p>
                    </>
                ) : order.canDispatch ? (
                    <>
                        <Button variant="primary" size="touch-lg" onClick={ready.length > 1 ? onDispatchAll : onDispatchOne} disabled={busy} className={main}>
                            <RbCourier className="size-7" aria-hidden="true" />
                            {bulkBusy || busy ? 'Kaydediliyor…' : ready.length > 1 ? `Hepsiyle yola çık (${ready.length})` : 'Yola çıktım'}
                        </Button>
                        <p className="mt-2 text-center text-xs font-semibold text-muted-foreground">
                            {ready.length > 1
                                ? <>Hazır paketlerin hepsi birlikte yola çıkar: {ready.map(o => `#${o.number}`).join(', ')}</>
                                : `#${order.number} yola çıkar`}
                        </p>
                        {ready.length > 1 && (
                            <Button variant="link" onClick={onDispatchOne} disabled={busy}
                                className="mx-auto mt-1 flex min-h-11 px-3 text-body font-semibold">
                                Yalnızca #{order.number} ile çık
                            </Button>
                        )}
                    </>
                ) : (
                    <div className="flex min-h-17 flex-col items-center justify-center rounded-xl bg-muted px-3 py-2 text-center text-foreground">
                        <p className="flex items-center gap-2 text-title font-bold">
                            <RbChefHat className="size-5 shrink-0" aria-hidden="true" />
                            {order.acceptedAt ? `Mutfakta · ${elapsedText(order.acceptedAt, now)}` : 'Mutfakta hazırlanıyor'}
                        </p>
                        <p className="text-label font-semibold text-muted-foreground">
                            {order.estimatedDeliveryAt ? `Söz verilen teslim ${timeOf(order.estimatedDeliveryAt)} · ` : ''}
                            hazır olunca yola çıkabilirsiniz
                        </p>
                    </div>
                )}
            </div>
        </footer>
    );
}

// ── Teslim: ödeme türü ve para üstü ───────────────────────────────────────────────────────────

/** Müşterinin verebileceği yuvarlak tutarlar: tutarın üstündeki ilk 50'lik, 100'lük, 500'lük ve 1000'lik. */
function cashGivenOptions(total: number): number[] {
    const values = [50, 100, 500, 1000]
        .map(step => Math.ceil(total / step) * step)
        .filter(v => v > total);
    return [...new Set(values)].slice(0, 3);
}

interface DeliverSheetProps {
    order: CourierOrder;
    busy: boolean;
    onClose: () => void;
    onConfirm: (method: DoorPaymentMethod) => void;
}

// Teslim penceresi (alttan açılır): ödeme türü müşterinin tercihiyle seçili gelir, kurye kapıda değişeni seçebilir.
// Nakitte "Müşteri ne verdi?" ile para üstü hesaplanır (yalnızca kuryeye yardım; sunucuya gitmez). Tercihten farklı
// ödeme türü seçilirse ayrıca uyarılır. Kayıttan sonra 2 dk içinde "Geri al" çıkar.
function DeliverSheet({ order, busy, onClose, onConfirm }: DeliverSheetProps) {
    const [method, setMethod] = useState<DoorPaymentMethod>(order.paymentPreference);
    /** Müşterinin verdiği nakit; null: seçilmedi, "Tam" = tutar. */
    const [given, setGiven] = useState<number | null>(null);
    const [custom, setCustom] = useState('');
    const cash = method === DoorPayment.Nakit;
    const options = cashGivenOptions(order.total);
    const customValue = parseAmount(custom);
    const paid = customValue ?? given;
    const change = paid !== null ? Math.round((paid - order.total) * 100) / 100 : null;
    const differs = method !== order.paymentPreference;
    // Kurye bir şey seçtiyse dışarı dokunma / geri tuşu pencereyi kapatmaz; yalnız Kapat ve Vazgeç kapatır.
    const dirty = differs || given !== null || custom.trim() !== '';
    // IBAN yalnızca müşteri IBAN'ı seçtiyse kaydedilebilir (sunucu da öyle ister).
    const options3 = order.paymentPreference === DoorPayment.Iban;
    const methodOptions = [
        [DoorPayment.Nakit, 'Nakit', RbBanknote],
        [DoorPayment.Kart, 'Kart', RbCreditCard],
        ...(options3 ? [[DoorPayment.Iban, 'IBAN', RbBank] as const] : []),
    ] as const;

    const chip = (value: number, label: string) => (
        <Chip
            key={label}
            size="touch"
            selected={custom.trim() === '' && given === value}
            onClick={() => { setGiven(value); setCustom(''); }}
            className="w-full px-2 font-bold tabular-nums"
        >
            {label}
        </Chip>
    );

    return (
        <Modal onClose={onClose} closeOnOverlay={!busy} dirty={dirty} overlayClassName="z-80 items-end sm:items-center sm:p-3">
            {/* Telefonda alttan açılan sayfa: ekranın altına yapışık, yalnız üst köşeler yuvarlak. */}
            <ModalPanel size="md" className="mx-0 mb-0 max-h-[92dvh] rounded-b-none sm:mx-4 sm:mb-4 sm:rounded-2xl">
                <div className="mx-auto mt-3 h-1.5 w-10 shrink-0 rounded-full bg-border sm:hidden" aria-hidden="true" />
                <ModalHeader
                    title={`#${order.number} teslim`}
                    description={`Tercih: ${methodWord(order.paymentPreference)}`}
                    onClose={onClose}
                    closeDisabled={busy}
                    className="px-4 pt-3 sm:pt-5"
                />
                <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-3 pb-1">
                    <p className="text-hero font-bold tabular-nums text-foreground">{formatPrice(order.total)} ₺</p>

                    <SegmentedControl
                        label="Ödeme türü"
                        size="touch"
                        value={method}
                        onChange={setMethod}
                        className={cn('mt-3 grid gap-2', options3 ? 'grid-cols-3' : 'grid-cols-2')}
                        options={methodOptions.map(([value, label, Icon]) => ({
                            value,
                            label: <><Icon aria-hidden="true" />{label}</>,
                            disabled: busy,
                        }))}
                    />

                    {differs && (
                        <p role="alert" className="mt-3 flex items-start gap-2 rounded-xl bg-rb-amber-bg px-4 py-3 text-body font-semibold text-foreground">
                            <AlertTriangle className="mt-0.5 size-5 shrink-0 text-rb-amber" aria-hidden="true" />
                            Müşteri {order.paymentPreference === DoorPayment.Iban ? 'IBAN ile ödeyeceğini' : `kapıda ${methodWord(order.paymentPreference)}`} demişti. {doorPaymentLabel(method)} olarak kaydedilecek.
                        </p>
                    )}

                    {method === DoorPayment.Iban && (
                        <p className="mt-3 rounded-xl bg-rb-purple-bg px-4 py-3 text-body font-semibold text-foreground">
                            Müşteri havale/EFT ile öder; kapıda para almayın. Paranın hesaba geçtiğini kasa kontrol eder.
                        </p>
                    )}

                    {cash && (
                        <>
                            <FieldGroup legend="Müşteri ne verdi?" className="mt-4">
                                <div className="grid grid-cols-4 gap-2">
                                    {chip(order.total, 'Tam')}
                                    {options.map(v => chip(v, `${formatPrice(v)} ₺`))}
                                </div>
                                <Input
                                    size="touch"
                                    type="text"
                                    inputMode="decimal"
                                    value={custom}
                                    onChange={e => setCustom(e.target.value)}
                                    placeholder="Başka tutar"
                                    aria-label="Müşterinin verdiği tutar"
                                    className="mt-2 tabular-nums"
                                />
                            </FieldGroup>
                            {change !== null && (
                                change >= 0 ? (
                                    <div className="mt-3 flex items-center justify-between rounded-xl bg-rb-amber-bg px-4 py-3">
                                        <span className="text-body font-semibold text-foreground">{change === 0 ? 'Para üstü yok' : 'Para üstü verin'}</span>
                                        <span className="text-heading font-bold tabular-nums text-foreground">{formatPrice(change)} ₺</span>
                                    </div>
                                ) : (
                                    <div className="mt-3 flex items-center justify-between rounded-xl bg-rb-red-bg px-4 py-3">
                                        <span className="text-body font-semibold text-rb-red">Eksik ödeme</span>
                                        <span className="text-heading font-bold tabular-nums text-rb-red">{formatPrice(-change)} ₺</span>
                                    </div>
                                )
                            )}
                        </>
                    )}
                </div>

                <div className="shrink-0 border-t border-border bg-card px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
                    <Button
                        variant="success"
                        size="touch-lg"
                        onClick={() => onConfirm(method)}
                        loading={busy}
                        className="h-16 w-full text-title font-bold"
                    >
                        {busy ? 'Kaydediliyor…' : `Teslim ettim · ${methodWord(method)} ${formatPrice(order.total)} ₺`}
                    </Button>
                    <div className="mt-2 flex items-center justify-between gap-3">
                        <p className="text-xs text-muted-foreground">Yanlış seçerseniz 2 dk içinde “Geri al” çıkar.</p>
                        <Button variant="ghost" size="touch" onClick={onClose} disabled={busy} className="shrink-0 px-3 text-muted-foreground">
                            Vazgeç
                        </Button>
                    </div>
                </div>
            </ModalPanel>
        </Modal>
    );
}

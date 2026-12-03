import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Check, CheckCircle2, ChevronDown } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getSession } from '@/lib/auth';
import { RbBank, RbBanknote, RbClock, RbCreditCard } from '@/components/icons';
import { courierCashService } from '@/features/courier/api/courierService';
import { DoorPayment, doorPaymentWord, type CourierCashSummary, type CourierHandoverHistory } from '@/features/courier/types';
import { useActiveShift } from '@/features/cashier/context/activeShiftStore';
import { shiftService } from '@/features/cashier/api/shiftService';
import type { OpenRegister, ShiftStartCandidate } from '@/features/cashier/types';
import StartShiftModal from '@/pages/admin/components/StartShiftModal';
import { subscribeOnlineOrders } from '@/features/delivery/onlineOrdersHub';
import { getApiErrorMessage } from '@/lib/apiError';
import { formatAmount, formatDateTime, formatElapsed, formatTime, parseAmount } from '@/lib/format';
import { useLoader } from '@/lib/useLoader';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/input';
import { InlineError, PageError } from '@/components/ui/page-state';
import { Skeleton } from '@/components/ui/skeleton';

function timeOf(iso?: string | null): string {
    return iso ? formatTime(iso) : '';
}

function dateTimeOf(iso?: string | null): string {
    return iso ? formatDateTime(iso) : '';
}

function initialsOf(name: string): string {
    return name.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]?.toLocaleUpperCase('tr-TR')).join('') || '?';
}

function isToday(iso: string): boolean {
    const d = new Date(iso);
    const t = new Date();
    return d.getFullYear() === t.getFullYear() && d.getMonth() === t.getMonth() && d.getDate() === t.getDate();
}

/** Sayım farkı: eksi kırmızı (eksik), artı sarı (fazla), sıfır yeşil. */
function differenceText(diff: number): string {
    if (diff === 0) return 'Fark yok';
    return diff < 0 ? `${formatAmount(Math.abs(diff))} ₺ eksik` : `${formatAmount(diff)} ₺ fazla`;
}

function differenceClass(diff: number): string {
    return diff < 0 ? 'text-rb-red' : diff > 0 ? 'text-rb-amber' : 'text-rb-green';
}

/** Kuryenin şu anki durumu: "2 yolda" / "boşta" / "1 bekliyor". */
function loadText(c: CourierCashSummary): string {
    if (c.onTheWayCount > 0) return `${c.onTheWayCount} yolda`;
    if (c.openOrderCount === 0) return 'boşta';
    return `${c.openOrderCount} sipariş bekliyor`;
}

// Kurye kasası (kurye defteri): bütün kuryeler tek ekranda; her satır kuryenin kapıda tahsil edip kasaya teslim etmediği
// tutarı gösterir, açılınca siparişler, sayım ve "Teslim al" yerinde yapılır (modal yok). Önceki günden kalan para
// kırmızıyla en üstte. Teslim alınan siparişler kasiyerin açık vardiyasındaki kasaya yazılır; yönetici/sahip açık günü olan
// kasalardan birini seçer. Canlı olayları online sipariş panosu ve uyarılarla aynı bağlantıdan dinler.
/** initialCourierId: panodaki kurye kutusundan açılınca o kurye açık gelir. */
export default function CourierCashPanel({ initialCourierId }: { initialCourierId?: string } = {}) {
    const { shift } = useActiveShift();
    const [couriers, setCouriers] = useState<CourierCashSummary[]>([]);
    const [history, setHistory] = useState<CourierHandoverHistory[]>([]);
    /** undefined: kendiliğinden (tek kurye varsa açık); null: hepsi kapalı. */
    const [expandedId, setExpandedId] = useState<string | null | undefined>(initialCourierId);
    const [historyOpen, setHistoryOpen] = useState(false);
    const [now, setNow] = useState(() => Date.now());

    // Kuryeler ve teslim geçmişi birlikte: yükleniyor / hata + Tekrar dene / veri ayrı. Yenileme hatasında liste kalır.
    const loader = useLoader(async () => {
        const [list, handovers] = await Promise.all([courierCashService.getCouriers(), courierCashService.getHandovers()]);
        setCouriers(list);
        setHistory(handovers);
    });
    const { reload } = loader;

    useEffect(() => {
        const refresh = () => { void reload(); };
        // Kurye teslim edince ya da başka bir kasiyer teslim alınca liste değişir.
        const unsubscribe = subscribeOnlineOrders(refresh);
        window.addEventListener('focus', refresh);
        const timer = window.setInterval(() => setNow(Date.now()), 60_000);
        return () => {
            unsubscribe();
            window.removeEventListener('focus', refresh);
            window.clearInterval(timer);
        };
    }, [reload]);

    // Önceki günden kalanlar önce, sonra en eski tahsilat.
    const pending = useMemo(() => couriers
        .filter(c => c.outstandingOrders.length > 0 || c.openOrderCount > 0)
        .sort((a, b) => {
            const prev = Number(b.previousDayOrderCount > 0) - Number(a.previousDayOrderCount > 0);
            if (prev !== 0) return prev;
            const at = a.oldestCollectedAt ?? '9999';
            const bt = b.oldestCollectedAt ?? '9999';
            return at.localeCompare(bt) || a.fullName.localeCompare(b.fullName, 'tr');
        }), [couriers]);

    const totals = useMemo(() => pending.reduce(
        (sum, c) => ({ cash: sum.cash + c.outstandingCash, card: sum.card + c.outstandingCard }),
        { cash: 0, card: 0 },
    ), [pending]);

    const today = useMemo(() => {
        const items = history.filter(h => isToday(h.settledAt));
        return {
            orders: items.reduce((s, h) => s + h.orderCount, 0),
            amount: items.reduce((s, h) => s + (h.countedCash ?? h.expectedCash) + h.cardAmount, 0),
        };
    }, [history]);

    if (loader.status === 'loading') {
        return (
            <div role="status" aria-label="Yükleniyor" className="mb-6 flex max-w-3xl flex-col gap-3">
                <Skeleton className="h-12 rounded-xl" />
                <Skeleton className="h-16 rounded-xl" />
                <Skeleton className="h-16 rounded-xl" />
            </div>
        );
    }

    if (loader.status === 'error') {
        return (
            <PageError size="touch"
                title="Kurye kasası yüklenemedi"
                message={getApiErrorMessage(loader.error, 'Bağlantınızı kontrol edip tekrar deneyin.')}
                onRetry={() => void reload()}
                className="mb-6 max-w-3xl"
            />
        );
    }

    if (couriers.length === 0) {
        return <p className="mb-6 text-body text-muted-foreground">Şubede kurye yok. Çalışanlar sayfasından Kurye rolüyle ekleyebilirsiniz.</p>;
    }

    const autoId = pending.length === 1 && pending[0].outstandingOrders.length > 0 ? pending[0].userId : null;
    const openId = expandedId === undefined ? autoId : expandedId;

    return (
        <section aria-labelledby="courier-cash-title" className="mb-6 flex max-w-3xl flex-col gap-3">
            <h2 id="courier-cash-title" className="sr-only">Kurye kasası</h2>

            {loader.error != null && <InlineError size="touch" onRetry={() => void reload()} retrying={loader.refreshing} />}

            {/* Kuryelerde toplam */}
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl bg-sidebar px-4 py-3 text-sidebar-foreground">
                <span className="text-body">Kuryelerde toplam</span>
                <span className="flex gap-4 text-body">
                    <b className="tabular-nums text-rb-green">{formatAmount(totals.cash)} ₺ nakit</b>
                    <b className="tabular-nums">{formatAmount(totals.card)} ₺ kart</b>
                </span>
            </div>

            {pending.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-body text-muted-foreground">
                    Kuryelerde teslim alınacak tahsilat yok.
                </p>
            ) : (
                <ul className="flex flex-col gap-3">
                    {pending.map(courier => (
                        <li key={courier.userId}>
                            <CourierRow
                                courier={courier}
                                now={now}
                                open={openId === courier.userId}
                                onToggle={() => setExpandedId(openId === courier.userId ? null : courier.userId)}
                                cashRegisterId={shift?.cashRegisterId ?? null}
                                cashRegisterName={shift?.cashRegisterName ?? ''}
                                onDone={() => { setExpandedId(null); void reload(); }}
                            />
                        </li>
                    ))}
                </ul>
            )}

            <div className="flex min-h-12 items-center gap-3 rounded-xl border border-dashed border-border px-4 py-2 text-label text-muted-foreground">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="flex-1">
                    Bugün teslim alınanlar: {today.orders} sipariş · <span className="tabular-nums">{formatAmount(today.amount)} ₺</span>
                </span>
                {history.length > 0 && (
                    <Button
                        variant="ghost"
                        onClick={() => setHistoryOpen(v => !v)}
                        aria-expanded={historyOpen}
                        className="h-11 px-2 font-semibold text-foreground"
                    >
                        Teslim geçmişi
                        <ChevronDown className={cn('transition-transform', historyOpen && 'rotate-180')} aria-hidden="true" />
                    </Button>
                )}
            </div>

            {historyOpen && <HandoverHistory items={history} />}
        </section>
    );
}

interface CourierRowProps {
    courier: CourierCashSummary;
    now: number;
    open: boolean;
    onToggle: () => void;
    /**
     * Kasiyerin açık vardiyasının kasası: ödeme kuralı gereği yalnızca kendi gününe alınır. null (yönetici/sahip):
     * açık günü olan kasalardan biri seçilir.
     */
    cashRegisterId: string | null;
    cashRegisterName: string;
    onDone: () => void;
}

// Defterde bir kurye: özet satırı; açılınca yerinde teslim alma.
function CourierRow({ courier, now, open, onToggle, cashRegisterId, cashRegisterName, onDone }: CourierRowProps) {
    const hasOrders = courier.outstandingOrders.length > 0;
    const previous = courier.previousDayOrderCount > 0;
    const sub = [
        `${courier.outstandingOrders.length} teslim`,
        loadText(courier),
        courier.oldestCollectedAt ? `ilk tahsilat ${timeOf(courier.oldestCollectedAt)} (${formatElapsed(courier.oldestCollectedAt, now)})` : null,
    ].filter(Boolean).join(' · ');

    const summary = (
        <>
            <span className={cn(
                'flex size-11 shrink-0 items-center justify-center rounded-full text-label font-bold',
                hasOrders ? 'bg-rb-gold/30 text-foreground' : 'bg-muted text-muted-foreground',
            )} aria-hidden="true">
                {initialsOf(courier.fullName)}
            </span>
            <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-foreground">{courier.fullName}</span>
                {previous ? (
                    <span className="block text-label font-semibold text-rb-red">
                        Dünden kalan{courier.previousDayCash > 0 ? ` ${formatAmount(courier.previousDayCash)} ₺` : ''} · {courier.previousDayOrderCount} sipariş
                    </span>
                ) : null}
                <span className="block truncate text-xs text-muted-foreground">{sub}</span>
            </span>
            <span className="flex shrink-0 flex-col items-end">
                <b className="font-serif text-title tabular-nums text-foreground">{formatAmount(courier.outstandingCash)} ₺</b>
                {courier.outstandingCard > 0 && (
                    <span className="text-xs font-semibold tabular-nums text-muted-foreground">+ {formatAmount(courier.outstandingCard)} ₺ kart</span>
                )}
            </span>
        </>
    );

    return (
        <div className={cn(
            'overflow-hidden rounded-xl border bg-card',
            previous ? 'border-rb-red/40 bg-rb-red-bg' : open ? 'border-muted-foreground/40' : 'border-border',
        )}>
            {hasOrders ? (
                <button
                    type="button"
                    onClick={onToggle}
                    aria-expanded={open}
                    className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/50"
                >
                    {summary}
                    <ChevronDown className={cn('h-5 w-5 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')} aria-hidden="true" />
                </button>
            ) : (
                // Üzerinde sipariş var ama henüz tahsilat yok: teslim alınacak bir şey yok.
                <div className="flex min-h-16 items-center gap-3 px-4 py-3 opacity-80">
                    {summary}
                    <span className="w-5 shrink-0" aria-hidden="true" />
                </div>
            )}

            {open && hasOrders && (
                <HandoverForm
                    key={courier.userId}
                    courier={courier}
                    cashRegisterId={cashRegisterId}
                    cashRegisterName={cashRegisterName}
                    onDone={onDone}
                />
            )}
        </div>
    );
}

interface HandoverFormProps {
    courier: CourierCashSummary;
    cashRegisterId: string | null;
    cashRegisterName: string;
    onDone: () => void;
}

function HandoverForm({ courier, cashRegisterId: ownRegisterId, cashRegisterName: ownRegisterName, onDone }: HandoverFormProps) {
    const pickRegister = ownRegisterId === null;
    const [openRegisters, setOpenRegisters] = useState<OpenRegister[] | null>(null);
    const [pickedRegisterId, setPickedRegisterId] = useState<string>('');

    const loadOpenRegisters = useCallback(() => {
        shiftService.getOpenRegisters()
            .then(list => {
                setOpenRegisters(list);
                setPickedRegisterId(current => (list.some(r => r.cashRegisterId === current) ? current : list[0]?.cashRegisterId ?? ''));
            })
            .catch(() => setOpenRegisters([]));
    }, []);

    useEffect(() => {
        if (pickRegister) loadOpenRegisters();
    }, [pickRegister, loadOpenRegisters]);

    const cashRegisterId = pickRegister ? (pickedRegisterId || null) : ownRegisterId;
    const orders = courier.outstandingOrders;
    const [selected, setSelected] = useState<Set<string>>(() => new Set(orders.map(o => o.deliveryOrderId)));
    const [submitting, setSubmitting] = useState(false);
    // Kuryeden alınan nakdin sayımı: beklenenle farkı teslim kaydına yazılır (teslimi durdurmaz).
    const [counted, setCounted] = useState('');

    // Listede artık olmayan (başka kasada teslim alınmış) siparişler seçimden düşer.
    const selectedIds = useMemo(
        () => orders.filter(o => selected.has(o.deliveryOrderId)).map(o => o.deliveryOrderId),
        [orders, selected],
    );
    const totals = useMemo(() => {
        // IBAN (havale) ayrı sayılır: kuryede para yok, banka hesabından kontrol edilir.
        let cash = 0, card = 0, iban = 0;
        for (const o of orders) {
            if (!selected.has(o.deliveryOrderId)) continue;
            if (o.collectedMethod === DoorPayment.Nakit) cash += o.collectedAmount;
            else if (o.collectedMethod === DoorPayment.Iban) iban += o.collectedAmount;
            else card += o.collectedAmount;
        }
        return { cash, card, iban };
    }, [orders, selected]);
    const cashCount = orders.filter(o => selected.has(o.deliveryOrderId) && o.collectedMethod === DoorPayment.Nakit).length;

    const toggle = (id: string) => setSelected(prev => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
    });

    const allSelected = selectedIds.length === orders.length;
    const hasCash = totals.cash > 0;
    const countedValue = parseAmount(counted);
    const countedValid = countedValue !== null;
    const difference = countedValid ? Math.round((countedValue - totals.cash) * 100) / 100 : null;

    const confirm = async () => {
        if (!cashRegisterId) {
            toast.error(pickRegister ? 'Teslim almak için açık günü olan bir kasa seçin.' : 'Teslim almak için açık bir vardiyanız olmalı.');
            return;
        }
        if (selectedIds.length === 0) return;
        if (hasCash && !countedValid) {
            toast.error('Kuryeden aldığınız nakdi sayıp tutarı yazın.');
            return;
        }
        setSubmitting(true);
        try {
            const result = await courierCashService.handover(courier.userId, cashRegisterId, selectedIds, hasCash ? countedValue : null);
            const parts = [
                result.cashAmount > 0 ? `nakit ${formatAmount(result.cashAmount)} ₺` : null,
                result.cardAmount > 0 ? `${totals.iban > 0 ? 'kart/IBAN' : 'kart'} ${formatAmount(result.cardAmount)} ₺` : null,
            ].filter(Boolean).join(', ');
            const diffNote = result.cashDifference ? ` Sayım farkı: ${differenceText(result.cashDifference)}.` : '';
            const message = `${courier.fullName}: ${result.settledCount} sipariş teslim alındı${parts ? ` (${parts})` : ''}.${diffNote}`;
            if (result.cashDifference) toast.warning(message);
            else toast.success(message);
            onDone();
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Teslim alınamadı. Listeyi yenileyip tekrar deneyin.'));
        } finally {
            setSubmitting(false);
        }
    };

    const buttonLabel = submitting
        ? 'Teslim alınıyor…'
        : [
            totals.cash > 0 ? `${formatAmount(countedValid && hasCash ? countedValue : totals.cash)} ₺ nakit` : null,
            totals.card > 0 ? `${formatAmount(totals.card)} ₺ kart` : null,
            totals.iban > 0 ? `${formatAmount(totals.iban)} ₺ IBAN` : null,
        ].filter(Boolean).join(' + ') + ' teslim al' + (difference ? ' · fark kaydedilir' : '');

    return (
        <div className="flex flex-col gap-4 border-t border-border bg-card px-4 py-4">
            {/* Kasa */}
            <div className="flex flex-wrap items-center justify-between gap-2">
                {pickRegister ? (
                    openRegisters === null ? (
                        <Skeleton className="h-11 w-48 rounded-lg" />
                    ) : openRegisters.length === 0 ? (
                        <NoOpenDay onStarted={loadOpenRegisters} />
                    ) : (
                        <label className="flex w-full flex-col gap-1 text-label font-semibold text-muted-foreground sm:w-auto">
                            Hangi kasaya alınsın
                            <NativeSelect
                                size="touch"
                                value={pickedRegisterId}
                                onChange={e => setPickedRegisterId(e.target.value)}
                                disabled={submitting}
                                className="font-normal"
                            >
                                {openRegisters.map(r => (
                                    <option key={r.cashRegisterId} value={r.cashRegisterId}>
                                        {r.cashRegisterName}{r.shiftOwnerName ? ` · ${r.shiftOwnerName}` : ''}
                                    </option>
                                ))}
                            </NativeSelect>
                        </label>
                    )
                ) : (
                    cashRegisterId ? (
                        <span className="rounded-full bg-muted px-3 py-1.5 text-label font-semibold text-foreground">
                            {ownRegisterName || 'Kasa'}
                        </span>
                    ) : (
                        <NoOpenDay />
                    )
                )}
                <Button
                    variant="ghost"
                    onClick={() => setSelected(allSelected ? new Set() : new Set(orders.map(o => o.deliveryOrderId)))}
                    className="h-11 px-3 font-semibold text-rb-gold hover:text-rb-gold"
                >
                    {allSelected ? 'Seçimi kaldır' : 'Tümünü seç'}
                </Button>
            </div>

            {/* Siparişler */}
            <ul className="divide-y divide-border rounded-xl border border-border">
                {orders.map(order => {
                    const checked = selected.has(order.deliveryOrderId);
                    return (
                        <li key={order.deliveryOrderId}>
                            <button
                                type="button"
                                role="checkbox"
                                aria-checked={checked}
                                onClick={() => toggle(order.deliveryOrderId)}
                                disabled={submitting}
                                className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/50"
                            >
                                <span className={cn(
                                    'flex size-6 shrink-0 items-center justify-center rounded-md border',
                                    checked ? 'border-selected bg-selected text-selected-foreground' : 'border-border',
                                )}>
                                    {checked && <Check className="h-4 w-4" aria-hidden="true" />}
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-body font-semibold text-foreground">
                                        #{order.number}{order.zoneName ? ` ${order.zoneName}` : ''} · {doorPaymentWord(order.collectedMethod)}
                                    </span>
                                    <span className="block truncate text-xs text-muted-foreground">
                                        {[
                                            order.customerName,
                                            order.isFromPreviousDay ? dateTimeOf(order.collectedAt ?? order.deliveredAt) : timeOf(order.deliveredAt),
                                        ].filter(Boolean).join(' · ')}
                                    </span>
                                    {order.isFromPreviousDay && (
                                        <Badge variant="danger" className="mt-0.5">
                                            <RbClock aria-hidden="true" />Önceki gün
                                        </Badge>
                                    )}
                                </span>
                                <span className="flex shrink-0 items-center gap-1.5">
                                    {order.collectedMethod === DoorPayment.Nakit
                                        ? <RbBanknote className="h-4 w-4 text-rb-green" aria-hidden="true" />
                                        : order.collectedMethod === DoorPayment.Iban
                                            ? <RbBank className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                                            : <RbCreditCard className="h-4 w-4 text-muted-foreground" aria-hidden="true" />}
                                    <span className="font-serif text-body font-bold tabular-nums text-foreground">{formatAmount(order.collectedAmount)} ₺</span>
                                </span>
                            </button>
                        </li>
                    );
                })}
            </ul>

            {/* Beklenen / sayılan / fark */}
            {hasCash ? (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <div className="rounded-xl border border-border bg-card p-3">
                        <p className="text-xs font-semibold text-muted-foreground">Beklenen nakit</p>
                        <p className="font-serif text-heading font-bold tabular-nums text-foreground">{formatAmount(totals.cash)} ₺</p>
                        <p className="text-xs text-muted-foreground">{cashCount} sipariş</p>
                    </div>
                    <label className={cn(
                        'flex flex-col rounded-xl bg-field p-3 focus-within:ring-3 focus-within:ring-ring/30',
                        counted.trim() ? 'border-2 border-foreground' : 'border border-input focus-within:border-ring',
                    )}>
                        <span className="text-xs font-semibold text-muted-foreground">Sayılan nakit</span>
                        <span className="flex items-baseline gap-0.5 font-serif text-heading font-bold text-foreground">
                            ₺
                            <input
                                type="text"
                                inputMode="decimal"
                                autoComplete="off"
                                value={counted}
                                onChange={e => setCounted(e.target.value.replace(/[^\d.,\s]/g, ''))}
                                disabled={submitting}
                                placeholder="0"
                                aria-label="Sayılan nakit (kuryeden alınan)"
                                className="min-w-0 flex-1 bg-transparent tabular-nums outline-none placeholder:text-muted-foreground/50"
                            />
                        </span>
                        <span className="text-xs text-muted-foreground">Kuryeden aldığınızı sayıp yazın</span>
                    </label>
                    <div className={cn(
                        'rounded-xl p-3',
                        difference === null ? 'border border-dashed border-border'
                            : difference < 0 ? 'bg-rb-red-bg' : difference > 0 ? 'bg-rb-amber-bg' : 'bg-rb-green-bg',
                    )}>
                        <p className={cn('text-xs font-semibold', difference === null ? 'text-muted-foreground' : differenceClass(difference))}>Fark</p>
                        <p className={cn('font-serif text-heading font-bold tabular-nums', difference === null ? 'text-muted-foreground' : differenceClass(difference))}>
                            {difference === null ? '—' : difference === 0 ? '0 ₺' : `${difference < 0 ? '−' : '+'}${formatAmount(Math.abs(difference))} ₺`}
                        </p>
                        <p className={cn('text-xs', difference === null ? 'text-muted-foreground' : differenceClass(difference))}>
                            {difference === null ? 'Sayım bekleniyor' : difference === 0 ? 'Fark yok' : `${differenceText(difference)} · kayda yazılır`}
                        </p>
                    </div>
                </div>
            ) : totals.card > 0 ? (
                <p className="rounded-xl bg-muted px-3 py-2 text-body text-foreground">
                    Yalnızca kart: {formatAmount(totals.card)} ₺. POS slipleriyle karşılaştırın.
                </p>
            ) : null}
            {totals.iban > 0 && (
                <p className="rounded-xl bg-muted px-3 py-2 text-body text-foreground">
                    IBAN (havale): {formatAmount(totals.iban)} ₺. Kuryede para yok; paranın banka hesabına geçtiğini kontrol edin.
                </p>
            )}

            <Button
                variant="primary"
                size="touch-lg"
                onClick={() => void confirm()}
                loading={submitting}
                disabled={selectedIds.length === 0 || !cashRegisterId || (hasCash && !countedValid)}
                className="h-auto min-h-14 w-full py-3 text-body whitespace-normal tabular-nums"
            >
                {!cashRegisterId && !submitting
                    ? 'Teslim almak için önce gün başlatın'
                    : selectedIds.length === 0 && !submitting ? 'Teslim alınacak siparişi seçin' : buttonLabel}
            </Button>
        </div>
    );
}

// Açık gün yoksa teslim alınamaz (para bir kasanın açık gününe yazılır). Yönetici/sahip günü burada başlatır: gün açılmamış
// kasalar yüklenir, birden çoksa seçilir, StartShiftModal açılır; gün başlayınca açık kasalar yeniden yüklenir. Kasiyer kendi
// kasa ekranında günü başlatır.
function NoOpenDay({ onStarted }: { onStarted?: () => void }) {
    const role = getSession()?.role;
    if ((role === 'Owner' || role === 'Admin') && onStarted) return <StartDayHere onStarted={onStarted} />;
    return (
        <p className="w-full rounded-xl border border-rb-amber/40 bg-rb-amber-bg px-3 py-2.5 text-body font-semibold text-foreground">
            Açık vardiyanız yok. Kasa ekranından günü başlatın.
        </p>
    );
}

function StartDayHere({ onStarted }: { onStarted: () => void }) {
    const [candidates, setCandidates] = useState<ShiftStartCandidate[] | null>(null);
    const [pickedId, setPickedId] = useState('');
    const [startTarget, setStartTarget] = useState<ShiftStartCandidate | null>(null);

    const candidatesLoad = useLoader(async () => {
        const free = (await shiftService.getStartCandidates()).filter(c => !c.hasOpenShift);
        setCandidates(free);
        setPickedId(current => (free.some(c => c.cashRegisterId === current) ? current : free[0]?.cashRegisterId ?? ''));
    });

    const picked = candidates?.find(c => c.cashRegisterId === pickedId) ?? null;

    return (
        <div className="flex w-full flex-col gap-3 rounded-xl border border-rb-amber/40 bg-rb-amber-bg px-3 py-3 text-body text-foreground">
            <p className="font-semibold">Açık gün yok. Kuryeden para almak için önce bir kasada gün başlatın.</p>
            {candidatesLoad.status === 'error' ? (
                <InlineError size="touch" message="Kasalar alınamadı." onRetry={() => void candidatesLoad.reload()} retrying={candidatesLoad.refreshing} />
            ) : candidates === null ? (
                <Skeleton className="h-11 w-40 rounded-lg" />
            ) : candidates.length === 0 ? (
                <p className="text-muted-foreground">
                    Gün başlatılabilecek kasa yok.{' '}
                    <Link to="/admin/cash-registers" className="rounded-sm font-semibold text-foreground underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                        Kasalar
                    </Link>{' '}
                    sayfasından bir kasayı kullanıma açın.
                </p>
            ) : (
                <div className="flex flex-wrap items-end gap-2">
                    {candidates.length > 1 && (
                        <label className="flex min-w-0 flex-1 flex-col gap-1 text-label font-semibold text-muted-foreground">
                            Hangi kasada
                            <NativeSelect size="touch" value={pickedId} onChange={e => setPickedId(e.target.value)} className="font-normal">
                                {candidates.map(c => (
                                    <option key={c.cashRegisterId} value={c.cashRegisterId}>{c.cashRegisterName}</option>
                                ))}
                            </NativeSelect>
                        </label>
                    )}
                    <Button variant="secondary" size="touch" onClick={() => picked && setStartTarget(picked)} disabled={!picked}>
                        Gün başlat
                    </Button>
                </div>
            )}
            {startTarget && (
                <StartShiftModal
                    candidate={startTarget}
                    // Kurye kasası çekmecesi z-80'de açılıyor; pencere onun üstünde kalsın.
                    overlayClassName="z-90"
                    onClose={() => setStartTarget(null)}
                    onStarted={() => { setStartTarget(null); onStarted(); }}
                />
            )}
        </div>
    );
}

// Teslim geçmişi: son 7 günün teslimleri, beklenen/sayılan nakit ve fark. Sayım girilmeyen (eski) teslimlerde "—".
function HandoverHistory({ items }: { items: CourierHandoverHistory[] }) {
    return (
        <div className="flex flex-col gap-2">
            <h3 className="px-1 text-label font-semibold text-muted-foreground">Teslim geçmişi · son 7 gün</h3>
            <ul className="divide-y divide-border rounded-xl border border-border bg-card">
                {items.map(item => (
                    <li key={`${item.courierUserId}-${item.settledAt}`} className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-body">
                        <div className="min-w-0 flex-1">
                            <p className="truncate font-semibold text-foreground">{item.courierName}</p>
                            <p className="truncate text-label text-muted-foreground" title={item.numbers.map(n => `#${n}`).join(', ')}>
                                {dateTimeOf(item.settledAt)} · {item.orderCount} sipariş{item.settledByName ? ` · alan: ${item.settledByName}` : ''}
                            </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-4 text-right tabular-nums">
                            <div>
                                <p className="text-xs text-muted-foreground">Beklenen</p>
                                <p className="font-semibold text-foreground">{formatAmount(item.expectedCash)} ₺</p>
                            </div>
                            <div>
                                <p className="text-xs text-muted-foreground">Sayılan</p>
                                <p className="font-semibold text-foreground">{item.countedCash !== null ? `${formatAmount(item.countedCash)} ₺` : '—'}</p>
                            </div>
                            {item.cardAmount > 0 && (
                                <div>
                                    <p className="text-xs text-muted-foreground">Kart</p>
                                    <p className="font-semibold text-foreground">{formatAmount(item.cardAmount)} ₺</p>
                                </div>
                            )}
                            <div className="min-w-20">
                                <p className="text-xs text-muted-foreground">Fark</p>
                                <p className={cn('font-semibold', item.cashDifference !== null ? differenceClass(item.cashDifference) : 'text-muted-foreground')}>
                                    {item.cashDifference !== null ? differenceText(item.cashDifference) : '—'}
                                </p>
                            </div>
                        </div>
                    </li>
                ))}
            </ul>
        </div>
    );
}

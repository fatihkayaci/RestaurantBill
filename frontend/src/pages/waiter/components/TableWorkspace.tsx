import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, ArrowRightLeft, ChevronLeft, ChevronRight, MoreHorizontal, Plus, Undo2, X, XCircle } from 'lucide-react';
import { RbCalendar, RbClock, RbCreditCard, RbReceipt, RbTag } from '@/components/icons';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { InlineError, PageError } from '@/components/ui/page-state';
import { Skeleton } from '@/components/ui/skeleton';
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
    AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { orderService } from '@/features/orders/api/orderService';
import { tableService } from '@/features/tables/api/tableService';
import type { Order, OrderItem } from '@/features/orders/types';
import type { Reservation, Table } from '@/features/tables/types';
import type { WaiterPermissions } from '@/features/users/types';
import type { OrderRequest } from '@/features/customerSite/types';
import { createHubConnection } from '@/lib/signalrConnection';
import { getApiErrorMessage } from '@/lib/apiError';
import { formatMinutes, formatPrice, formatTime, prepCountdown } from '@/lib/format';
import { cn } from '@/lib/utils';
import CancelOrderItemDialog from '@/features/orders/components/CancelOrderItemDialog';
import { TakeawayBadge } from '@/features/orders/components/TakeawayBadge';
import AddItemsView from './AddItemsView';
import PaymentView from './PaymentView';
import MoveTableView from './MoveTableView';
import BottomSheet, { SheetItem } from './BottomSheet';
import CustomerOrderRequests from './CustomerOrderRequests';
import QrOrderingToggle from '@/features/tables/components/QrOrderingToggle';
import { STATE_STYLE, clockTime, minutesSince, tableState } from '../waiterUi';
import BillHintBadge from '@/features/tables/components/BillHintBadge';

export type WorkspaceView = 'detail' | 'add' | 'pay' | 'move' | 'reserve';

interface Props {
    table: Table;
    tables: Table[];
    permissions: WaiterPermissions;
    /** screen: telefonda tam ekran · panel: tablette sağ panel. */
    variant: 'screen' | 'panel';
    initialView?: WorkspaceView;
    now: number;
    onClose: () => void;
    onTablePatch: (tableId: string, patch: Partial<Table>) => void;
    onRefreshTables: () => void;
    /** Bu masanın onay bekleyen QR siparişleri: detayın en üstünde Onayla/Reddet ile durur. */
    orderRequests?: OrderRequest[];
    /** Onay/red sonrası talepler ve masalar yeniden çekilsin. */
    onOrderRequestsChanged?: () => void;
}

const GROUPS: { status: number; title: string; dot: string }[] = [
    { status: 3, title: 'Hazır · servis bekliyor', dot: 'bg-rb-green' },
    { status: 2, title: 'Hazırlanıyor', dot: 'bg-rb-orange' },
    { status: 1, title: 'Bekliyor', dot: 'bg-muted-foreground' },
    { status: 4, title: 'Servis edildi', dot: 'bg-muted-foreground' },
];

function formatTimeDigits(raw: string): string {
    let digits = raw.replace(/\D/g, '').slice(0, 4);
    if (digits.length >= 1 && Number(digits[0]) > 2) digits = '2' + digits.slice(1);
    if (digits.length >= 2 && digits[0] === '2' && Number(digits[1]) > 3) digits = digits[0] + '3' + digits.slice(2);
    if (digits.length >= 3 && Number(digits[2]) > 5) digits = digits.slice(0, 2) + '5' + digits.slice(3);
    return digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits;
}

/** Ekranda servis edildi say; menü satırının içindeki ürünler de. */
function served(item: OrderItem): OrderItem {
    return { ...item, status: 4, components: item.components?.map(c => ({ ...c, status: 4 })) };
}

function itemSubline(item: OrderItem, now: number): { text: string; late: boolean } {
    const note = item.note ? ` · "${item.note}"` : '';
    if (item.status === 3) return { text: `Hazır${note}`, late: false };
    if (item.status === 4) return { text: `Servis edildi${note}`, late: false };
    const countdown = prepCountdown(item.createdAt, item.prepMinutes, now);
    const base = item.status === 1 ? 'Mutfağa iletildi' : 'Hazırlanıyor';
    if (!countdown) return { text: `${base}${note}`, late: false };
    return countdown.overdue
        ? { text: `${countdown.minutes > 0 ? `${formatMinutes(countdown.minutes)} gecikti` : 'süre doldu'}${note}`, late: true }
        : { text: `${base} · ~${formatMinutes(countdown.minutes)} kaldı${note}`, late: false };
}

// Bir masanın garson tarafı: detay + ürün ekleme + ödeme + taşıma + rezervasyon. Telefonda tam ekran,
// tablette sağ panelde açılır. Yetkisi olmayan işlem hiç çizilmez.
export default function TableWorkspace({
    table, tables, permissions, variant, initialView = 'detail', now, onClose, onTablePatch, onRefreshTables,
    orderRequests = [], onOrderRequestsChanged,
}: Props) {
    const { canTakeOrders, canTakePayment, canCancelAndDiscount, canTransferAndReserve, canLockQr } = permissions;
    const [view, setView] = useState<WorkspaceView>(initialView);
    // Masa doğrudan ürün eklemeyle açıldıysa "geri" geldiği yere, masa listesine döner (telefonda
    // ızgara, tablette panel kapanır). Detaya bir kez geçilince "geri" artık detaya döner.
    const [openedOnAdd, setOpenedOnAdd] = useState(initialView === 'add');
    // Ödeme ekranı tek: menüdeki "İndirim / İkram" aynı ekranı İndirim / İkram sayfası açık başlatır.
    const [payWithDiscount, setPayWithDiscount] = useState(false);
    const [order, setOrder] = useState<Order | null>(null);
    const [loading, setLoading] = useState(true);
    // Siparişin son yüklemesi başarısızsa hata (sipariş ekrandaysa korunur, üstte şerit çıkar). Hata asla "Masa boş" görünmez.
    const [loadError, setLoadError] = useState<unknown>(null);
    const [retrying, setRetrying] = useState(false);
    const [reservation, setReservation] = useState<Reservation | null>(null);
    const [reservationFailed, setReservationFailed] = useState(false);
    const [reservationKey, setReservationKey] = useState(0);
    const [sheetOpen, setSheetOpen] = useState(false);
    const [confirm, setConfirm] = useState<'cancel-order' | 'cancel-reservation' | null>(null);
    const [busy, setBusy] = useState<string | null>(null);
    const [editingNoteId, setEditingNoteId] = useState<number | null>(null);
    // Ürün bazlı iptal penceresinin satırı (3 ayrandan 1'i ya da tamamı).
    const [cancelItem, setCancelItem] = useState<OrderItem | null>(null);
    const [noteDraft, setNoteDraft] = useState('');
    const [resName, setResName] = useState('');
    const [resContact, setResContact] = useState('');
    const [resTime, setResTime] = useState('');
    const [resNote, setResNote] = useState('');
    const [resErrors, setResErrors] = useState<{ name?: string; time?: string }>({});

    const loadOrder = useCallback(async () => {
        try {
            const data = await orderService.getOrderByTableId(String(table.id));
            setOrder(data || null);
            setLoadError(null);
        } catch (err) {
            // Yenileme başarısız: ekrandaki sipariş silinmez (dolu masa "boş" görünmesin), hata şeridi çıkar.
            console.error(err);
            setLoadError(err);
        }
    }, [table.id]);

    const retryLoad = async () => {
        setRetrying(true);
        await loadOrder();
        setRetrying(false);
    };

    useEffect(() => {
        // Masa değişince üst bileşen bu paneli key ile yeniden kurar; durum burada sıfırlanmaz.
        let cancelled = false;
        orderService.getOrderByTableId(String(table.id))
            .then(data => { if (!cancelled) setOrder(data || null); })
            .catch(err => { if (!cancelled) { console.error(err); setLoadError(err); } })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [table.id]);

    useEffect(() => {
        if (table.status !== 3) return;
        let cancelled = false;
        tableService.getActiveReservation(String(table.id))
            .then(data => { if (!cancelled) { setReservation(data); setReservationFailed(false); } })
            .catch(err => { if (!cancelled) { console.error(err); setReservationFailed(true); } });
        return () => { cancelled = true; };
    }, [table.id, table.status, reservationKey]);

    useEffect(() => {
        const { connection, stop } = createHubConnection('/table-hub');
        const mine = (id: string) => id === table.id;
        connection.on('OrderUpdated', (id: string) => { if (mine(id)) void loadOrder(); });
        connection.on('BillRequestChanged', (id: string) => { if (mine(id)) void loadOrder(); });
        connection.on('OrderClosed', (id: string) => { if (mine(id)) setOrder(null); });
        let cancelled = false;
        connection.start().catch(err => { if (!cancelled) console.error('SignalR:', err); });
        return () => { cancelled = true; stop(); };
    }, [table.id, loadOrder]);

    const state = tableState({ status: order ? 2 : table.status, billRequestedAt: order?.billRequestedAt ?? null });
    const style = STATE_STYLE[state];
    const hasItems = !!order && order.orderItems.length > 0;
    const itemCount = order?.orderItems.reduce((sum, i) => sum + i.quantity, 0) ?? 0;
    const total = order?.totalPrice ?? 0;
    // Tutar girerek alınmış ödemeler düşülünce masada kalan.
    const paidOnAccount = order?.paidAmount ?? 0;
    const due = order?.remainingAmount ?? total;
    const billRequested = !!order?.billRequestedAt;
    // İlk yükleme başarısız: masada sipariş olup olmadığı bilinmiyor.
    const orderFailed = !loading && loadError != null && !order;

    const run = async (key: string, action: () => Promise<void>, fallback: string) => {
        if (busy) return;
        setBusy(key);
        try { await action(); } catch (err) { toast.error(getApiErrorMessage(err, fallback)); } finally { setBusy(null); }
    };

    const requestBill = (cancel = false) => run('bill', async () => {
        if (!order) return;
        await orderService.requestBill(order.id, cancel);
        const at = cancel ? null : (order.billRequestedAt ?? new Date().toISOString());
        setOrder(prev => prev ? { ...prev, billRequestedAt: at } : prev);
        onTablePatch(table.id, { billRequestedAt: at });
        toast.success(cancel ? 'Hesap isteği geri alındı.' : 'Hesap istendi, kasaya bildirildi.');
    }, 'Hesap istenemedi.');

    const serveItem = (item: OrderItem) => run(`serve-${item.id}`, async () => {
        if (!order) return;
        // Menü satırında üst satırın id'si gider; sunucu içindeki ürünleri de servis edildi yapar.
        await orderService.updateOrderItemStatus(order.id, item.id, 4);
        setOrder(prev => prev ? { ...prev, orderItems: prev.orderItems.map(i => i.id === item.id ? served(i) : i) } : prev);
    }, 'Servis edildi olarak işaretlenemedi.');

    const serveAll = () => run('serve-all', async () => {
        if (!order) return;
        await orderService.updateOrderStatus(order.id, 5);
        setOrder(prev => prev ? { ...prev, orderItems: prev.orderItems.map(i => i.status === 3 ? served(i) : i) } : prev);
    }, 'Servis edilemedi.');

    const commitNote = async (item: OrderItem) => {
        setEditingNoteId(null);
        if (!order || noteDraft === item.note) return;
        try {
            await orderService.updateOrderItemNote(order.id, item.id, noteDraft);
            setOrder(prev => prev ? { ...prev, orderItems: prev.orderItems.map(i => i.id === item.id ? { ...i, note: noteDraft } : i) } : prev);
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Not güncellenemedi.'));
        }
    };

    const cancelOrder = () => run('cancel', async () => {
        if (!order) return;
        await orderService.cancelOrder(order.id);
        onTablePatch(table.id, { status: 1, billRequestedAt: null, activeOrderTotal: 0, occupiedSince: null });
        toast.success('Sipariş iptal edildi.');
        onClose();
    }, 'Sipariş iptal edilemedi.');

    const customerArrived = () => run('arrive', async () => {
        await tableService.cancelReservation(String(table.id));
        await tableService.openTable(String(table.id));
        onTablePatch(table.id, { status: 2, occupiedSince: new Date().toISOString() });
        await loadOrder();
        toast.success('Masa açıldı, müşteri karşılandı.');
        if (canTakeOrders) setView('add');
    }, 'Masa açılamadı.');

    const cancelReservation = () => run('cancel-res', async () => {
        await tableService.cancelReservation(String(table.id));
        onTablePatch(table.id, { status: 1 });
        toast.success('Rezervasyon iptal edildi.');
        onClose();
    }, 'Rezervasyon iptal edilemedi.');

    const saveReservation = () => {
        const errors = {
            name: resName.trim() ? undefined : 'Misafir adını yazın.',
            time: /^([01]\d|2[0-3]):[0-5]\d$/.test(resTime) ? undefined : 'Saati SS:DD biçiminde yazın (ör. 19:30).',
        };
        setResErrors(errors);
        if (errors.name || errors.time) return;
        void run('reserve', async () => {
            await tableService.reservationTable(String(table.id), resName.trim(), resContact, resTime, resNote);
            onTablePatch(table.id, { status: 3 });
            toast.success('Rezervasyon kaydedildi.');
            onClose();
        }, 'Rezervasyon kaydedilemedi.');
    };

    const openPay = (withDiscount = false) => { setPayWithDiscount(withDiscount); setSheetOpen(false); setView('pay'); };

    const showDetail = () => { setOpenedOnAdd(false); setView('detail'); };

    // Gönderim sonrası: telefonda masa listesine dönülür (sıradaki masa); tablette panel açık kalır
    // ve detaya geçer. Liste OrderUpdated ile zaten güncellenir, onRefreshTables gecikme sayısı gibi
    // alanlar için. Tablette sipariş bir kez açıkça yenilenir: panelin hub bağlantısı o an kurulmamış
    // veya yeniden bağlanıyor olabilir, detayın "Masa boş" kalmasındansa tek GET daha iyi.
    const handleSent = () => {
        onRefreshTables();
        if (variant === 'screen') {
            onClose();
            return;
        }
        showDetail();
        void loadOrder();
    };


    // ── Alt ekranlar ──
    if (view === 'add' && canTakeOrders) {
        const backToList = openedOnAdd;
        return (
            <div className="flex h-full min-h-0 flex-col">
                {/* Dolu masada üstte: masa detayı ve hesap tek dokunuş uzakta. Sipariş yüklenirken de
                    yeri ayrılır ki şerit sonradan çıkıp listeyi kaydırmasın. Yüklenemediyse söylenir. */}
                {orderFailed ? (
                    <InlineError size="touch"
                        message="Masadaki sipariş yüklenemedi."
                        onRetry={() => void retryLoad()}
                        retrying={retrying}
                        className="shrink-0 rounded-none border-x-0 border-t-0"
                    />
                ) : (order || (loading && table.status === 2)) && (
                    <OrderStrip order={order} onOpen={showDetail} />
                )}
                <div className="min-h-0 flex-1">
                    <AddItemsView
                        table={table}
                        order={order}
                        backLabel={backToList ? 'Masalara dön' : undefined}
                        onBack={() => (backToList ? onClose() : setView('detail'))}
                        onReserve={backToList && canTransferAndReserve && table.status === 1 && !order && !orderFailed
                            ? () => { setOpenedOnAdd(false); setView('reserve'); }
                            : undefined}
                        onTableOpened={() => onTablePatch(table.id, { status: 2, occupiedSince: new Date().toISOString() })}
                        onSent={handleSent}
                    />
                </div>
            </div>
        );
    }
    if (view === 'pay' && order && hasItems && canTakePayment) {
        return (
            <PaymentView
                table={table}
                order={order}
                openDiscount={payWithDiscount}
                canDiscount={canCancelAndDiscount}
                onBack={() => setView('detail')}
                onRequestBill={() => void requestBill(false)}
                onPaid={fullyPaid => {
                    onRefreshTables();
                    if (fullyPaid) {
                        onTablePatch(table.id, { status: 1, billRequestedAt: null, activeOrderTotal: 0, occupiedSince: null });
                        onClose();
                    } else {
                        void loadOrder();
                    }
                }}
            />
        );
    }
    if (view === 'move' && order && canTransferAndReserve) {
        return (
            <MoveTableView
                table={table}
                order={order}
                tables={tables}
                onBack={() => setView('detail')}
                onDone={() => { onRefreshTables(); onClose(); }}
            />
        );
    }

    // ── Detay ──
    const minutes = order ? minutesSince(order.createdAt, now) : null;
    const overdueItems = order?.orderItems.filter(i => (i.status === 1 || i.status === 2) && prepCountdown(i.createdAt, i.prepMinutes, now)?.overdue) ?? [];
    const canReserve = canTransferAndReserve && !order && !orderFailed && table.status === 1;
    const moreItems = [
        hasItems && canTakePayment && canCancelAndDiscount && 'discount',
        hasItems && (canTakePayment || billRequested) && 'bill',
        canReserve && 'reserve',
        // Tutar girerek ödeme alınmış hesap iptal edilemez (sunucu da reddeder).
        !!order && canCancelAndDiscount && paidOnAccount === 0 && 'cancel',
    ].filter(Boolean) as string[];
    const showAdd = canTakeOrders && table.status !== 3;
    const showMove = canTransferAndReserve && !!order;
    const showMore = moreItems.length > 0 && view !== 'reserve';
    const rowCols = [showAdd && '1fr', showMove && '1fr', showMore && '56px'].filter(Boolean).join(' ');

    return (
        <div className="relative flex h-full min-h-0 flex-col bg-background">
            <header className="flex shrink-0 items-center gap-2 px-4 pt-3 pb-2">
                {variant === 'screen' || view === 'reserve' ? (
                    <Button
                        variant="ghost"
                        size="icon-touch"
                        onClick={() => (view === 'reserve' ? setView('detail') : onClose())}
                        aria-label={view === 'reserve' ? `${table.name} masasına dön` : 'Masalara dön'}
                        className="-ml-2 rounded-full"
                    >
                        <ChevronLeft className="size-6" aria-hidden="true" />
                    </Button>
                ) : null}
                <div className="flex min-w-0 flex-1 flex-col">
                    <h2 className="truncate font-serif text-display font-bold leading-none text-foreground">
                        {view === 'reserve' ? 'Rezervasyon' : table.name}
                    </h2>
                    <span className="mt-1 flex items-center gap-1 truncate text-label font-medium text-muted-foreground">
                        {view === 'reserve' ? `${table.name} · ${table.regionName}` : (
                            <>
                                {table.regionName}
                                {order && <> · açılış <span className="tabular-nums">{clockTime(order.createdAt)}</span> · <RbClock className="size-3.5" aria-hidden="true" /><span className="tabular-nums">{formatMinutes(minutes ?? 0)}</span></>}
                            </>
                        )}
                    </span>
                </div>
                {view !== 'reserve' && !orderFailed && (
                    <span className={cn('inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold', style.pill)}>
                        <span className={cn('size-1.5 rounded-full', style.dot)} aria-hidden="true" />{style.label}
                    </span>
                )}
                {variant === 'panel' && view !== 'reserve' && (
                    <Button variant="ghost" size="icon-touch" onClick={onClose} aria-label="Paneli kapat" className="rounded-full text-muted-foreground">
                        <X aria-hidden="true" />
                    </Button>
                )}
            </header>

            <main className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pt-1 pb-4 *:shrink-0">
                {view === 'detail' && orderRequests.length > 0 && (
                    <CustomerOrderRequests
                        requests={orderRequests}
                        title="Onay bekleyen QR sipariş"
                        compact
                        onChanged={() => { onOrderRequestsChanged?.(); void loadOrder(); }}
                        canDecide={canTransferAndReserve}
                    />
                )}
                {/* "QR siparişi: Açık / Kilitli": yalnız yetkili kullanıcıda (Owner/Admin, yetkili garson). */}
                {view === 'detail' && canLockQr && (
                    <QrOrderingToggle tableId={String(table.id)} tableName={table.name} locked={!!table.qrOrderingLocked}
                        onChanged={locked => onTablePatch(table.id, { qrOrderingLocked: locked })} />
                )}
                {/* Sipariş ekrandayken yenileme başarısız: sipariş kalır, üstte şerit. */}
                {view === 'detail' && !loading && loadError != null && order && (
                    <InlineError size="touch"
                        message="Sipariş yenilenemedi; gördüğünüz bilgi eski olabilir."
                        onRetry={() => void retryLoad()}
                        retrying={retrying}
                    />
                )}
                {loading ? (
                    <div role="status" aria-label="Sipariş yükleniyor" className="flex flex-col gap-2">
                        {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-16 rounded-xl" />)}
                    </div>
                ) : view === 'reserve' ? (
                    <div className="flex flex-col gap-4">
                        <p className="rounded-xl bg-rb-amber-bg px-4 py-3 text-body text-foreground">Masa seçilen saat için ayrılır ve durumu "Rezerve" olur.</p>
                        <Field label="Ad soyad" error={resErrors.name} required>
                            <Input size="touch" value={resName} onChange={e => setResName(e.target.value)} placeholder="Misafir adı" autoComplete="off" />
                        </Field>
                        <Field label="Telefon">
                            <Input size="touch" type="tel" value={resContact} onChange={e => setResContact(e.target.value)} placeholder="05xx xxx xx xx" />
                        </Field>
                        <Field label="Saat" error={resErrors.time} required>
                            <Input size="touch" inputMode="numeric" maxLength={5} value={resTime} onChange={e => setResTime(formatTimeDigits(e.target.value))} placeholder="19:30" className="tabular-nums" />
                        </Field>
                        <Field label="Not (isteğe bağlı)">
                            <Input size="touch" value={resNote} onChange={e => setResNote(e.target.value)} placeholder="Doğum günü, özel istek…" />
                        </Field>
                    </div>
                ) : orderFailed ? (
                    <PageError size="touch"
                        title="Sipariş yüklenemedi"
                        message={getApiErrorMessage(loadError, 'Bağlantınızı kontrol edip tekrar deneyin.')}
                        onRetry={() => void retryLoad()}
                        retrying={retrying}
                    />
                ) : table.status === 3 && !order ? (
                    <div className="flex flex-col gap-3">
                        <div className="rounded-xl border border-rb-amber/35 bg-rb-amber-bg p-4">
                            <p className="text-label font-semibold text-rb-amber">Rezervasyon</p>
                            {reservation ? (
                                <>
                                    <p className="mt-1 font-serif text-heading font-bold text-foreground">
                                        <span className="tabular-nums">{formatTime(reservation.reservationTime)}</span> · {reservation.guestName || '—'}
                                    </p>
                                    {reservation.contact && <p className="text-body text-muted-foreground">{reservation.contact}</p>}
                                    {reservation.code && (
                                        <p className="mt-1 text-body text-muted-foreground">
                                            Kod <span className="font-mono font-bold tracking-[0.08em] text-foreground">{reservation.code}</span>
                                        </p>
                                    )}
                                    {reservation.note && <p className="mt-1 text-body text-foreground">Not: {reservation.note}</p>}
                                </>
                            ) : reservationFailed ? (
                                <InlineError size="touch"
                                    message="Rezervasyon bilgisi alınamadı."
                                    onRetry={() => setReservationKey(k => k + 1)}
                                    className="mt-2 bg-card"
                                />
                            ) : <p className="mt-1 text-body text-muted-foreground">Bu rezervasyon için detay girilmemiş.</p>}
                        </div>
                        {canTransferAndReserve && canTakeOrders && (
                            <Button variant="primary" size="touch-lg" onClick={customerArrived} disabled={!!busy} loading={busy === 'arrive'}>
                                Müşteri geldi · masayı aç
                            </Button>
                        )}
                        {canTransferAndReserve ? (
                            <Button variant="destructive" size="touch" onClick={() => setConfirm('cancel-reservation')} disabled={!!busy}>
                                Rezervasyonu iptal et
                            </Button>
                        ) : <p className="text-center text-body text-muted-foreground">Rezervasyon işlemleri için yetkiniz yok.</p>}
                    </div>
                ) : !hasItems ? (
                    <div className="flex flex-1 flex-col items-center justify-center gap-1.5 py-10 text-center">
                        <span className="font-serif text-heading font-bold text-foreground">{order ? 'Henüz ürün yok' : 'Masa boş'}</span>
                        <span className="text-body text-muted-foreground">
                            {canTakeOrders ? '"Sipariş ekle" ile masayı açın.' : 'Bu masada sipariş açma yetkiniz yok.'}
                        </span>
                    </div>
                ) : (
                    <>
                        {overdueItems.length > 0 && (
                            <div role="status" className="flex items-center gap-2.5 rounded-xl bg-rb-red-bg px-3.5 py-3 text-body font-semibold text-rb-red">
                                <AlertCircle className="size-5 shrink-0" aria-hidden="true" />
                                <span>
                                    {overdueItems.length === 1
                                        ? `${overdueItems[0].productName} ${itemSubline(overdueItems[0], now).text.split(' · ')[0]}`
                                        : `${overdueItems.length} ürün hazırlanma süresini aştı`}
                                </span>
                            </div>
                        )}
                        {order?.note && (
                            <p className="rounded-xl bg-rb-amber-bg px-3.5 py-2.5 text-body text-foreground"><span className="font-bold">Not: </span>{order.note}</p>
                        )}
                        {GROUPS.map(group => {
                            const items = order!.orderItems.filter(i => i.status === group.status);
                            if (items.length === 0) return null;
                            return (
                                <section key={group.status} className="flex flex-col gap-1.5">
                                    <h3 className="flex min-h-11 items-center gap-2 px-1 text-label font-bold text-muted-foreground">
                                        <span className={cn('size-2 rounded-full', group.dot)} aria-hidden="true" />
                                        {group.title} <span className="font-medium">· {items.length}</span>
                                        {group.status === 3 && items.length > 1 && (
                                            <Button variant="ghost" onClick={serveAll} disabled={!!busy} loading={busy === 'serve-all'}
                                                className="ml-auto h-11 rounded-full px-3 text-label font-bold text-rb-green hover:bg-rb-green-bg hover:text-rb-green">
                                                Tümünü servis et
                                            </Button>
                                        )}
                                    </h3>
                                    <ul className="overflow-hidden rounded-xl border border-border bg-card">
                                        {items.map((item, idx) => {
                                            const sub = itemSubline(item, now);
                                            const editing = editingNoteId === item.id;
                                            const content = (
                                                <>
                                                    <span className="flex min-w-0 items-center gap-1.5">
                                                        <span className="truncate text-body font-semibold text-foreground">{item.productName}</span>
                                                        {item.isTakeaway && <TakeawayBadge />}
                                                    </span>
                                                    {editing ? (
                                                        <Input
                                                            autoFocus
                                                            value={noteDraft}
                                                            onChange={e => setNoteDraft(e.target.value)}
                                                            onBlur={() => void commitNote(item)}
                                                            onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                                                            placeholder="Ürün notu"
                                                            aria-label={`${item.productName} notu`}
                                                            className="mt-1 h-11"
                                                        />
                                                    ) : (
                                                        <span className={cn('truncate text-label', sub.late ? 'font-semibold text-rb-red' : 'text-muted-foreground')}>{sub.text}</span>
                                                    )}
                                                    {item.components && item.components.length > 0 && <SetComponents item={item} />}
                                                </>
                                            );
                                            return (
                                                <li key={item.id} className={cn('flex min-h-16 items-center gap-3 px-3 py-2.5', idx > 0 && 'border-t border-border', group.status === 4 && 'opacity-70')}>
                                                    <span className="w-7 shrink-0 text-body font-bold tabular-nums text-foreground">{item.quantity}×</span>
                                                    {/* Ürün adına dokunmak notunu düzenler (sipariş alma yetkisi varsa). */}
                                                    {canTakeOrders && !editing ? (
                                                        <button
                                                            type="button"
                                                            onClick={() => { setEditingNoteId(item.id); setNoteDraft(item.note); }}
                                                            className="flex min-h-11 min-w-0 flex-1 cursor-text flex-col justify-center rounded-md text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                                                        >
                                                            {content}
                                                            <span className="sr-only">, notu düzenle</span>
                                                        </button>
                                                    ) : (
                                                        <div className="flex min-w-0 flex-1 flex-col">{content}</div>
                                                    )}
                                                    {group.status === 3 ? (
                                                        <Button
                                                            variant="success"
                                                            onClick={() => serveItem(item)}
                                                            disabled={busy === `serve-${item.id}`}
                                                            loading={busy === `serve-${item.id}`}
                                                            className="h-11 rounded-xl px-3.5 text-label font-bold"
                                                        >
                                                            Servis et
                                                        </Button>
                                                    ) : (
                                                        <span className="shrink-0 text-body font-semibold tabular-nums text-foreground">{formatPrice(item.unitPrice * item.quantity)} ₺</span>
                                                    )}
                                                    {canCancelAndDiscount && (
                                                        <Button
                                                            variant="destructive"
                                                            onClick={() => setCancelItem(item)}
                                                            disabled={!!busy}
                                                            aria-label={`${item.productName} iptal et`}
                                                            className="h-11 rounded-xl px-3 text-label font-semibold"
                                                        >
                                                            İptal
                                                        </Button>
                                                    )}
                                                </li>
                                            );
                                        })}
                                    </ul>
                                </section>
                            );
                        })}
                        <div className="flex flex-col gap-1 rounded-xl border border-border bg-card px-4 py-3">
                            <div className="flex items-center justify-between gap-2 text-label text-muted-foreground">
                                <span className="tabular-nums">{itemCount} ürün</span>
                                {billRequested && order?.billRequestedAt && (
                                    <Badge variant="info" size="lg">Hesap istendi · <span className="tabular-nums">{clockTime(order.billRequestedAt)}</span></Badge>
                                )}
                            </div>
                            {/* Müşterinin QR'dan hesap isterken seçtiği tercih: "Kart · 3 kişiye bölünecek". */}
                            {billRequested && <BillHintBadge paymentHint={order?.billPaymentHint} splitCount={order?.billSplitCount} className="self-end" />}
                            <div className="flex items-baseline justify-between">
                                <span className="text-body font-semibold text-foreground">Toplam</span>
                                <span className="text-heading font-bold tabular-nums text-foreground">{formatPrice(total)} ₺</span>
                            </div>
                            {paidOnAccount > 0 && (
                                <div className="flex items-baseline justify-between border-t border-border pt-1.5 text-body">
                                    <span className="font-semibold text-rb-green">Ödenen <span className="tabular-nums">{formatPrice(paidOnAccount)} ₺</span></span>
                                    <span className="font-bold tabular-nums text-foreground">Kalan {formatPrice(due)} ₺</span>
                                </div>
                            )}
                        </div>
                    </>
                )}
            </main>

            {/* Aksiyon çubuğu. Ekranın tek ana eylemi altın (Ödeme al / Hesap iste / Rezervasyonu kaydet). */}
            {!loading && (
                <div className="flex shrink-0 flex-col gap-2 border-t border-border bg-card px-4 pt-3 pb-[max(14px,env(safe-area-inset-bottom))] shadow-sm">
                    {view === 'reserve' ? (
                        <Button variant="primary" size="touch-lg" onClick={saveReservation} disabled={!!busy} loading={busy === 'reserve'} className="h-15">
                            Rezervasyonu kaydet
                        </Button>
                    ) : (
                        <>
                            {rowCols && (
                                <div className="grid gap-2" style={{ gridTemplateColumns: rowCols }}>
                                    {showAdd && (
                                        <Button variant="secondary" size="touch" onClick={() => setView('add')} className="h-13">
                                            <Plus strokeWidth={2.4} aria-hidden="true" />Sipariş ekle
                                        </Button>
                                    )}
                                    {showMove && (
                                        <Button variant="secondary" size="touch" onClick={() => setView('move')} className="h-13">
                                            <ArrowRightLeft aria-hidden="true" />Masa taşı
                                        </Button>
                                    )}
                                    {showMore && (
                                        <Button variant="secondary" size="touch" onClick={() => setSheetOpen(true)} aria-label="Diğer işlemler" aria-expanded={sheetOpen} className="h-13 px-0">
                                            <MoreHorizontal className="size-6" aria-hidden="true" />
                                        </Button>
                                    )}
                                </div>
                            )}
                            {hasItems && (canTakePayment ? (
                                <Button variant="primary" size="touch-lg" onClick={() => openPay()} className="h-16 justify-between px-5">
                                    <span className="flex items-center gap-2.5 text-title font-bold"><RbCreditCard className="size-5.5" aria-hidden="true" />Ödeme al</span>
                                    <span className="text-title font-bold tabular-nums">{paidOnAccount > 0 && <span className="mr-1 text-label font-semibold opacity-80">kalan</span>}{formatPrice(due)} ₺</span>
                                </Button>
                            ) : (
                                <Button
                                    variant={billRequested ? 'secondary' : 'primary'}
                                    size="touch-lg"
                                    onClick={() => void requestBill(false)}
                                    disabled={busy === 'bill'}
                                    className="h-16 justify-between px-5"
                                >
                                    <span className="flex flex-col items-start">
                                        <span className="flex items-center gap-2.5 text-title font-bold"><RbReceipt className="size-5.5" aria-hidden="true" />{billRequested ? 'Hesap istendi' : 'Hesap iste'}</span>
                                        {billRequested && <span className="text-xs font-medium text-muted-foreground">Kasaya yeniden bildirmek için dokunun</span>}
                                    </span>
                                    <span className="text-title font-bold tabular-nums">{formatPrice(due)} ₺</span>
                                </Button>
                            ))}
                        </>
                    )}
                </div>
            )}

            {sheetOpen && (
                <BottomSheet label="Diğer işlemler" onClose={() => setSheetOpen(false)}>
                    {moreItems.includes('discount') && (
                        <SheetItem icon={<RbTag className="size-5.5" />} title="İndirim / İkram" hint="Ödeme ekranı indirim sayfası açık gelir" onClick={() => openPay(true)} />
                    )}
                    {moreItems.includes('bill') && (billRequested ? (
                        <SheetItem icon={<Undo2 className="size-5.5" />} title="Hesap isteğini geri al" hint="Masa yeniden 'Dolu' görünür" onClick={() => { setSheetOpen(false); void requestBill(true); }} />
                    ) : (
                        <SheetItem icon={<RbReceipt className="size-5.5" />} title="Hesap iste" hint='Masayı "hesap istendi" işaretle, kasaya bildir' onClick={() => { setSheetOpen(false); void requestBill(false); }} />
                    ))}
                    {moreItems.includes('reserve') && (
                        <SheetItem icon={<RbCalendar className="size-5.5" />} title="Rezervasyon" hint="Masayı bir saat için ayır" onClick={() => { setSheetOpen(false); setView('reserve'); }} />
                    )}
                    {moreItems.includes('cancel') && (
                        <>
                            <div className="mx-3 my-1 h-px bg-border" />
                            <SheetItem icon={<XCircle className="size-5.5" />} title="Siparişi iptal et" danger onClick={() => { setSheetOpen(false); setConfirm('cancel-order'); }} />
                        </>
                    )}
                </BottomSheet>
            )}

            {order && (
                <CancelOrderItemDialog
                    order={order}
                    item={cancelItem}
                    onClose={() => setCancelItem(null)}
                    onCancelled={() => { void loadOrder(); onRefreshTables(); }}
                />
            )}

            <AlertDialog open={confirm !== null} onOpenChange={open => !open && setConfirm(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>{confirm === 'cancel-reservation' ? 'Rezervasyonu iptal et' : 'Siparişi iptal et'}</AlertDialogTitle>
                        <AlertDialogDescription>
                            {confirm === 'cancel-reservation'
                                ? 'Bu masanın rezervasyonu iptal edilecek ve masa boşa çıkacak. Emin misiniz?'
                                : `${table.name} masasının siparişinin tamamı iptal edilecek ve masa boşaltılacak. Bu işlem geri alınamaz.`}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel size="touch">Vazgeç</AlertDialogCancel>
                        <AlertDialogAction variant="danger" size="touch" onClick={() => (confirm === 'cancel-reservation' ? void cancelReservation() : void cancelOrder())}>
                            {confirm === 'cancel-reservation' ? 'Rezervasyonu iptal et' : 'Siparişi iptal et'}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}

const COMPONENT_STATUS: Record<number, string> = { 1: 'bekliyor', 2: 'hazırlanıyor', 3: 'hazır', 4: 'servis edildi' };

// Menü satırının içindeki ürünler ("Adana Kebap · Kola · Patates"). Menünün durumu ürünlerinden gelir; durumu
// menüden farklı olan ürünün yanına kendi durumu yazılır (ör. içecek hazır, kebap hâlâ hazırlanıyor).
// Not düzenleme düğmesinin içinde de durduğu için liste değil satır içi öğelerle (span) yazılır.
function SetComponents({ item }: { item: OrderItem }) {
    return (
        <span className="mt-0.5 flex flex-col text-label text-muted-foreground">
            {item.components!.map(component => (
                <span key={component.id} className="truncate">
                    · {component.productName}
                    {component.status !== item.status && COMPONENT_STATUS[component.status] && (
                        <span className={cn('font-semibold', component.status === 3 && 'text-rb-green')}> · {COMPONENT_STATUS[component.status]}</span>
                    )}
                </span>
            ))}
        </span>
    );
}

// Ürün ekleme ekranının üstündeki şerit: masadaki siparişin özeti ve detaya geçiş.
// Hazır ürün ve hesap isteği burada da görünür; garson eklerken servis edilecek bir şeyi kaçırmaz.
function OrderStrip({ order, onOpen }: { order: Order | null; onOpen: () => void }) {
    const itemCount = order?.orderItems.reduce((sum, i) => sum + i.quantity, 0) ?? 0;
    const readyCount = order?.orderItems.filter(i => i.status === 3).length ?? 0;
    return (
        <button
            type="button"
            onClick={onOpen}
            className="flex min-h-12 shrink-0 items-center gap-2.5 border-b border-border bg-card px-4 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
        >
            <RbReceipt className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="shrink-0 whitespace-nowrap text-body font-bold text-foreground">Masa detayı · Hesap</span>
            <span className="ml-auto flex min-w-0 items-center gap-2 text-label text-muted-foreground">
                {readyCount > 0 && <Badge variant="success" size="lg">{readyCount} hazır</Badge>}
                {order?.billRequestedAt && <Badge variant="info" size="lg" className="truncate">Hesap istendi</Badge>}
                {order ? (
                    <span className="truncate tabular-nums">{itemCount} ürün · <strong className="text-foreground">{formatPrice(order.totalPrice)} ₺</strong></span>
                ) : <Skeleton className="h-4 w-20" />}
            </span>
            <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        </button>
    );
}

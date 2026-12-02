import { useEffect, useEffectEvent, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import { ChevronRight, ReceiptText } from 'lucide-react';
import { orderService } from '@/features/orders/api/orderService';
import { shiftService } from '@/features/cashier/api/shiftService';
import { tableService } from '@/features/tables/api/tableService';
import { userService } from '@/features/users/api/userService';
import { ALL_CASHIER_PERMISSIONS, cashierPermissionsOf, type CashierPermissions } from '@/features/users/types';
import type { Order } from '@/features/orders/types';
import type { ShiftSummary, ShiftTransaction } from '@/features/cashier/types';
import type { Table } from '@/features/tables/types';
import PaymentPanel from './components/PaymentPanel';
import TransactionDetailPanel from './components/TransactionDetailPanel';
import PaymentMethodBadge from './components/PaymentMethodBadge';
import OnlineOrdersBoard from '@/features/delivery/components/OnlineOrdersBoard';
import { useNewOnlineOrderCounts } from '@/features/delivery/onlineOrdersHub';
import TableTransferModal from '@/features/tables/components/TableTransferModal';
import HeaderStatCounter from '@/components/layout/HeaderStatCounter';
import { createHubConnection } from '@/lib/signalrConnection';
import { useActiveShift } from '@/features/cashier/context/activeShiftStore';
import { formatAmount, formatElapsed, formatTime } from '@/lib/format';
import { useLoader } from '@/lib/useLoader';
import { cn } from '@/lib/utils';
import BillHintBadge from '@/features/tables/components/BillHintBadge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Modal, ModalPanel, ModalTitle } from '@/components/ui/modal';
import { InlineError } from '@/components/ui/page-state';
import { QueryState } from '@/components/ui/query-state';
import { Skeleton, SkeletonCards } from '@/components/ui/skeleton';

const OrderStatus = { Served: 5 } as const;

function formatShortName(fullName: string): string {
    const parts = fullName.trim().split(' ').filter(Boolean);
    if (parts.length === 0) return '';
    return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : parts[0];
}

/** Kasiyer ekranının ikinci sekmesi (?sekme=paket): online paket siparişler; kurye kasası panonun içinde. */
const DELIVERY_TAB = 'paket';

// Yandan açılan paneller (ödeme, işlem detayı): sağa yaslı, tam yükseklik. Ortak Modal odak tuzağı, Escape ve
// role="dialog" verir; ModalPanel'in ortalanmış kart biçimi burada yan panele çevrilir.
const SHEET_OVERLAY = 'z-80 items-stretch justify-end overflow-hidden bg-black/60 backdrop-blur-sm animate-in fade-in duration-200';
const SHEET_PANEL = 'm-0 h-dvh max-h-dvh max-w-full rounded-none border-y-0 border-r-0 animate-in slide-in-from-right duration-300';

/** Koyu özet çubuğunda bir değer: veri gelmeden "0 ₺" yerine iskelet, hata varsa "—". */
function ShiftStat({ label, value, ready, failed, valueClassName }: {
    label: string; value: string; ready: boolean; failed: boolean; valueClassName?: string;
}) {
    return (
        <div>
            {ready ? (
                <p className={cn('font-serif text-title font-bold tabular-nums text-sidebar-foreground', valueClassName)}>{value}</p>
            ) : failed ? (
                <p className="font-serif text-title font-bold text-sidebar-foreground/60">—</p>
            ) : (
                <Skeleton className="my-0.5 h-5 w-20 bg-sidebar-foreground/15" />
            )}
            <p className="mt-0.5 text-xs text-sidebar-foreground/70">{label}</p>
        </div>
    );
}

export default function CashierDashboardPage() {
    const { shift } = useActiveShift();
    const [params, setParams] = useSearchParams();
    const { newCount: newDeliveryCount } = useNewOnlineOrderCounts();
    const [servedOrders, setServedOrders] = useState<Order[]>([]);
    const [tables, setTables] = useState<Table[]>([]);
    const [shiftTransactions, setShiftTransactions] = useState<ShiftTransaction[]>([]);
    const [shiftSummary, setShiftSummary] = useState<ShiftSummary | null>(null);
    const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
    // Ödeme panelinde kaybedilecek hazırlık (bölme, indirim, yazılan nakit) varken dışarı dokunma paneli kapatmaz.
    const [paymentDirty, setPaymentDirty] = useState(false);
    const [selectedTransaction, setSelectedTransaction] = useState<ShiftTransaction | null>(null);
    const [transferSourceOrder, setTransferSourceOrder] = useState<Order | null>(null);
    const [now, setNow] = useState(() => Date.now());
    // Yöneticinin verdiği kasiyer yetkileri; yetkisiz işlemin düğmesi gizlenir, sunucu da aynı kuralı uygular.
    const [permissions, setPermissions] = useState<CashierPermissions>(ALL_CASHIER_PERMISSIONS);
    // Paket yetkisi olmayan kasiyerde "Paket siparişler" sekmesi yoktur; adres ?sekme=paket olsa da masalar açılır.
    const deliveryTab = permissions.canViewDelivery && params.get('sekme') === DELIVERY_TAB;

    // Ödeme bekleyen masalar: yükleniyor / hata / boş / veri ayrı (açılışta "Açık masa yok" görünmez).
    const ordersLoad = useLoader(async () => {
        setServedOrders(await orderService.getAllOrdersToCashier());
    }, shift?.id ?? '');

    // Vardiya özeti + son işlemler: üstteki çubuk ve sağ sütun. Hata bu bölümde InlineError ile gösterilir.
    const shiftLoad = useLoader(async () => {
        if (!shift) return;
        const [transactions, summary] = await Promise.all([
            shiftService.getShiftTransactions(shift.id),
            shiftService.getShiftSummary(shift.id),
        ]);
        setShiftTransactions(transactions.slice(0, 10));
        setShiftSummary(summary);
    }, shift?.id ?? '');

    useEffect(() => {
        userService.getCurrentUser()
            .then(user => setPermissions(cashierPermissionsOf(user)))
            .catch(() => {});
    }, []);

    useEffect(() => {
        const interval = setInterval(() => setNow(Date.now()), 30000);
        return () => clearInterval(interval);
    }, []);

    // Masa listesi yalnız "Masayı Taşı" penceresi için.
    useEffect(() => {
        tableService.getTables()
            .then(setTables)
            .catch(() => {});
    }, [shift]);

    useEffect(() => {
        // Keep the open detail panel in sync with the refreshed list (e.g. after a SignalR update).
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setSelectedOrder(prev => {
            if (!prev) return prev;
            return servedOrders.find(o => o.id === prev.id) ?? null;
        });
    }, [servedOrders]);

    useEffect(() => {
        // Keep the open detail panel in sync with the refreshed list (e.g. after a SignalR update).
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setSelectedTransaction(prev => {
            if (!prev) return prev;
            return shiftTransactions.find(t => t.id === prev.id) ?? prev;
        });
    }, [shiftTransactions]);

    // Effect Event: hub bağlantısı bir kez kurulur ama handler her çağrıda güncel yükleyicileri görür.
    // Yenileme başarısız olursa ekrandaki veri kalır, üstte "Son veriler alınamadı" şeridi çıkar.
    const handleOrdersChanged = useEffectEvent(() => {
        void ordersLoad.reload();
        tableService.getTables()
            .then(setTables)
            .catch(() => {});
        void shiftLoad.reload();
    });

    useEffect(() => {
        const { connection: conn, stop } = createHubConnection('/cashier-hub');

        conn.on('OrdersChanged', () => handleOrdersChanged());

        let cancelled = false;
        conn.start().catch(err => { if (!cancelled) console.error('SignalR:', err); });
        return () => { cancelled = true; stop(); };
    }, []);

    const closePayment = () => {
        setSelectedOrder(null);
        setPaymentDirty(false);
    };

    const handlePaymentComplete = (orderId: number) => {
        setServedOrders(prev => prev.filter(o => o.id !== orderId));
        closePayment();
        void shiftLoad.reload();
    };

    const ordersReady = ordersLoad.status === 'ready';
    const shiftReady = shiftLoad.status === 'ready';
    const shiftFailed = shiftLoad.status === 'error';
    const shiftRevenue = shiftSummary?.total ?? 0;
    const shiftTransactionCount = shiftSummary?.transactionCount ?? 0;
    const shiftAvgTicket = shiftTransactionCount > 0 ? shiftRevenue / shiftTransactionCount : 0;
    // Kör sayım için kasadaki beklenen tutar gösterilmez; sadece bu vardiyada alınan nakit gösterilir.
    const cashCollected = shiftSummary?.breakdown.find(b => b.method === 2)?.amount ?? 0;

    const statsSlot = document.getElementById('cashier-stats-slot');

    return (
        <>
            {/* Üst çubuktaki sayaçlar: veri gelmeden "0" gösterilmez. */}
            {statsSlot && createPortal(
                <>
                    {ordersReady && (
                        <>
                            <HeaderStatCounter label="Açık Masa" count={servedOrders.length} color="text-rb-amber" />
                            <HeaderStatCounter label="Bekleyen Ödeme" count={servedOrders.filter(o => o.status === OrderStatus.Served).length} color="text-rb-info" />
                        </>
                    )}
                    {shiftReady && (
                        <HeaderStatCounter label="Tamamlanan" count={shiftTransactionCount} color="text-rb-green" />
                    )}
                </>,
                statsSlot
            )}

            {/* Koyu özet çubuğu */}
            <div className="grid shrink-0 grid-cols-2 gap-x-6 gap-y-3 bg-sidebar px-4 py-3 sm:flex sm:items-center sm:gap-8 sm:px-6 sm:py-4">
                <ShiftStat label="Vardiya cirosu" value={`${formatAmount(shiftRevenue)} ₺`} ready={shiftReady} failed={shiftFailed} />
                <div className="hidden h-8 w-px bg-sidebar-foreground/15 sm:block" aria-hidden="true" />
                <ShiftStat label="İşlem" value={String(shiftTransactionCount)} ready={shiftReady} failed={shiftFailed} />
                <div className="hidden h-8 w-px bg-sidebar-foreground/15 sm:block" aria-hidden="true" />
                <ShiftStat label="Ortalama" value={`${formatAmount(shiftAvgTicket)} ₺`} ready={shiftReady} failed={shiftFailed} />
                <div className="hidden h-8 w-px bg-sidebar-foreground/15 sm:block" aria-hidden="true" />
                <ShiftStat label="Nakit tahsilat" value={`${formatAmount(cashCollected)} ₺`} ready={shiftReady} failed={shiftFailed} valueClassName="text-rb-green" />
            </div>

            {/* Sekmeler: masalar / online paket siparişler (koyu yazı + koyu alt çizgi, DESIGN.md "Seçili durum") */}
            <div className="flex shrink-0 gap-1 border-b border-border px-4 pt-2 sm:px-6" role="tablist" aria-label="Kasa ekranı">
                {([[false, 'Masalar'], [true, 'Paket siparişler']] as const).filter(([isDelivery]) => !isDelivery || permissions.canViewDelivery).map(([isDelivery, label]) => (
                    <button
                        key={label}
                        type="button"
                        role="tab"
                        aria-selected={deliveryTab === isDelivery}
                        onClick={() => setParams(isDelivery ? { sekme: DELIVERY_TAB } : {})}
                        className={cn(
                            '-mb-px flex min-h-11 items-center gap-1.5 rounded-t-lg border-b-2 px-3 text-body font-semibold outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50',
                            deliveryTab === isDelivery ? 'border-foreground text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'
                        )}
                    >
                        {label}
                        {isDelivery && newDeliveryCount > 0 && (
                            <Badge variant="solid" className="tabular-nums">{newDeliveryCount}</Badge>
                        )}
                    </button>
                ))}
            </div>

            {/* İçerik */}
            {deliveryTab ? <OnlineOrdersBoard canBlockPhone={false} /> : (
            <div className="flex flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
                {/* Sol: Ödeme bekleyen masalar */}
                <section aria-labelledby="cashier-tables-title" className="p-4 sm:p-6 lg:flex-1 lg:overflow-y-auto">
                    <div className="mb-4 flex items-center gap-2">
                        <h2 id="cashier-tables-title" className="text-title font-semibold text-foreground">Ödeme bekleyen masalar</h2>
                        {ordersReady && servedOrders.length > 0 && (
                            <Badge variant="warning" className="tabular-nums">{servedOrders.length}</Badge>
                        )}
                    </div>

                    <QueryState size="touch"
                        state={ordersLoad}
                        errorTitle="Masalar yüklenemedi"
                        isEmpty={servedOrders.length === 0}
                        empty={(
                            <EmptyState
                                icon={ReceiptText}
                                title="Açık masa yok"
                                description="Garson siparişi açtığında masa burada görünür; hesap istenen masalar en üstte."
                            />
                        )}
                        loading={<SkeletonCards count={4} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" cardClassName="h-56" />}
                    >
                        {() => (
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                                {/* Garsonun "Hesap iste" dediği masalar önce, en eski istek en üstte. */}
                                {[...servedOrders].sort((a, b) =>
                                    (a.billRequestedAt ? 0 : 1) - (b.billRequestedAt ? 0 : 1)
                                    || (a.billRequestedAt ?? '').localeCompare(b.billRequestedAt ?? '')
                                ).map(order => (
                                    <Card key={order.id} className="gap-3">
                                        <div className="flex items-start justify-between gap-2">
                                            <h3 className="font-serif text-title font-bold text-foreground">{order.tableName}</h3>
                                            {order.billRequestedAt && (
                                                <Badge variant="info" size="lg" className="tabular-nums">
                                                    Hesap istendi · {formatElapsed(order.billRequestedAt, now)}
                                                </Badge>
                                            )}
                                        </div>

                                        {order.billRequestedAt && (
                                            <BillHintBadge paymentHint={order.billPaymentHint} splitCount={order.billSplitCount} className="-mt-1 self-start" />
                                        )}
                                        <p className="font-serif text-heading font-bold tabular-nums text-foreground">
                                            {formatAmount(order.totalPrice)} ₺
                                        </p>
                                        {(order.paidAmount ?? 0) > 0 && (
                                            <p className="-mt-2 text-label font-semibold tabular-nums">
                                                <span className="text-rb-green">Ödenen {formatAmount(order.paidAmount ?? 0)} ₺</span>
                                                <span className="text-muted-foreground"> · </span>
                                                <span className="text-foreground">Kalan {formatAmount(order.remainingAmount ?? order.totalPrice)} ₺</span>
                                            </p>
                                        )}

                                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                                            <span>{order.createdByUserName} · {formatElapsed(order.createdAt, now)}</span>
                                            <span>{order.orderItems.length} ürün</span>
                                        </div>

                                        {/* Masayı Taşı · Ödeme Al — admin masa paneliyle aynı sıra.
                                            "Siparişi İptal Et" kasiyer rolüne kapalı (/order/cancel); "Masayı Taşı" yetkiye bağlı. */}
                                        <div className="mt-auto flex gap-2">
                                            {permissions.canTransferTables && (
                                                <Button
                                                    variant="secondary"
                                                    size="touch"
                                                    onClick={() => setTransferSourceOrder(order)}
                                                    className="min-w-0 flex-1 basis-0 px-2"
                                                >
                                                    Masayı taşı
                                                </Button>
                                            )}
                                            <Button
                                                variant="primary"
                                                size="touch"
                                                onClick={() => setSelectedOrder(order)}
                                                className="min-w-0 flex-1 basis-0 px-2"
                                            >
                                                Ödeme al
                                            </Button>
                                        </div>
                                    </Card>
                                ))}
                            </div>
                        )}
                    </QueryState>
                </section>

                {/* Sağ: Vardiya işlemleri */}
                <section aria-labelledby="cashier-txn-title" className="shrink-0 border-t border-border p-4 sm:p-6 lg:w-72 lg:overflow-y-auto lg:border-t-0 lg:border-l xl:w-80">
                    <h2 id="cashier-txn-title" className="mb-4 text-title font-semibold text-foreground">Vardiya işlemleri</h2>

                    {shiftLoad.error != null && (
                        <InlineError size="touch"
                            message="Vardiya özeti yüklenemedi."
                            onRetry={() => void shiftLoad.reload()}
                            retrying={shiftLoad.refreshing || shiftLoad.status === 'loading'}
                            className="mb-4"
                        />
                    )}

                    {shiftLoad.status === 'loading' ? (
                        <div role="status" aria-label="Yükleniyor" className="space-y-3">
                            {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-14 rounded-xl" />)}
                        </div>
                    ) : shiftFailed ? null : shiftTransactions.length === 0 ? (
                        <p className="text-body text-muted-foreground">Bu vardiyada henüz işlem yok.</p>
                    ) : (
                        <ul className="-mx-2 divide-y divide-border">
                            {shiftTransactions.map(txn => (
                                <li key={txn.id}>
                                    <button
                                        type="button"
                                        onClick={() => setSelectedTransaction(txn)}
                                        aria-label={`${txn.tableName || 'Masa'} işleminin detayı`}
                                        className="flex min-h-14 w-full items-center gap-3 rounded-lg px-2 py-3 text-left outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
                                    >
                                        <span className="shrink-0 rounded-md bg-muted px-2 py-1.5 text-xs font-medium tabular-nums text-muted-foreground">
                                            {formatTime(txn.createdAt)}
                                        </span>
                                        <span className="min-w-0 flex-1">
                                            <span className="block truncate text-body font-semibold text-foreground">
                                                {txn.tableName || 'Masa —'}
                                            </span>
                                            <span className="block truncate text-xs text-muted-foreground">
                                                {[formatShortName(txn.createdByUserName), `${txn.itemCount} ürün`].filter(Boolean).join(' · ')}
                                            </span>
                                        </span>
                                        <span className="flex shrink-0 flex-col items-end gap-1">
                                            <PaymentMethodBadge method={txn.method} />
                                            <span className="font-serif text-body font-bold tabular-nums text-foreground">{formatAmount(txn.amount)} ₺</span>
                                        </span>
                                        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            </div>
            )}

            {/* Ödeme paneli: hazırlık (bölme, indirim, nakit) varken dışarı dokunma ve Escape kapatmaz. */}
            {selectedOrder && (
                <Modal onClose={closePayment} dirty={paymentDirty} overlayClassName={SHEET_OVERLAY}>
                    <ModalPanel className={cn(SHEET_PANEL, 'w-full sm:w-190 lg:w-240')}>
                        <ModalTitle className="sr-only">
                            {selectedOrder.tableName ? `${selectedOrder.tableName} · Ödeme` : 'Ödeme'}
                        </ModalTitle>
                        <PaymentPanel
                            order={selectedOrder}
                            onClose={closePayment}
                            onComplete={handlePaymentComplete}
                            canDiscount={permissions.canApplyDiscount}
                            maxDiscountPercent={permissions.maxDiscountPercent}
                            onDirtyChange={setPaymentDirty}
                        />
                    </ModalPanel>
                </Modal>
            )}

            {/* İşlem detay paneli */}
            {selectedTransaction && (
                <Modal onClose={() => setSelectedTransaction(null)} overlayClassName={SHEET_OVERLAY}>
                    <ModalPanel className={cn(SHEET_PANEL, 'w-full sm:w-110')}>
                        <TransactionDetailPanel
                            transaction={selectedTransaction}
                            onClose={() => setSelectedTransaction(null)}
                        />
                    </ModalPanel>
                </Modal>
            )}

            {/* Masayı Taşı modalı */}
            {transferSourceOrder && (() => {
                const sourceTable = tables.find(t => t.id === transferSourceOrder.tableId);
                if (!sourceTable) return null;
                return (
                    <TableTransferModal
                        sourceTable={sourceTable}
                        tables={tables}
                        onClose={() => setTransferSourceOrder(null)}
                        onDone={async () => {
                            setTransferSourceOrder(null);
                            await ordersLoad.reload();
                            await tableService.getTables().then(setTables).catch(() => {});
                        }}
                    />
                );
            })()}
        </>
    );
}

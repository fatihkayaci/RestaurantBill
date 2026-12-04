import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { RbCalendar, RbPhone, RbQrCode, RbTable, RbUser } from '@/components/icons';
import { Button } from '@/components/ui/button';
import PhoneOrderSheet from '@/features/delivery/components/PhoneOrderSheet';
import { tableService } from '@/features/tables/api/tableService';
import type { Table } from '@/features/tables/types';
import type { ItemsReadyEvent } from '@/features/orders/types';
import { customerRequestService } from '@/features/customerSite/api/customerRequestService';
import { RESERVATION_CONFIRMED, RESERVATION_PENDING, type OrderRequest, type StaffReservation } from '@/features/customerSite/types';
import { countRequestsByTable, useOrderRequestSignals } from '@/features/customerSite/useOrderRequestSignals';
import { userService } from '@/features/users/api/userService';
import { ALL_WAITER_PERMISSIONS, waiterPermissionsOf, type User, type WaiterPermissions } from '@/features/users/types';
import { prefetchWaiterMenu } from '@/features/products/api/waiterMenuCache';
import { createHubConnection } from '@/lib/signalrConnection';
import { formatPrice } from '@/lib/format';
import { cn } from '@/lib/utils';
import { getApiErrorMessage } from '@/lib/apiError';
import { Chip, SegmentedControl } from '@/components/ui/chip';
import { InlineError, PageError } from '@/components/ui/page-state';
import { Skeleton } from '@/components/ui/skeleton';
import CustomerOrderRequests from './components/CustomerOrderRequests';
import TableWorkspace, { type WorkspaceView } from './components/TableWorkspace';
import WaiterTableCard from './components/WaiterTableCard';
import { DraggableTable, TableDragTransferProvider } from '@/features/tables/components/TableDragTransfer';
import WaiterReservations from './components/WaiterReservations';
import WaiterAccount from './components/WaiterAccount';
import { STATE_STYLE, tableState, useSplitLayout, type TableState } from './waiterUi';
import { ITEMS_READY_EVENT, OPEN_TABLE_EVENT, TABLE_ALERT_EVENT, type TableAlertDetail, type TableAlertKind } from './waiterEvents';
import { hasDraft } from './orderDraft';

type Tab = 'tables' | 'qr' | 'reservations' | 'account';
const TABS: Tab[] = ['tables', 'qr', 'reservations', 'account'];
type Filter = 'all' | TableState;

// Mutfaktan "ürün hazır" gelen masanın kartı bu süre boyunca (ya da masa açılana kadar) vurgulanır.
const READY_HIGHLIGHT_MS = 3 * 60 * 1000;
// QR'dan garson çağrısı / hesap isteği gelen masanın kartı bu süre boyunca (ya da masa açılana kadar) yanar.
const TABLE_ALERT_MS = 10 * 60 * 1000;

const FILTERS: { key: Filter; label: string }[] = [
    { key: 'all', label: 'Hepsi' },
    { key: 'free', label: 'Boş' },
    { key: 'occ', label: 'Dolu' },
    { key: 'bill', label: 'Hesap' },
    { key: 'res', label: 'Rezerve' },
];

function todayIso(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Garson ekranı: telefonda Masalar / QR talepleri / Rezervasyon / Hesabım sekmeleri ve tam ekran masa
// görünümü; 1024px ve üstünde solda masa ızgarası, sağda masa paneli.
export default function WaiterTablesPage() {
    const split = useSplitLayout();
    const [params, setParams] = useSearchParams();
    const tabParam = params.get('tab') as Tab | null;
    const tab: Tab = tabParam && TABS.includes(tabParam) ? tabParam : 'tables';
    const setTab = (next: Tab) => setParams(next === 'tables' ? {} : { tab: next }, { replace: true });

    const [tables, setTables] = useState<Table[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadFailed, setLoadFailed] = useState(false);
    const [user, setUser] = useState<User | null>(null);
    const [permissions, setPermissions] = useState<WaiterPermissions>(ALL_WAITER_PERMISSIONS);
    const [tablesError, setTablesError] = useState<unknown>(null);
    const [orderRequests, setOrderRequests] = useState<OrderRequest[]>([]);
    // QR talepleri / rezervasyonlar alınamadıysa hata: "bekleyen yok" ile karışmasın.
    const [requestsError, setRequestsError] = useState<unknown>(null);
    const [reservations, setReservations] = useState<StaffReservation[]>([]);
    const [reservationsLoading, setReservationsLoading] = useState(true);
    const [reservationsError, setReservationsError] = useState<unknown>(null);
    const [regionId, setRegionId] = useState<string>('all');
    const [filter, setFilter] = useState<Filter>('all');
    const [selected, setSelected] = useState<{ id: string; view: WorkspaceView } | null>(null);
    const [now, setNow] = useState(() => Date.now());
    // Hazır ürünü olan masalar: tableId → bildirimin geldiği an.
    const [readyAt, setReadyAt] = useState<Map<string, number>>(() => new Map());
    // QR'dan garson çağıran / hesap isteyen masalar: tableId → tür ve an.
    const [tableAlerts, setTableAlerts] = useState<Map<string, { kind: TableAlertKind; at: number }>>(() => new Map());
    // "Telefon siparişi" penceresi (yalnızca yetkili garson).
    const [phoneOrderOpen, setPhoneOrderOpen] = useState(false);

    const loadTables = useCallback(() => {
        tableService.getTables()
            .then(t => { setTables(t); setLoadFailed(false); setTablesError(null); })
            .catch(err => { console.error(err); setLoadFailed(true); setTablesError(err); })
            .finally(() => setLoading(false));
    }, []);

    const loadRequests = useCallback(() => {
        customerRequestService.getPendingOrderRequests()
            .then(list => { setOrderRequests(list); setRequestsError(null); })
            .catch(err => { console.error(err); setRequestsError(err); });
    }, []);

    const loadReservations = useCallback(() => {
        customerRequestService.getReservations()
            .then(list => { setReservations(list); setReservationsError(null); })
            .catch(err => { console.error(err); setReservationsError(err); })
            .finally(() => setReservationsLoading(false));
    }, []);

    useEffect(() => {
        loadTables();
        loadRequests();
        loadReservations();
        userService.getCurrentUser()
            .then(u => { setUser(u); setPermissions(waiterPermissionsOf(u)); })
            .catch(console.error);
    }, [loadTables, loadRequests, loadReservations]);

    // Menü masalar ekranındayken önceden çekilir; "Ürün ekle" açılınca beklemeden gelir.
    // Uygulamaya geri dönülünce (odak) menü ve masalar tazelenir. Masaların yeniden çizilmesi
    // kartlardaki "Taslak" rozetlerini de sessionStorage'dan yeniden okutur.
    useEffect(() => {
        prefetchWaiterMenu();
        const onFocus = () => { prefetchWaiterMenu(); loadTables(); };
        window.addEventListener('focus', onFocus);
        return () => window.removeEventListener('focus', onFocus);
    }, [loadTables]);

    // Süreler ve gecikme rozetleri için: saat her 30 sn, masalar her dakika tazelenir.
    useEffect(() => {
        const tick = setInterval(() => setNow(Date.now()), 30000);
        const refresh = setInterval(loadTables, 60000);
        return () => { clearInterval(tick); clearInterval(refresh); };
    }, [loadTables]);

    const reloadTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const scheduleReload = useCallback(() => {
        if (reloadTimer.current) clearTimeout(reloadTimer.current);
        reloadTimer.current = setTimeout(loadTables, 400);
    }, [loadTables]);

    const patchTable = useCallback((tableId: string, patch: Partial<Table>) => {
        setTables(prev => prev.map(t => t.id === tableId ? { ...t, ...patch } : t));
    }, []);

    useEffect(() => {
        const { connection, stop } = createHubConnection('/table-hub');
        connection.on('TableStatusChanged', (tableId: string, status: number) => {
            patchTable(tableId, status === 2
                ? { status }
                : { status, billRequestedAt: null, activeOrderTotal: 0, occupiedSince: null, overdueItemCount: 0 });
            scheduleReload();
        });
        connection.on('OrderUpdated', (tableId: string, totalPrice: number, createdByUserName: string) => {
            patchTable(tableId, { activeOrderTotal: totalPrice, createdByUserName });
        });
        connection.on('OrderClosed', scheduleReload);
        connection.on('BillRequestChanged', (tableId: string, billRequestedAt: string | null) => {
            patchTable(tableId, { billRequestedAt });
        });
        connection.on('CustomerRequestsChanged', () => { loadRequests(); loadReservations(); });
        connection.on('TableQrLockChanged', (tableId: string, locked: boolean) => {
            patchTable(tableId, { qrOrderingLocked: locked });
        });
        let cancelled = false;
        connection.start().catch(err => { if (!cancelled) console.error('SignalR:', err); });
        return () => {
            cancelled = true;
            stop();
            if (reloadTimer.current) clearTimeout(reloadTimer.current);
        };
    }, [patchTable, scheduleReload, loadRequests, loadReservations]);

    const clearReady = useCallback((tableId: string) => {
        setReadyAt(prev => {
            if (!prev.has(tableId)) return prev;
            const next = new Map(prev);
            next.delete(tableId);
            return next;
        });
        setTableAlerts(prev => {
            if (!prev.has(tableId)) return prev;
            const next = new Map(prev);
            next.delete(tableId);
            return next;
        });
    }, []);

    // Başlıktaki ItemReadyAlerts: bildirim gelince kartı vurgula, toast'taki "Masaya git" ile masayı aç.
    useEffect(() => {
        const onItemsReady = (e: Event) => {
            const { tableId } = (e as CustomEvent<ItemsReadyEvent>).detail;
            setReadyAt(prev => new Map(prev).set(tableId, Date.now()));
        };
        const onTableAlert = (e: Event) => {
            const { tableId, kind } = (e as CustomEvent<TableAlertDetail>).detail;
            setTableAlerts(prev => new Map(prev).set(tableId, { kind, at: Date.now() }));
        };
        const onOpenTable = (e: Event) => {
            const tableId = (e as CustomEvent<string>).detail;
            setSelected({ id: tableId, view: 'detail' });
            clearReady(tableId);
        };
        window.addEventListener(ITEMS_READY_EVENT, onItemsReady);
        window.addEventListener(OPEN_TABLE_EVENT, onOpenTable);
        window.addEventListener(TABLE_ALERT_EVENT, onTableAlert);
        return () => {
            window.removeEventListener(ITEMS_READY_EVENT, onItemsReady);
            window.removeEventListener(OPEN_TABLE_EVENT, onOpenTable);
            window.removeEventListener(TABLE_ALERT_EVENT, onTableAlert);
        };
    }, [clearReady]);

    // ── Türetilmiş veriler ──
    const regions = useMemo(() => {
        const list: { id: string; name: string; count: number }[] = [];
        for (const t of tables) {
            const r = list.find(x => x.id === t.regionId);
            if (r) r.count++;
            else list.push({ id: t.regionId, name: t.regionName, count: 1 });
        }
        return list;
    }, [tables]);
    const activeRegion = regionId !== 'all' && regions.some(r => r.id === regionId) ? regionId : 'all';
    const inRegion = tables.filter(t => activeRegion === 'all' || t.regionId === activeRegion);
    const visible = inRegion.filter(t => filter === 'all' || tableState(t) === filter);

    const openTotal = tables.filter(t => t.status === 2).reduce((sum, t) => sum + t.activeOrderTotal, 0);
    const occupied = tables.filter(t => t.status === 2).length;
    const overdueCount = tables.reduce((sum, t) => sum + (t.overdueItemCount ?? 0), 0);

    const qrByTable = useMemo(() => countRequestsByTable(orderRequests), [orderRequests]);
    // Onaylanan/reddedilen masanın bildirimi kendiliğinden kapanır.
    useOrderRequestSignals(orderRequests);

    const reservationLabel = useMemo(() => {
        const map = new Map<string, string>();
        const today = todayIso();
        for (const r of reservations) {
            if (r.status !== RESERVATION_CONFIRMED || r.date !== today || map.has(r.tableId)) continue;
            map.set(r.tableId, `${r.time} · ${r.guestName}${r.partySize ? `, ${r.partySize} kişi` : ''}`);
        }
        return map;
    }, [reservations]);

    const pendingReservations = reservations.filter(r => r.status === RESERVATION_PENDING).length;
    const selectedTable = selected ? tables.find(t => t.id === selected.id) ?? null : null;

    const hasReadyItems = (tableId: string) => {
        const at = readyAt.get(tableId);
        return at !== undefined && now - at < READY_HIGHLIGHT_MS;
    };

    const tableAlertOf = (tableId: string): TableAlertKind | null => {
        const alert = tableAlerts.get(tableId);
        return alert && now - alert.at < TABLE_ALERT_MS ? alert.kind : null;
    };

    // Masaya dokununca hangi ekran açılır? En sık iş "ürün eklemek" olduğu için boş ve dolu masa
    // doğrudan ürün eklemeyi açar (oradan "Masa detayı · Hesap" tek dokunuş). Detay açılan durumlar:
    //   - mutfaktan hazır ürün gelmiş: garson önce neyi götüreceğini görsün,
    //   - hesap istenmiş: sıradaki iş ödeme,
    //   - rezerve masa (status 3): "Müşteri geldi" / rezervasyon iptali detayda,
    //   - sipariş alma yetkisi yok.
    //   - onay bekleyen QR sipariş ya da QR'dan çağrı/hesap isteği var: talep ve masa durumu detayda,
    const initialViewFor = (table: Table): WorkspaceView => {
        if (!permissions.canTakeOrders || hasReadyItems(table.id)) return 'detail';
        if ((qrByTable.get(table.id) ?? 0) > 0 || tableAlertOf(table.id)) return 'detail';
        if (table.status === 1) return 'add';
        if (table.status === 2 && !table.billRequestedAt) return 'add';
        return 'detail';
    };

    const openTable = (table: Table) => {
        const view = initialViewFor(table);
        clearReady(table.id);
        // Telefonda tam ekran, tablette sağ panelde açılır. Tablette seçili masaya tekrar dokunmak paneli kapatır.
        if (split) {
            setSelected(prev => (prev?.id === table.id ? null : { id: table.id, view }));
            return;
        }
        setSelected({ id: table.id, view });
    };

    const regionNames = (user?.regionIds ?? [])
        .map(id => regions.find(r => r.id === id)?.name)
        .filter((n): n is string => !!n);

    // Masalar hiç alınamadı (ekranda liste yok): sayılar ve "masa yok" yerine hata + Tekrar dene.
    const tablesFailed = !loading && loadFailed && tables.length === 0;
    // Sayaçlar ("Hepsi 12", "0 ₺ açık hesap") yalnız veri geldiyse çizilir.
    const tablesReady = !loading && !tablesFailed;
    const retryTables = () => { setLoading(true); loadTables(); };

    // ── Parçalar ──
    const regionTabs = regions.length > 1 && (
        <SegmentedControl
            label="Bölge"
            size="touch"
            value={activeRegion}
            onChange={setRegionId}
            options={[{ id: 'all', name: 'Tümü', count: tables.length }, ...regions].map(r => ({ value: r.id, label: r.name, count: r.count }))}
            className="flex-nowrap overflow-x-auto [scrollbar-width:none]"
        />
    );

    const filterChips = (
        <div role="group" aria-label="Masa durumu" className="-mx-4 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:px-0" style={{ scrollbarWidth: 'none' }}>
            {FILTERS.map(f => {
                const count = f.key === 'all' ? inRegion.length : inRegion.filter(t => tableState(t) === f.key).length;
                return (
                    <Chip key={f.key} size="touch" selected={filter === f.key} count={tablesReady ? count : undefined} onClick={() => setFilter(f.key)}>
                        {f.key !== 'all' && <span className={cn('size-2 rounded-full', STATE_STYLE[f.key].dot)} aria-hidden="true" />}
                        {f.label}
                    </Chip>
                );
            })}
        </div>
    );

    // Özet kutuları nötr kart; yalnız gecikme varken kırmızı uyarı tonu.
    // Telefonla gelen paket/gel al siparişi: yetkili garsonda masalar ekranının üstünde. Paket panosunu göremez;
    // sipariş girilince mutfağa gider, sonrasını kasa/yönetici izler.
    const phoneOrderButton = permissions.canTakePhoneOrders ? (
        <Button variant="secondary" size="touch" className="h-11" onClick={() => setPhoneOrderOpen(true)}>
            <RbPhone aria-hidden="true" />Telefon siparişi
        </Button>
    ) : null;
    const phoneOrderSheet = phoneOrderOpen ? <PhoneOrderSheet onClose={() => setPhoneOrderOpen(false)} /> : null;

    const summaryTiles = !tablesReady ? (
        <div role="status" aria-label="Özet yükleniyor" className="grid grid-cols-3 gap-2">
            {[0, 1, 2].map(i => <Skeleton key={i} className="h-15 rounded-xl" />)}
        </div>
    ) : (
        <div className="grid grid-cols-3 gap-2">
            <div className="flex flex-col rounded-xl border border-border bg-card px-3 py-2">
                <span className="text-title font-bold tabular-nums text-foreground">{formatPrice(openTotal)} ₺</span>
                <span className="text-xs text-muted-foreground">açık hesap</span>
            </div>
            <div className="flex flex-col rounded-xl border border-border bg-card px-3 py-2">
                <span className="text-title font-bold tabular-nums text-foreground">{occupied}<span className="text-label font-medium text-muted-foreground"> / {tables.length}</span></span>
                <span className="text-xs text-muted-foreground">dolu masa</span>
            </div>
            <div className={cn('flex flex-col rounded-xl border px-3 py-2', overdueCount > 0 ? 'border-rb-red/30 bg-rb-red-bg text-rb-red' : 'border-border bg-card text-muted-foreground')}>
                <span className={cn('text-title font-bold tabular-nums', overdueCount === 0 && 'text-foreground')}>{overdueCount}</span>
                <span className="text-xs">geciken ürün</span>
            </div>
        </div>
    );

    const emptyMessage = tablesFailed ? (
        <PageError size="touch"
            title="Masalar yüklenemedi"
            message={getApiErrorMessage(tablesError, 'Bağlantınızı kontrol edip tekrar deneyin.')}
            onRetry={retryTables}
        />
    ) : (
        <p className="py-12 text-center text-body text-muted-foreground">
            {tables.length === 0 ? 'Size atanmış masa yok.' : 'Bu filtrede masa yok.'}
        </p>
    );

    // Dolu masa başka masanın üstüne sürüklenince taşı / birleştir / yer değiştir sorulur (yetkisi olan garsona).
    const card = (t: Table) => (
        <DraggableTable key={t.id} table={t} className="grid">
        <WaiterTableCard
            table={t}
            now={now}
            large={split}
            selected={split && selected?.id === t.id}
            qrCount={qrByTable.get(t.id) ?? 0}
            reservationLabel={reservationLabel.get(t.id)}
            ready={hasReadyItems(t.id)}
            called={tableAlertOf(t.id) === 'call'}
            billAlert={tableAlertOf(t.id) === 'bill'}
            draft={hasDraft(t.id)}
            onClick={() => openTable(t)}
        />
        </DraggableTable>
    );

    const tablesGrid = loading ? (
        <div role="status" aria-label="Masalar yükleniyor" className="grid grid-cols-2 gap-2.5 lg:grid-cols-[repeat(auto-fill,minmax(190px,1fr))] lg:gap-3">
            {[...Array(8)].map((_, i) => <Skeleton key={i} className="h-32 rounded-2xl" />)}
        </div>
    ) : visible.length === 0 ? emptyMessage : split && activeRegion === 'all' && regions.length > 1 ? (
        <div className="flex flex-col gap-5">
            {regions.map(r => {
                const list = visible.filter(t => t.regionId === r.id);
                if (list.length === 0) return null;
                return (
                    <section key={r.id} className="flex flex-col gap-2.5">
                        <h2 className="font-serif text-heading font-bold text-foreground">{r.name}</h2>
                        <div className="grid grid-cols-[repeat(auto-fill,minmax(190px,1fr))] gap-3">{list.map(card)}</div>
                    </section>
                );
            })}
        </div>
    ) : (
        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-[repeat(auto-fill,minmax(190px,1fr))] lg:gap-3">{visible.map(card)}</div>
    );

    const canDragTransfer = permissions.canTransferAndReserve && tables.some(t => t.status === 2) && tables.length > 1;
    const tablesBody = (
        <TableDragTransferProvider tables={tables} enabled={canDragTransfer} onDone={loadTables}>
            {/* Liste ekrandayken yenileme başarısız: masalar kalır, üstte şerit. */}
            {!loading && loadFailed && tables.length > 0 && (
                <InlineError size="touch" message="Masalar yenilenemedi; gördüğünüz bilgi eski olabilir." onRetry={loadTables} className="mb-3" />
            )}
            {tablesGrid}
            {canDragTransfer && !loading && visible.length > 0 && (
                <p className="mt-3 text-center text-xs text-muted-foreground">
                    İpucu: dolu masayı basılı tutup başka masanın üstüne bırakın; taşıma, birleştirme ya da yer değiştirme sorulur.
                </p>
            )}
        </TableDragTransferProvider>
    );

    const otherTab = (
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] lg:px-8">
            {tab === 'qr' && (
                requestsError != null && orderRequests.length === 0 ? (
                    <PageError size="touch"
                        title="QR talepleri yüklenemedi"
                        message={getApiErrorMessage(requestsError, 'Bağlantınızı kontrol edip tekrar deneyin.')}
                        onRetry={loadRequests}
                    />
                ) : orderRequests.length === 0 ? (
                    <div className="flex flex-col items-center gap-2 py-16 text-center">
                        <RbQrCode className="size-10 text-muted-foreground" aria-hidden="true" />
                        <p className="font-serif text-heading font-bold text-foreground">Bekleyen QR sipariş yok</p>
                        <p className="text-body text-muted-foreground">Müşteri masadaki QR'dan sipariş verince burada onayınızı bekler.</p>
                    </div>
                ) : (
                    <CustomerOrderRequests
                        requests={orderRequests}
                        onChanged={() => { loadRequests(); loadTables(); }}
                        canDecide={permissions.canTransferAndReserve}
                    />
                )
            )}
            {tab === 'reservations' && (
                <WaiterReservations
                    reservations={reservations}
                    loading={reservationsLoading}
                    error={reservationsError}
                    onRetry={() => { setReservationsLoading(true); loadReservations(); }}
                    canDecide={permissions.canTransferAndReserve}
                    onChanged={() => { loadReservations(); loadTables(); }}
                />
            )}
            {tab === 'account' && <WaiterAccount user={user} permissions={permissions} regionNames={regionNames} />}
        </div>
    );

    const navItems: { key: Tab; label: string; icon: ReactNode; badge?: number }[] = [
        { key: 'tables', label: 'Masalar', icon: <RbTable className="size-5.5" aria-hidden="true" /> },
        { key: 'qr', label: 'QR talepleri', icon: <RbQrCode className="size-5.5" aria-hidden="true" />, badge: orderRequests.length },
        { key: 'reservations', label: 'Rezervasyon', icon: <RbCalendar className="size-5.5" aria-hidden="true" />, badge: pendingReservations },
        { key: 'account', label: 'Hesabım', icon: <RbUser className="size-5.5" aria-hidden="true" /> },
    ];

    // ── Tablet ──
    if (split) {
        return (
            <div className="flex min-h-0 flex-1 flex-col">
                <div className="flex shrink-0 items-center gap-4 border-b border-border px-6 py-2.5">
                    <nav aria-label="Garson menüsü" className="flex gap-1">
                        {navItems.map(n => (
                            <button
                                key={n.key}
                                type="button"
                                aria-current={tab === n.key ? 'page' : undefined}
                                onClick={() => setTab(n.key)}
                                className={cn(
                                    'inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-body font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                                    tab === n.key ? 'bg-selected text-selected-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                                )}
                            >
                                {n.label}
                                {!!n.badge && <span className="min-w-5 rounded-full bg-rb-red px-1.5 text-center text-xs font-semibold tabular-nums text-rb-red-foreground">{n.badge}</span>}
                            </button>
                        ))}
                    </nav>
                    {tablesReady ? (
                        <div className="ml-auto flex items-center gap-5 text-label text-muted-foreground">
                            <span><strong className="text-body text-foreground tabular-nums">{formatPrice(openTotal)} ₺</strong> açık hesap</span>
                            <span><strong className="text-body text-foreground tabular-nums">{occupied}/{tables.length}</strong> dolu</span>
                            <span className={overdueCount > 0 ? 'text-rb-red' : ''}><strong className="text-body tabular-nums">{overdueCount}</strong> gecikme</span>
                        </div>
                    ) : <Skeleton className="ml-auto h-5 w-72" />}
                    {tab === 'tables' && phoneOrderButton}
                </div>
                {tab === 'tables' ? (
                    <div className="flex min-h-0 flex-1">
                        <main className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-y-auto px-6 pt-4 pb-8">
                            <div className="flex flex-wrap items-center gap-3">
                                {regionTabs}
                                <div className="ml-auto">{filterChips}</div>
                            </div>
                            {tablesBody}
                        </main>
                        <aside aria-label="Masa paneli" className="flex w-[440px] shrink-0 flex-col border-l border-border xl:w-[480px]">
                            {selectedTable ? (
                                <TableWorkspace
                                    key={selectedTable.id}
                                    table={selectedTable}
                                    tables={tables}
                                    permissions={permissions}
                                    variant="panel"
                                    initialView={selected!.view}
                                    now={now}
                                    onClose={() => setSelected(null)}
                                    onTablePatch={patchTable}
                                    onRefreshTables={loadTables}
                                    orderRequests={orderRequests.filter(r => r.tableId === selectedTable.id)}
                                    onOrderRequestsChanged={() => { loadRequests(); loadTables(); }}
                                />
                            ) : (
                                <div className="flex flex-1 flex-col items-center justify-center gap-2 px-10 text-center">
                                    <RbTable className="size-10 text-muted-foreground" aria-hidden="true" />
                                    <p className="font-serif text-heading font-bold text-foreground">Masa seçin</p>
                                    <p className="text-body text-muted-foreground">Soldan bir masaya dokunun; sipariş, ödeme ve taşıma burada açılır.</p>
                                </div>
                            )}
                        </aside>
                    </div>
                ) : otherTab}
                {phoneOrderSheet}
            </div>
        );
    }

    // ── Telefon ──
    return (
        <div className="flex min-h-0 flex-1 flex-col">
            {tab === 'tables' ? (
                <div className="flex min-h-0 flex-1 flex-col">
                    <header className="flex shrink-0 flex-col gap-2.5 px-4 pt-3 pb-2">
                        {phoneOrderButton && <div className="flex justify-end">{phoneOrderButton}</div>}
                        {summaryTiles}
                        {regionTabs}
                        {filterChips}
                    </header>
                    {/* Alt boşluk: son sıra kartlar alt menünün dibinde sıkışmasın (çentikli telefonda güvenli alan da eklenir). */}
                    <main className="min-h-0 flex-1 overflow-y-auto px-4 pt-1 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">{tablesBody}</main>
                </div>
            ) : otherTab}

            <nav aria-label="Garson menüsü" className="grid shrink-0 grid-cols-4 border-t border-border bg-card px-2 pt-1.5 pb-[max(10px,env(safe-area-inset-bottom))]">
                {navItems.map(n => {
                    const on = tab === n.key;
                    return (
                        <button
                            key={n.key}
                            type="button"
                            aria-current={on ? 'page' : undefined}
                            onClick={() => setTab(n.key)}
                            className={cn('flex min-h-13 flex-col items-center justify-center gap-0.5 rounded-lg text-xs outline-none focus-visible:ring-3 focus-visible:ring-ring/50', on ? 'font-bold text-foreground' : 'font-medium text-muted-foreground')}
                        >
                            <span className={cn('relative flex rounded-full px-4.5 py-1', on && 'bg-selected text-selected-foreground')}>
                                {n.icon}
                                {!!n.badge && (
                                    <span className="absolute -top-0.5 right-1.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-rb-red px-1 text-xs font-semibold tabular-nums text-rb-red-foreground">
                                        {n.badge}
                                    </span>
                                )}
                            </span>
                            {n.label}
                        </button>
                    );
                })}
            </nav>

            {selectedTable && (
                <div className="fixed inset-0 z-40 animate-in slide-in-from-right duration-200">
                    <TableWorkspace
                        key={selectedTable.id}
                        table={selectedTable}
                        tables={tables}
                        permissions={permissions}
                        variant="screen"
                        initialView={selected!.view}
                        now={now}
                        onClose={() => setSelected(null)}
                        onTablePatch={patchTable}
                        onRefreshTables={loadTables}
                        orderRequests={orderRequests.filter(r => r.tableId === selectedTable.id)}
                        onOrderRequestsChanged={() => { loadRequests(); loadTables(); }}
                    />
                </div>
            )}
            {phoneOrderSheet}
        </div>
    );
}

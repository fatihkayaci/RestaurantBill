import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import BillHintBadge from '@/features/tables/components/BillHintBadge';
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import type { Table, Reservation } from "@/features/tables/types";
import type { Order, OrderItem } from "@/features/orders/types";
import type { Product } from "@/features/products/types";
import type { Category } from "@/features/categories/types";
import type { Region } from "@/features/regions/types";
import { tableService } from "@/features/tables/api/tableService";
import { orderService } from "@/features/orders/api/orderService";
import { productService } from "@/features/products/api/productService";
import { categoryService } from "@/features/categories/api/categoryService";
import { regionService } from "@/features/regions/api/regionService";
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Chip, chipVariants } from '@/components/ui/chip';
import { Field } from '@/components/ui/field';
import { Input, NativeSelect, Textarea } from '@/components/ui/input';
import { Modal, ModalBody, ModalFooter, ModalHeader, ModalPanel, ModalTitle } from '@/components/ui/modal';
import { PageHeader } from '@/components/ui/page-header';
import { InlineError, PageError } from '@/components/ui/page-state';
import { QueryState } from '@/components/ui/query-state';
import { Skeleton, SkeletonCards, SkeletonList } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useLoader } from '@/lib/useLoader';
import { Check, X, Image as ImageIcon, Layers, Lock, Minus, Plus, MoreHorizontal, Unlock, Ban, ChevronDown } from 'lucide-react';
import { RbClock, RbPencil, RbPlus, RbQrCode, RbReceipt, RbSearch, RbServiceBell, RbTable, RbTrash } from '@/components/icons';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { SortModeButton } from '@/components/dnd/SortMode';
import { DraggableTable, TableDragTransferProvider } from '@/features/tables/components/TableDragTransfer';
import TableOrderPanel from './components/TableOrderPanel';
import { EmptyState, SearchEmptyState } from '@/components/ui/empty-state';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { cn } from "@/lib/utils";
import axios from "axios";
import { createHubConnection } from "@/lib/signalrConnection";
import PaymentPanel from '../cashier/components/PaymentPanel';
import CancelOrderItemDialog from '@/features/orders/components/CancelOrderItemDialog';
import { TakeawayBadge } from '@/features/orders/components/TakeawayBadge';
import TableTransferModal from '@/features/tables/components/TableTransferModal';
import TableQrModal from '@/features/tables/components/TableQrModal';
import BulkTableQrModal from '@/features/tables/components/BulkTableQrModal';
import BulkTableCreateModal from '@/features/tables/components/BulkTableCreateModal';
import { incrementTableName } from '@/features/tables/tableNames';
import { REGION_SUGGESTIONS } from '@/features/regions/constants';
import { SuggestedChips } from '@/components/ui/suggested-chips';
import CustomerOrderRequests from '../waiter/components/CustomerOrderRequests';
import { customerRequestService } from '@/features/customerSite/api/customerRequestService';
import type { OrderRequest } from '@/features/customerSite/types';
import { countRequestsByTable, useOrderRequestSignals } from '@/features/customerSite/useOrderRequestSignals';
import { TABLE_ALERT_EVENT, type TableAlertDetail, type TableAlertKind } from '../waiter/waiterEvents';
import { formatPrice, formatElapsed, formatTime } from '@/lib/format';
import { foldSearch } from '@/features/delivery/deliveryText';
import { getApiErrorMessage } from '@/lib/apiError';
import { setMenuService } from '@/features/setMenus/api/setMenuService';
import type { SetMenu } from '@/features/setMenus/types';
import SetMenuSheet from '../waiter/components/SetMenuSheet';
import { sendToKitchen, type SetLineToSend } from '../waiter/sendOrder';
import {
    addOneSet, addSet, defaultSelections, mergeSetLines, removeOneSet, selectionsToSend, setUnitPrice, updateSetLine,
    type SetCartLine,
} from '../waiter/setMenuCart';
import TableSetMenuRow from './components/TableSetMenuRow';

type PanelTab = 'orders' | 'new-order' | 'reservation';

/** Masa panelinin ürün seçicisinde sanal "Menüler" çipi (kategori kimlikleri GUID, çakışmaz). */
const SET_MENUS_CHIP = 'set-menus';

/** Menü seçim penceresi: lineId null ise yeni satır, doluysa o satırın düzenlemesi. */
interface SetPicker { setMenuId: string; lineId: string | null; }

const ORDER_ITEM_STATUS_LABELS: Record<number, string> = {
    1: "Bekliyor", 2: "Hazırlanıyor", 3: "Hazır", 4: "Servis Edildi",
};
const ORDER_ITEM_STATUS_TEXT_COLOR: Record<number, string> = {
    1: "text-rb-amber", 2: "text-rb-orange", 3: "text-rb-green", 4: "text-muted-foreground",
};
// Siparişler listesindeki durum çipleri: yazı rengi ORDER_ITEM_STATUS_TEXT_COLOR, zemin aynı tonun açığı.
const ORDER_ITEM_STATUS_CHIP: Record<number, string> = {
    1: `bg-rb-amber-bg ${ORDER_ITEM_STATUS_TEXT_COLOR[1]}`,
    2: `bg-rb-orange-bg ${ORDER_ITEM_STATUS_TEXT_COLOR[2]}`,
    3: `bg-rb-green-bg ${ORDER_ITEM_STATUS_TEXT_COLOR[3]}`,
    4: `bg-muted ${ORDER_ITEM_STATUS_TEXT_COLOR[4]}`,
};

// Siparişler listesi: aynı ürün (ya da aynı seçimli menü), aynı not/fiyat/paket ise ayrı turlarda gönderilmiş olsa da
// tek satırda toplanır ("2× Arabaşı · 1 hazır · 1 bekliyor"). Not düzenleme ve iptal en son eklenen satıra uygulanır.
// Menü satırının durumu içindeki ürünlerden okunur (en geride olan); içerik satırın altında küçük yazıyla gösterilir.
interface OrderLineGroup {
    key: string;
    /** En son eklenen satır: not ve iptal bunun üzerinden. */
    item: OrderItem;
    quantity: number;
    total: number;
    /** [durum, adet] — ilerlemeye göre sıralı. */
    statuses: [number, number][];
    contents: string | null;
}

function lineStatus(item: OrderItem): number {
    const parts = item.components ?? [];
    return parts.length > 0 ? Math.min(...parts.map(c => c.status)) : item.status;
}

function groupOrderLines(items: OrderItem[]): OrderLineGroup[] {
    const groups = new Map<string, { items: OrderItem[]; contents: string | null }>();
    for (const item of items) {
        const parts = item.components ?? [];
        const choice = parts.map(c => c.productId).sort().join(',');
        const key = [item.setMenuId ?? item.productId, item.note ?? '', item.unitPrice, item.isTakeaway ? 1 : 0, choice].join('|');
        const group = groups.get(key);
        if (group) group.items.push(item);
        else groups.set(key, { items: [item], contents: parts.length > 0 ? parts.map(c => c.productName).join(', ') : null });
    }
    return [...groups.entries()].map(([key, { items: list, contents }]) => {
        const counts = new Map<number, number>();
        for (const line of list) counts.set(lineStatus(line), (counts.get(lineStatus(line)) ?? 0) + line.quantity);
        const latest = list.reduce((a, b) => (new Date(b.createdAt).getTime() >= new Date(a.createdAt).getTime() ? b : a));
        return {
            key,
            item: latest,
            quantity: list.reduce((sum, line) => sum + line.quantity, 0),
            total: list.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0),
            statuses: [...counts.entries()].sort((a, b) => a[0] - b[0]),
            contents,
        };
    });
}

// Masa kartındaki QR / düzenle / sil düğmeleri: Button ghost icon (36 px), dokunmatikte 44 px.
const TABLE_ICON_BTN = "text-muted-foreground pointer-coarse:size-11";

// Masa grid kartlarının renk/etiket şeması (token'larla; garson kartıyla aynı tonlar: boş yeşil, dolu turuncu, rezerve amber).
// Rozet metni normal yazım (büyük harf yok). Turuncu için Badge varyantı yok: sınıfla verilir.
const STATUS_CARD = {
    1: {
        bg:     'bg-rb-green-bg',
        border: 'border-rb-green/25',
        badge:  'success',
        hint:   'text-rb-gold font-semibold',
        label:  'Boş',
    },
    2: {
        bg:     'bg-rb-orange-bg',
        border: 'border-rb-orange/25',
        badge:  'busy',
        hint:   'text-muted-foreground',
        label:  'Dolu',
    },
    3: {
        bg:     'bg-rb-amber-bg',
        border: 'border-rb-amber/25',
        badge:  'warning',
        hint:   'text-rb-amber font-medium',
        label:  'Rezerve',
    },
} as const;

const PANEL_STATUS_CONFIG: Record<number, { label: string; variant: 'success' | 'busy' | 'warning' }> = {
    1: { label: 'Boş', variant: 'success' },
    2: { label: 'Dolu', variant: 'busy' },
    3: { label: 'Rezerve', variant: 'warning' },
};


/**
 * "Hesap istendi" şeridi: kartta ve masa panelinin üstünde. Dolu amber zemin + fiş simgesi + yazı + süre; renk tek
 * işaret değil. Amber, Genel Bakış'taki hesap etiketiyle aynı ton (açık temada koyu yazı 5,7:1, koyu temada 10:1).
 * `hint`: ödeme tercihi rozeti (BillHintBadge) gelince buraya, yazının yanına konur.
 */
function BillRequestedBar({ since, now, variant = 'card', hint, action }: {
    since: string;
    now: number;
    variant?: 'card' | 'panel';
    hint?: ReactNode;
    action?: ReactNode;
}) {
    const elapsed = formatElapsed(since, now);
    if (variant === 'card') {
        return (
            <div className="flex items-center gap-1.5 rounded-lg bg-rb-amber px-2.5 py-1.5 text-rb-amber-foreground" title={`Hesap istendi: ${formatTime(since)}`}>
                <RbReceipt className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate text-xs font-bold">Hesap istendi</span>
                {hint}
                <span className="shrink-0 text-xs font-bold tabular-nums">{elapsed}</span>
            </div>
        );
    }
    return (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-rb-amber px-4 py-3 text-rb-amber-foreground">
            <RbReceipt className="h-5 w-5 shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1">
                <p className="text-body font-bold">
                    Hesap istendi · <span className="tabular-nums">{elapsed} önce</span>
                </p>
                <p className="text-xs font-medium tabular-nums opacity-90">İstek saati {formatTime(since)}</p>
            </div>
            {hint}
            {action}
        </div>
    );
}

function formatTimeDigits(rawValue: string): string {
    let digits = rawValue.replace(/\D/g, '').slice(0, 4);

    if (digits.length >= 1 && Number(digits[0]) > 2) {
        digits = '2' + digits.slice(1);
    }
    if (digits.length >= 2 && digits[0] === '2' && Number(digits[1]) > 3) {
        digits = digits[0] + '3' + digits.slice(2);
    }
    if (digits.length >= 3 && Number(digits[2]) > 5) {
        digits = digits.slice(0, 2) + '5' + digits.slice(3);
    }

    return digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits;
}

export default function Tables() {
    const [tables, setTables] = useState<Table[]>([]);
    const [now, setNow] = useState(() => Date.now());
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editTable, setEditTable] = useState<Table | null>(null);
    // Müşteri QR'ı gösterilen masa.
    const [qrTable, setQrTable] = useState<Table | null>(null);
    const [bulkQrOpen, setBulkQrOpen] = useState(false);
    const [bulkCreateOpen, setBulkCreateOpen] = useState(false);
    // Masa QR'ından gelen, onay bekleyen müşteri siparişleri (garsonu olmayan işletmede sahibi onaylar).
    const [orderRequests, setOrderRequests] = useState<OrderRequest[]>([]);
    // QR sipariş istekleri alınamadıysa "istek yok" gibi görünmesin: üstte ince hata şeridi.
    const [orderRequestsFailed, setOrderRequestsFailed] = useState(false);
    // QR'dan garson çağıran / hesap isteyen masalar (kart masa açılana ya da 10 dk geçene kadar yanar).
    const [tableAlerts, setTableAlerts] = useState<Map<string, { kind: TableAlertKind; at: number }>>(() => new Map());
    const [newTableName, setNewTableName] = useState('');
    const [newTableRegionId, setNewTableRegionId] = useState<string | null>(null);
    // Kapasite (kişi): rezervasyon sayfasında masa kartında gösterilir; boş = girilmemiş.
    const [newTableCapacity, setNewTableCapacity] = useState('');
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
    const [savingTable, setSavingTable] = useState(false);
    const tableNameInputRef = useRef<HTMLInputElement>(null);
    const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
    const [tableDeleteError, setTableDeleteError] = useState<string | null>(null);

    const [regions, setRegions] = useState<Region[]>([]);
    const [sorting, setSorting] = useState(false);
    const [selectedRegionId, setSelectedRegionId] = useState<string | 'all'>('all');
    const [isRegionModalOpen, setIsRegionModalOpen] = useState(false);
    const [isAddingRegion, setIsAddingRegion] = useState(false);
    const [editRegion, setEditRegion] = useState<Region | null>(null);
    const [newRegionName, setNewRegionName] = useState('');
    const [regionFieldError, setRegionFieldError] = useState('');
    // Çip satırındaki satır içi "Bölge ekle" alanının hatası (alanın altında yazılır).
    const [addRegionError, setAddRegionError] = useState('');
    const [savingRegion, setSavingRegion] = useState(false);
    const [regionDeleteTargetId, setRegionDeleteTargetId] = useState<string | null>(null);
    const [regionDeleteError, setRegionDeleteError] = useState<string | null>(null);

    const [searchParams, setSearchParams] = useSearchParams();
    const [selectedTableId, setSelectedTableId] = useState<string | null>(() => searchParams.get('table'));
    // Bildirimdeki "Siparişi gör / Masaya git" sayfa zaten açıkken de ?table=<id> ile gelir: masa seçilir
    // (render sırasında; aşağıdaki effect adresi temizler).
    const tableParam = searchParams.get('table');
    const [handledTableParam, setHandledTableParam] = useState<string | null>(tableParam);
    if (tableParam !== handledTableParam) {
        setHandledTableParam(tableParam);
        if (tableParam) setSelectedTableId(tableParam);
    }
    const selectedTable = tables.find(t => t.id === selectedTableId) ?? null;
    const selectedTableIdRef = useRef<string | null>(null);
    useEffect(() => { selectedTableIdRef.current = selectedTableId; }, [selectedTableId]);

    // Genel Bakış'taki masa haritasından gelinince (?table=<id>) o masa seçili açılır (yukarıdaki ilk değer);
    // adres temizlenir ki sayfa yenilenince panel kendiliğinden tekrar açılmasın.
    useEffect(() => {
        if (!searchParams.has('table')) return;
        const next = new URLSearchParams(searchParams);
        next.delete('table');
        setSearchParams(next, { replace: true });
    }, [searchParams, setSearchParams]);

    const [activeTab, setActiveTab] = useState<PanelTab>('new-order');
    const [panelLoading, setPanelLoading] = useState(true);
    // Panel verisi (menü, sipariş, rezervasyon) alınamadı: "Ürün bulunamadı / Aktif sipariş yok" yerine hata + Tekrar dene.
    const [panelError, setPanelError] = useState<unknown>(null);
    const [panelReloadKey, setPanelReloadKey] = useState(0);
    const [paymentDirty, setPaymentDirty] = useState(false);

    const [categories, setCategories] = useState<Category[]>([]);
    const [products, setProducts] = useState<Product[]>([]);
    const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
    const [tableOrder, setTableOrder] = useState<Order | null>(null);
    const [newItems, setNewItems] = useState<OrderItem[]>([]);
    // Satıştaki menüler ve sepetteki menü satırları (garson ekranıyla aynı yardımcılar: setMenuCart).
    const [setMenus, setSetMenus] = useState<SetMenu[]>([]);
    const [setMenuLines, setSetMenuLines] = useState<SetCartLine[]>([]);
    const [setPicker, setSetPicker] = useState<SetPicker | null>(null);
    const [orderNote, setOrderNote] = useState('');
    const [isSendingOrder, setIsSendingOrder] = useState(false);
    const [cartNoteEditorFor, setCartNoteEditorFor] = useState<string | null>(null);
    const [editingItemNoteId, setEditingItemNoteId] = useState<number | null>(null);
    const [itemNoteDraft, setItemNoteDraft] = useState('');
    // Siparişler sekmesinde işlemleri açık satır (groupOrderLines anahtarı); aynı anda tek satır.
    const [expandedLineKey, setExpandedLineKey] = useState<string | null>(null);

    const [paymentOrder, setPaymentOrder] = useState<Order | null>(null);
    const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
    // Ürün bazlı iptal penceresinin satırı (3 ayrandan 1'i ya da tamamı).
    const [cancelItem, setCancelItem] = useState<OrderItem | null>(null);
    const [transferModalOpen, setTransferModalOpen] = useState(false);
    const [savingQrLock, setSavingQrLock] = useState(false);
    // Yeni Sipariş ürün araması: kategorilerin hepsinde arar (Türkçe harf/aksan duyarsız).
    const [productQuery, setProductQuery] = useState('');

    const [reservationName, setReservationName] = useState('');
    const [reservationContact, setReservationContact] = useState('');
    const [reservationTime, setReservationTime] = useState('');
    const [reservationNote, setReservationNote] = useState('');
    const [reservationErrors, setReservationErrors] = useState<{ name?: string; time?: string }>({});
    const [savingReservation, setSavingReservation] = useState(false);
    const [activeReservation, setActiveReservation] = useState<Reservation | null>(null);
    const [arriving, setArriving] = useState(false);
    const [cancelingReservation, setCancelingReservation] = useState(false);

    const refreshTables = async () => {
        const updated = await tableService.getTables();
        setTables(updated);
    };

    const refreshRegions = async () => {
        const updated = await regionService.getRegions();
        setRegions(updated);
    };

    const loadOrderRequests = () => {
        customerRequestService.getPendingOrderRequests()
            .then(list => { setOrderRequests(list); setOrderRequestsFailed(false); })
            .catch(err => { console.error(err); setOrderRequestsFailed(true); });
    };

    // Masalar + bölgeler: yükleniyor (iskelet) / hata + Tekrar dene / boş / veri ayrımı.
    const load = useLoader(async () => {
        await Promise.all([refreshTables(), refreshRegions()]);
    });
    const ready = load.status === 'ready';

    useEffect(() => {
        loadOrderRequests();
    }, []);

    useEffect(() => {
        const interval = setInterval(() => setNow(Date.now()), 30000);
        return () => clearInterval(interval);
    }, []);

    // Başlıktaki bildirim bileşenleri (WaiterCallAlerts, BillRequestAlerts) masayı bildirir; kart yanar.
    useEffect(() => {
        const onTableAlert = (e: Event) => {
            const { tableId, kind } = (e as CustomEvent<TableAlertDetail>).detail;
            setTableAlerts(prev => new Map(prev).set(tableId, { kind, at: Date.now() }));
        };
        window.addEventListener(TABLE_ALERT_EVENT, onTableAlert);
        return () => window.removeEventListener(TABLE_ALERT_EVENT, onTableAlert);
    }, []);

    const qrByTable = countRequestsByTable(orderRequests);
    // Onaylanan/reddedilen masanın bildirimi kendiliğinden kapanır.
    useOrderRequestSignals(orderRequests);
    const tableAlertOf = (tableId: string): TableAlertKind | null => {
        const alert = tableAlerts.get(tableId);
        return alert && now - alert.at < 10 * 60 * 1000 ? alert.kind : null;
    };

    useEffect(() => {
        const { connection, stop } = createHubConnection('/table-hub');

        connection.on("TableStatusChanged", (changedTableId: string, status: number) => {
            // Masa boşaldıysa (ödeme/iptal/taşıma) "hesap istendi" de kalkar.
            setTables(prev => prev.map(t => t.id === changedTableId
                ? { ...t, status, billRequestedAt: status === 2 ? t.billRequestedAt : null }
                : t));
        });
        connection.on("BillRequestChanged", (changedTableId: string, billRequestedAt: string | null) => {
            setTables(prev => prev.map(t => t.id === changedTableId ? { ...t, billRequestedAt } : t));
        });
        connection.on("OrderUpdated", (changedTableId: string, totalPrice: number, createdByUserName: string) => {
            setTables(prev => prev.map(t => t.id === changedTableId ? { ...t, activeOrderTotal: totalPrice, createdByUserName } : t));
            if (selectedTableIdRef.current === changedTableId) {
                orderService.getOrderByTableId(changedTableId).then(data => { if (data) setTableOrder(data); }).catch(() => {});
            }
        });
        connection.on("CustomerRequestsChanged", loadOrderRequests);
        connection.on("TableQrLockChanged", (changedTableId: string, locked: boolean) => {
            setTables(prev => prev.map(t => t.id === changedTableId ? { ...t, qrOrderingLocked: locked } : t));
        });
        connection.start().catch((err: Error) => {
            if (!err.message.includes("stopped during negotiation")) console.error("SignalR Connection Error:", err);
        });

        // Mutfak ürünü "hazır" ya da garson "servis edildi" deyince masa hub'ı yönetici paneline olay atmaz; Genel Bakış
        // gibi kasiyer hub'ının OrdersChanged olayıyla liste (ve açık masanın siparişi) yenilenir. Art arda olaylar tek isteğe düşer.
        let refreshTimer: number | undefined;
        const cashierHub = createHubConnection('/cashier-hub');
        cashierHub.connection.on('OrdersChanged', () => {
            window.clearTimeout(refreshTimer);
            refreshTimer = window.setTimeout(() => {
                refreshTables().catch(() => {});
                const openTableId = selectedTableIdRef.current;
                if (openTableId) orderService.getOrderByTableId(openTableId).then(data => { if (data) setTableOrder(data); }).catch(() => {});
            }, 600);
        });
        cashierHub.connection.start().catch((err: Error) => {
            if (!err.message.includes("stopped during negotiation")) console.error("SignalR Connection Error:", err);
        });
        return () => { stop(); window.clearTimeout(refreshTimer); cashierHub.stop(); };
    }, []);

    const openCreateModal = () => {
        setEditTable(null);
        setNewTableName('');
        setNewTableRegionId(selectedRegionId === 'all' ? null : selectedRegionId);
        setNewTableCapacity('');
        setFieldErrors({});
        setIsModalOpen(true);
    };

    const openEditModal = (table: Table) => {
        setEditTable(table);
        setNewTableName(table.name);
        setNewTableRegionId(table.regionId);
        setNewTableCapacity(table.capacity ? String(table.capacity) : '');
        setFieldErrors({});
        setIsModalOpen(true);
    };

    // keepOpen: "Kaydet ve yeni ekle" — pencere açık kalır, ad bir sonraki numarayla dolar (Masa 5 → Masa 6).
    const handleSubmit = async (keepOpen = false) => {
        const errors: Record<string, string> = {};
        if (!newTableName.trim()) errors.name = 'Masa adı boş olamaz.';
        else if (newTableName.length > 50) errors.name = 'En fazla 50 karakter.';
        if (!newTableRegionId) errors.regionId = 'Bölge seçilmelidir.';
        const capacity = newTableCapacity.trim() ? Number(newTableCapacity) : null;
        if (capacity !== null && (!Number.isInteger(capacity) || capacity < 1 || capacity > 50)) errors.capacity = '1 ile 50 kişi arasında olmalı.';
        if (Object.keys(errors).length > 0) { setFieldErrors(errors); return; }
        setFieldErrors({});
        if (savingTable) return;
        setSavingTable(true);

        try {
            if (editTable) {
                await tableService.updateTable(editTable.id, newTableName.trim(), newTableRegionId!, undefined, capacity);
            } else {
                await tableService.createTable(newTableName.trim(), newTableRegionId!, capacity);
            }
            await refreshTables();
            if (keepOpen) {
                toast.success(`${newTableName.trim()} eklendi.`);
                setNewTableName(incrementTableName(newTableName.trim()));
                tableNameInputRef.current?.focus();
                return;
            }
            setIsModalOpen(false);
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                setFieldErrors({ name: err.response?.data?.error ?? err.response?.data?.message ?? 'Masa kaydedilemedi.' });
            }
        } finally {
            setSavingTable(false);
        }
    };

    const closeTableDeleteDialog = () => {
        setDeleteTargetId(null);
        setTableDeleteError(null);
    };

    const handleDelete = async () => {
        if (deleteTargetId === null) return;
        try {
            await tableService.deleteTable(deleteTargetId);
            setTables(prev => prev.filter(t => t.id !== deleteTargetId));
            setDeleteTargetId(null);
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                setTableDeleteError(err.response?.data?.error ?? err.response?.data?.message ?? 'Masa silinemedi.');
            }
        }
    };

    const openRegionModal = (region: Region) => {
        setEditRegion(region);
        setNewRegionName(region.name);
        setRegionFieldError('');
        setIsRegionModalOpen(true);
    };

    // Hazır bölge çipleri (boş durum ve "Önerilenler" satırı): tek tıkla bölge oluşturur.
    const quickAddRegion = async (regionName: string) => {
        try {
            await regionService.createRegion(regionName);
            await refreshRegions();
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                toast.error(err.response?.data?.error ?? err.response?.data?.message ?? 'Bölge eklenemedi.');
            }
        }
    };

    const startAddRegion = () => {
        setEditRegion(null);
        setNewRegionName('');
        setRegionFieldError('');
        setAddRegionError('');
        setIsAddingRegion(true);
    };

    const cancelAddRegion = () => {
        setIsAddingRegion(false);
        setNewRegionName('');
        setAddRegionError('');
    };

    const handleSaveRegion = async () => {
        if (!newRegionName.trim()) {
            if (isAddingRegion) { setAddRegionError('Bölge adı boş olamaz.'); return; }
            setRegionFieldError('Bölge adı boş olamaz.');
            return;
        }
        setRegionFieldError('');
        setAddRegionError('');
        setSavingRegion(true);
        try {
            if (editRegion) {
                await regionService.updateRegion(editRegion.id, newRegionName.trim());
            } else {
                await regionService.createRegion(newRegionName.trim());
            }
            await refreshRegions();
            setIsRegionModalOpen(false);
            setIsAddingRegion(false);
            setNewRegionName('');
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                const message = err.response?.data?.error ?? err.response?.data?.message ?? 'Bölge kaydedilemedi.';
                if (isAddingRegion) toast.error(message);
                else setRegionFieldError(message);
            }
        } finally {
            setSavingRegion(false);
        }
    };

    const closeRegionDeleteDialog = () => {
        setRegionDeleteTargetId(null);
        setRegionDeleteError(null);
    };

    const handleDeleteRegion = async () => {
        if (regionDeleteTargetId === null) return;
        try {
            await regionService.deleteRegion(regionDeleteTargetId);
            setRegions(prev => prev.filter(r => r.id !== regionDeleteTargetId));
            if (selectedRegionId === regionDeleteTargetId) setSelectedRegionId('all');
            setRegionDeleteTargetId(null);
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                setRegionDeleteError(err.response?.data?.error ?? err.response?.data?.message ?? 'Bölge silinemedi.');
            }
        }
    };

    // Panel açıldığında (veya farklı bir masa seçildiğinde) menü/sipariş/rezervasyon verisini yükler.
    // Waiter panelindeki mantığın aynısı: sadece masa id'sine bağlı, durum geçişleri ilgili
    // handler'lar tarafından (ör. handleSendOrder) sekme değişimiyle birlikte yönetilir.
    // selectedTable?.id: Genel Bakış'tan ?table= ile gelince masa listesi seçimden sonra yüklenir; liste gelince de çalışsın.
    const loadedSelectedTableId = selectedTable?.id;

    // Masa değişince panel state'i render sırasında sıfırlanır (effect'te değil), böylece yeni masa
    // bir kare bile eski masanın sepetiyle çizilmez. React dokümanındaki "prop değişince state'i ayarlama" kalıbı.
    const [panelTableId, setPanelTableId] = useState<string | undefined>(undefined);
    if (panelTableId !== loadedSelectedTableId) {
        setPanelTableId(loadedSelectedTableId);
        if (selectedTable) {
            setNewItems([]);
            setSetMenuLines([]);
            setSetPicker(null);
            setOrderNote('');
            setTableOrder(null);
            setProductQuery('');
            setActiveTab(selectedTable.status === 3 ? 'reservation' : 'new-order');
            setReservationName('');
            setReservationContact('');
            setReservationTime('');
            setReservationNote('');
            setActiveReservation(null);
            setReservationErrors({});
            setPanelError(null);
            setPanelLoading(true);
        }
    }

    // Effect Event: masanın o anki status'unu okur ama status değişimi (ör. sipariş gönderilince 1→2)
    // paneli yeniden yüklemesin diye effect'in bağımlılığı değildir.
    const loadPanelData = useEffectEvent(() => {
        const table = selectedTable;
        if (!table) return;

        (async () => {
            try {
                const [cats, prods, sets] = await Promise.all([
                    categoryService.getCategories(),
                    productService.getProducts(),
                    // Menüler alınamazsa ürün eklemek yine çalışsın: liste boş gelir, "Menüler" çipi çıkmaz (garsondaki gibi).
                    setMenuService.getSetMenus().catch(() => [] as SetMenu[]),
                ]);
                setCategories(cats);
                setProducts(prods.filter(p => p.isActive));
                setSetMenus(sets.filter(s => s.isActive));
                // Masa açılınca "Tümü" seçili gelir.
                setSelectedCategoryId(null);

                // Aktif sipariş yoksa sunucu boş döner ("Yeni Sipariş" sekmesi açık kalır). İstek hatası ise yutulmaz:
                // eskiden "Aktif sipariş bulunmuyor" gibi görünüp dolu masaya yeniden masa açtırabiliyordu; şimdi panel hatası.
                const order = await orderService.getOrderByTableId(table.id.toString());
                if (order) {
                    setTableOrder(order);
                    setOrderNote(order.note ?? '');
                    setActiveTab('orders');
                }

                if (table.status === 3) {
                    const reservation = await tableService.getActiveReservation(table.id.toString());
                    setActiveReservation(reservation);
                }
            } catch (err) {
                console.error(err);
                setPanelError(err);
            } finally {
                setPanelLoading(false);
            }
        })();
    });

    useEffect(() => {
        if (loadedSelectedTableId === undefined) return;
        loadPanelData();
    }, [loadedSelectedTableId, panelReloadKey]);

    const retryPanel = () => {
        setPanelError(null);
        setPanelLoading(true);
        setPanelReloadKey(k => k + 1);
    };

    const closePanel = () => {
        setSelectedTableId(null);
        setTableOrder(null);
        setNewItems([]);
        setSetMenuLines([]);
        setSetPicker(null);
        setOrderNote('');
        setPaymentOrder(null);
        setTransferModalOpen(false);
        setProducts([]);
        setCategories([]);
        setSetMenus([]);
        setActiveReservation(null);
        setCartNoteEditorFor(null);
        setEditingItemNoteId(null);
        setExpandedLineKey(null);
        setProductQuery('');
        setPaymentDirty(false);
    };

    const increaseNewItem = (product: Product) => {
        setNewItems(prev => {
            const existing = prev.find(i => i.productId === product.id);
            if (existing) return prev.map(i => i.productId === product.id ? { ...i, quantity: i.quantity + 1 } : i);
            return [...prev, { id: 0, productId: product.id, productName: product.name, unitPrice: product.price, quantity: 1, status: 1, is_load: false, categoryName: product.categoryName, taxRate: 0, note: '', createdAt: new Date().toISOString(), prepMinutes: product.prepMinutes }];
        });
    };
    const decreaseNewItem = (productId: string) => {
        setNewItems(prev => {
            const item = prev.find(i => i.productId === productId);
            if (!item) return prev;
            if (item.quantity === 1) return prev.filter(i => i.productId !== productId);
            return prev.map(i => i.productId === productId ? { ...i, quantity: i.quantity - 1 } : i);
        });
    };
    const updateNewItemNote = (productId: string, note: string) => {
        setNewItems(prev => prev.map(i => i.productId === productId ? { ...i, note } : i));
    };

    const startEditingItemNote = (itemId: number, currentNote: string) => {
        setEditingItemNoteId(itemId);
        setItemNoteDraft(currentNote);
    };

    const commitItemNote = async (itemId: number) => {
        setEditingItemNoteId(null);
        const previousNote = tableOrder?.orderItems.find(i => i.id === itemId)?.note ?? '';
        if (itemNoteDraft === previousNote || !tableOrder) return;
        try {
            await orderService.updateOrderItemNote(tableOrder.id, itemId, itemNoteDraft);
            setTableOrder(prev => prev ? {
                ...prev,
                orderItems: prev.orderItems.map(i => i.id === itemId ? { ...i, note: itemNoteDraft } : i),
            } : prev);
        } catch (err) {
            console.error(err);
            toast.error('Not güncellenemedi.');
        }
    };

    const handleSendOrder = async () => {
        if (!selectedTable || cartCount === 0 || isSendingOrder) return;
        setIsSendingOrder(true);
        try {
            // Garsonun "Mutfağa gönder"iyle aynı yol (sendToKitchen): masa boşsa POST /table/open, sonra ürünler ve
            // menüler tek POST /order/add-lines isteğinde; ya hepsi kaydedilir ya hiçbiri.
            const setsToSend: SetLineToSend[] = cartSetLines.map(line => ({
                setMenuId: line.setMenuId,
                quantity: line.quantity,
                note: line.note,
                selections: selectionsToSend(setMenuById.get(line.setMenuId)!, line.selections),
            }));
            await sendToKitchen({
                tableId: selectedTable.id.toString(),
                order: tableOrder,
                orderNote,
                lines: newItems.map(item => ({ id: item.productId, productId: item.productId, quantity: item.quantity, chips: [], text: item.note ?? '' })),
                setLines: setsToSend,
                onTableOpened: () => { refreshTables().catch(() => { /* masa durumu bir sonraki yenilemede düzelir */ }); },
            });
            toast.success('Sipariş gönderildi!');
            setNewItems([]);
            setSetMenuLines([]);
            // Gönderim tamam; yenileme başarısız olsa bile "gönderilemedi" denmesin (yeniden gönderim çift sipariş olur).
            const refreshed = await orderService.getOrderByTableId(selectedTable.id.toString()).catch(() => null);
            if (refreshed) setTableOrder(refreshed);
            setActiveTab('orders');
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, 'Sipariş gönderilemedi.'));
        } finally {
            setIsSendingOrder(false);
        }
    };

    // Masa panelindeki "⋯ > QR siparişini kilitle / aç" (bu sayfa yalnız Owner/Admin'e açık; sunucu da denetler).
    const toggleQrLock = async () => {
        if (!selectedTable || savingQrLock) return;
        const { id, name } = selectedTable;
        const next = !selectedTable.qrOrderingLocked;
        setSavingQrLock(true);
        try {
            await tableService.setQrLock(id, next);
            setTables(prev => prev.map(t => t.id === id ? { ...t, qrOrderingLocked: next } : t));
            toast.success(next ? `${name}: QR siparişi kilitlendi.` : `${name}: QR siparişi açıldı.`);
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'QR siparişi değiştirilemedi.'));
        } finally {
            setSavingQrLock(false);
        }
    };

    const handleCancelOrder = async () => {
        if (!tableOrder) return;
        try {
            await orderService.cancelOrder(tableOrder.id);
            await refreshTables();
            setCancelConfirmOpen(false);
            toast.success('Sipariş iptal edildi.');
            closePanel();
        } catch (err) {
            console.error(err);
            toast.error('Sipariş iptal edilemedi.');
        }
    };

    const handleSaveReservation = async () => {
        if (!selectedTable) return;
        // Doğrulama alanın altında (toast değil).
        const errors: { name?: string; time?: string } = {};
        if (!reservationName.trim()) errors.name = 'Ad soyad zorunludur.';
        if (!reservationTime) errors.time = 'Rezervasyon saati zorunludur.';
        else if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(reservationTime)) errors.time = 'SS:DD biçiminde yazın (örn. 19:30).';
        setReservationErrors(errors);
        if (errors.name || errors.time) return;
        setSavingReservation(true);
        try {
            await tableService.reservationTable(selectedTable.id.toString(), reservationName, reservationContact, reservationTime, reservationNote);
            await refreshTables();
            toast.success('Rezervasyon kaydedildi.');
            closePanel();
        } catch (err) {
            console.error(err);
            toast.error('Rezervasyon kaydedilemedi.');
        } finally {
            setSavingReservation(false);
        }
    };

    const handleCustomerArrived = async () => {
        if (!selectedTable) return;
        setArriving(true);
        try {
            await tableService.cancelReservation(selectedTable.id.toString());
            await tableService.openTable(selectedTable.id.toString());
            await refreshTables();
            const newOrder = await orderService.getOrderByTableId(selectedTable.id.toString());
            setTableOrder(newOrder);
            setActiveTab('new-order');
            toast.success('Masa açıldı, müşteri karşılandı!');
        } catch (err) {
            console.error(err);
            toast.error('Masa açılamadı.');
        } finally {
            setArriving(false);
        }
    };

    const handleCancelReservation = async () => {
        if (!selectedTable) return;
        setCancelingReservation(true);
        try {
            await tableService.cancelReservation(selectedTable.id.toString());
            await refreshTables();
            toast.success('Rezervasyon iptal edildi.');
            closePanel();
        } catch (err) {
            console.error(err);
            toast.error('Rezervasyon iptal edilemedi.');
        } finally {
            setCancelingReservation(false);
        }
    };

    const handleTableClick = (table: Table) => {
        if (table.status === 1 || table.status === 2 || table.status === 3) setSelectedTableId(table.id);
        setTableAlerts(prev => {
            if (!prev.has(table.id)) return prev;
            const next = new Map(prev);
            next.delete(table.id);
            return next;
        });
    };

    // Ürün seçici: içinde aktif ürün olmayan kategori çip olarak gösterilmez (ör. boş "Tatlı" kategorisi "Tatlılar"ın
    // yanında ikinci bir tatlı çipi gibi duruyordu). Arama yazılıysa kategori seçimi yok sayılır, tüm menüde aranır.
    const pickerCategories = categories.filter(c => products.some(p => p.categoryId === c.id));
    const foldedProductQuery = foldSearch(productQuery);
    const filteredProducts = foldedProductQuery
        ? products.filter(p => foldSearch(p.name).includes(foldedProductQuery) || foldSearch(p.categoryName ?? '').includes(foldedProductQuery))
        : selectedCategoryId === SET_MENUS_CHIP ? []
        : selectedCategoryId ? products.filter(p => p.categoryId === selectedCategoryId) : products;
    // Menüler: aramada adıyla eşleşenler, "Tümü"de ve "Menüler" çipinde hepsi; listede ürünlerden önce gelir.
    const filteredSetMenus = foldedProductQuery
        ? setMenus.filter(s => foldSearch(s.name).includes(foldedProductQuery))
        : selectedCategoryId === null || selectedCategoryId === SET_MENUS_CHIP ? setMenus : [];
    const pickerResultCount = filteredSetMenus.length + filteredProducts.length;

    // Ürün seçicideki bir ürün satırı ("Tümü"de kategori başlıkları altında, diğer görünümlerde düz liste).
    const renderProductRow = (product: Product) => {
        const cartItem = newItems.find(i => i.productId === product.id);
        const qty = cartItem?.quantity ?? 0;
        const info = (
            <>
                {product.imageUrl ? (
                    <img
                        src={product.imageUrl}
                        alt=""
                        loading="lazy"
                        className="h-12 w-12 rounded-lg object-cover shrink-0"
                    />
                ) : (
                    <span className="h-12 w-12 rounded-lg bg-muted flex items-center justify-center shrink-0">
                        <ImageIcon className="h-5 w-5 text-muted-foreground/40" aria-hidden="true" />
                    </span>
                )}
                <span className="min-w-0">
                    <span className="block text-body font-medium text-foreground truncate">{product.name}</span>
                    <span className="mt-0.5 block text-label tabular-nums text-muted-foreground">{formatPrice(product.price)} ₺</span>
                </span>
            </>
        );
        return (
            <div key={product.id} className="flex items-start justify-between gap-3 py-3.5 border-b border-border last:border-0">
                <div className="min-w-0 flex-1">
                    {/* Sepetteki ürüne basınca ürün notu alanı açılır. */}
                    {qty > 0 ? (
                        <button
                            type="button"
                            onClick={() => setCartNoteEditorFor(product.id)}
                            className="flex w-full min-w-0 items-center gap-3 rounded-lg text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                        >
                            {info}
                        </button>
                    ) : (
                        <div className="flex items-center gap-3 min-w-0">{info}</div>
                    )}
                    {qty > 0 && (
                        <div className="mt-1.5 ml-15">
                            {cartNoteEditorFor === product.id ? (
                                <Input
                                    size="sm"
                                    autoFocus
                                    value={cartItem?.note ?? ''}
                                    onChange={e => updateNewItemNote(product.id, e.target.value)}
                                    onBlur={() => setCartNoteEditorFor(null)}
                                    onKeyDown={e => { if (e.key === 'Enter') setCartNoteEditorFor(null); }}
                                    placeholder="Ürün notu (örn. az pişmiş)"
                                    aria-label={`${product.name} ürün notu`}
                                />
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => setCartNoteEditorFor(product.id)}
                                    className={cn(
                                        "block max-w-full truncate rounded-sm text-left text-xs outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                                        cartItem?.note ? "text-rb-amber" : "text-muted-foreground hover:text-foreground"
                                    )}
                                >
                                    {cartItem?.note ? `Not: ${cartItem.note}` : 'Not eklemek için tıklayın'}
                                </button>
                            )}
                        </div>
                    )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                    {qty > 0 && (
                        <>
                            <Button
                                variant="secondary"
                                size="icon-touch"
                                onClick={() => decreaseNewItem(product.id)}
                                aria-label={`${product.name} adedini azalt`}
                                className="rounded-full text-muted-foreground"
                            >
                                <Minus className="size-4" aria-hidden="true" />
                            </Button>
                            <span aria-live="polite" className="w-5 text-center text-body font-bold tabular-nums text-foreground">{qty}</span>
                        </>
                    )}
                    {/* Ekle: ikincil (dolu altın yalnız "Siparişi Gönder"). */}
                    <Button
                        variant="secondary"
                        size="icon-touch"
                        onClick={() => increaseNewItem(product)}
                        aria-label={`${product.name} ekle`}
                        className="rounded-full border-rb-gold/50 bg-rb-gold-bg text-rb-gold hover:bg-rb-gold-bg/70"
                    >
                        <Plus aria-hidden="true" />
                    </Button>
                </div>
            </div>
        );
    };
    const renderSetMenuRow = (setMenu: SetMenu) => (
        <TableSetMenuRow
            key={setMenu.id}
            setMenu={setMenu}
            lines={setLinesByMenu.get(setMenu.id) ?? []}
            onAdd={() => tapSetMenu(setMenu)}
            onRemove={() => setSetMenuLines(prev => removeOneSet(prev, setMenu.id))}
            onEdit={lineId => setSetPicker({ setMenuId: setMenu.id, lineId })}
            onAddDifferent={() => setSetPicker({ setMenuId: setMenu.id, lineId: null })}
        />
    );
    // "Tümü" (arama yok): Menüler, sonra her kategori kendi başlığıyla; kategorisiz ürünler en sonda "Diğer".
    const showSections = !foldedProductQuery && selectedCategoryId === null;
    const productSections = showSections
        ? [
            ...pickerCategories.map(c => ({ key: c.id, title: c.name, items: products.filter(p => p.categoryId === c.id) })),
            { key: 'other', title: 'Diğer', items: products.filter(p => !pickerCategories.some(c => c.id === p.categoryId)) },
        ].filter(s => s.items.length > 0)
        : [];

    // Sepet: ürün satırları (newItems) + menü satırları. Toplam garson ekranıyla aynı birim fiyatla (menü fiyatı + ek ücretler).
    const setMenuById = new Map(setMenus.map(s => [s.id, s]));
    const setLinesByMenu = new Map<string, SetCartLine[]>();
    for (const line of setMenuLines) setLinesByMenu.set(line.setMenuId, [...(setLinesByMenu.get(line.setMenuId) ?? []), line]);
    const cartSetLines = setMenuLines.filter(l => setMenuById.has(l.setMenuId));
    const cartCount = newItems.reduce((s, i) => s + i.quantity, 0) + cartSetLines.reduce((s, l) => s + l.quantity, 0);
    const cartTotal = newItems.reduce((s, i) => s + i.unitPrice * i.quantity, 0)
        + cartSetLines.reduce((s, l) => s + l.quantity * setUnitPrice(setMenuById.get(l.setMenuId)!, l.selections), 0);

    // Menüye dokunuş (garsondaki gibi): sepetteyse son satırına 1 ekler; değilse varsayılanlarla ekler. Bir bölümün
    // varsayılanı yoksa seçim penceresi açılır.
    const tapSetMenu = (setMenu: SetMenu) => {
        const defaults = defaultSelections(setMenu);
        if (!setLinesByMenu.has(setMenu.id) && !defaults) {
            setSetPicker({ setMenuId: setMenu.id, lineId: null });
            return;
        }
        setSetMenuLines(prev => addOneSet(prev, setMenu.id, defaults ?? {}));
    };
    // Pencere kapanınca düzenleme sonucu aynı seçimli olan satırlar birleşir.
    const closeSetPicker = () => {
        setSetPicker(null);
        setSetMenuLines(prev => mergeSetLines(prev));
    };
    const pickerSetMenu = setPicker ? setMenuById.get(setPicker.setMenuId) : undefined;
    const pickerSetLine = setPicker?.lineId ? setMenuLines.find(l => l.id === setPicker.lineId) ?? null : null;

    const regionCounts = regions.map(region => ({
        region,
        count: tables.filter(t => t.regionId === region.id).length,
    }));
    const filteredTables = selectedRegionId === 'all' ? tables : tables.filter(t => t.regionId === selectedRegionId);
    const showRegionSections = selectedRegionId === 'all';
    const tableGroups = showRegionSections
        ? regions
            .map(region => ({ region, tables: tables.filter(t => t.regionId === region.id) }))
            .filter(group => group.tables.length > 0)
        : [{ region: regions.find(r => r.id === selectedRegionId) ?? null, tables: filteredTables }];

    const visibleTabs: PanelTab[] = !selectedTable
        ? []
        : selectedTable.status === 3
            ? ['reservation']
            : selectedTable.status === 1 && !tableOrder
                ? ['new-order', 'reservation']
                : ['orders', 'new-order'];

    const canSort = regions.length > 1 || tables.length > 1;
    const showBulkQr = !sorting && tables.length > 0;
    const showBulkCreate = !sorting && regions.length > 0;

    // Kaydedilmemiş masa formu dışarı tıklama / Escape ile kapanmaz.
    const tableFormDirty = editTable
        ? newTableName !== editTable.name
            || newTableRegionId !== editTable.regionId
            || newTableCapacity !== (editTable.capacity ? String(editTable.capacity) : '')
        : newTableName.trim() !== '' || newTableCapacity.trim() !== '';
    // Masa panelinde yarım iş (sepet, arama, not, rezervasyon formu) varken dışarı tıklama / Escape paneli kapatmaz.
    const panelDirty = newItems.length > 0
        || setMenuLines.length > 0
        || setPicker !== null
        || productQuery !== ''
        || cartNoteEditorFor !== null
        || editingItemNoteId !== null
        || !!(reservationName || reservationContact || reservationTime || reservationNote)
        || isSendingOrder || savingReservation || arriving || cancelingReservation;

    const closeTableModal = () => setIsModalOpen(false);
    const closeRegionModal = () => setIsRegionModalOpen(false);
    const closePayment = () => { setPaymentOrder(null); setPaymentDirty(false); };

    // Telefonda (md altı) yalnız "Düzenle" ve "Masa Ekle" açıkta; toplu işlemler "⋯" menüsünde.
    const header = (
        <PageHeader
            title="Masalar"
            description={ready ? `${tables.length} masa` : undefined}
            actions={
                <>
                    {ready && canSort && <SortModeButton active={sorting} onToggle={() => setSorting(v => !v)} />}
                    {showBulkQr && (
                        <Button variant="secondary" size="lg" onClick={() => setBulkQrOpen(true)} className="hidden md:inline-flex">
                            <RbQrCode aria-hidden="true" />
                            Toplu QR
                        </Button>
                    )}
                    {showBulkCreate && (
                        <Button variant="secondary" size="lg" onClick={() => setBulkCreateOpen(true)} className="hidden md:inline-flex">
                            <Layers aria-hidden="true" />
                            Toplu Masa Ekle
                        </Button>
                    )}
                    {(showBulkQr || showBulkCreate) && (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="secondary" size="icon-lg" aria-label="Diğer işlemler" className="pointer-coarse:size-11 md:hidden">
                                    <MoreHorizontal className="size-5" aria-hidden="true" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" sideOffset={6} className="w-52">
                                {showBulkQr && (
                                    <DropdownMenuItem onSelect={() => setBulkQrOpen(true)} className="min-h-11 gap-2.5 cursor-pointer">
                                        <RbQrCode className="w-4 h-4" aria-hidden="true" />
                                        Toplu QR
                                    </DropdownMenuItem>
                                )}
                                {showBulkCreate && (
                                    <DropdownMenuItem onSelect={() => setBulkCreateOpen(true)} className="min-h-11 gap-2.5 cursor-pointer">
                                        <Layers className="w-4 h-4" aria-hidden="true" />
                                        Toplu Masa Ekle
                                    </DropdownMenuItem>
                                )}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}
                    {ready && !sorting && (
                        <Button variant="primary" size="lg" onClick={openCreateModal}>
                            <RbPlus aria-hidden="true" />
                            Masa Ekle
                        </Button>
                    )}
                </>
            }
        />
    );

    // Sıralama modu: masa kartları yerine sürüklenebilir bölge ve masa listeleri. Normal modda sürükleme masa taşımadır.
    if (sorting) {
        return (
            <div className="space-y-5">
                {header}
                <TableOrderPanel regions={regions} tables={tables} onRegionsChange={setRegions} onTablesChange={setTables} />
            </div>
        );
    }

    const panelStatus = selectedTable ? (PANEL_STATUS_CONFIG[selectedTable.status] ?? PANEL_STATUS_CONFIG[1]) : null;
    const panelBillSince = selectedTable && selectedTable.status === 2 ? (selectedTable.billRequestedAt ?? tableOrder?.billRequestedAt) : null;

    return (
        <div className="space-y-5">
            {header}

            {orderRequestsFailed && (
                <InlineError
                    message="QR sipariş istekleri alınamadı; onay bekleyen sipariş görünmüyor olabilir."
                    onRetry={loadOrderRequests}
                />
            )}
            <CustomerOrderRequests requests={orderRequests} onChanged={() => { loadOrderRequests(); void refreshTables(); }} />

            <QueryState
                state={load}
                errorTitle="Masalar yüklenemedi"
                loading={
                    <div className="space-y-5">
                        <div className="flex gap-2" aria-hidden="true">
                            <Skeleton className="h-9 w-24 rounded-full" />
                            <Skeleton className="h-9 w-28 rounded-full" />
                            <Skeleton className="h-9 w-24 rounded-full" />
                        </div>
                        <SkeletonCards
                            count={8}
                            className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,14.5rem),1fr))] gap-4"
                            cardClassName="h-27 rounded-2xl"
                        />
                    </div>
                }
            >
                {() => (
                    <>
                        {/* Bölge çipleri: telefonda tek satır, yatay kayar; sm ve üstünde satırlara sarar. */}
                        <div className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0 *:shrink-0">
                            <Chip selected={selectedRegionId === 'all'} count={tables.length} onClick={() => setSelectedRegionId('all')}>
                                Tümü
                            </Chip>
                            {regionCounts.map(({ region, count }) => {
                                const on = selectedRegionId === region.id;
                                return (
                                    // Çip + düzenle/sil: görünüm Chip ile aynı (chipVariants), içinde üç ayrı düğme (MenuPage kategori çipleri gibi).
                                    <div key={region.id} className={cn(chipVariants({ selected: on }), "gap-0.5 pr-0.5 pl-0")}>
                                        <button
                                            type="button"
                                            aria-pressed={on}
                                            onClick={() => setSelectedRegionId(region.id)}
                                            className="flex h-full items-center gap-1.5 rounded-full pl-3.5 pr-1 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                                        >
                                            {region.name}
                                            <span className={cn("tabular-nums", on ? "opacity-75" : "text-muted-foreground")}>{count}</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => openRegionModal(region)}
                                            aria-label={`${region.name} bölgesini düzenle`}
                                            className={cn(
                                                "flex size-8 items-center justify-center rounded-full transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                                                on ? "hover:bg-background/20" : "hover:bg-muted"
                                            )}
                                        >
                                            <RbPencil className="size-3.5" aria-hidden="true" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setRegionDeleteTargetId(region.id)}
                                            aria-label={`${region.name} bölgesini sil`}
                                            className={cn(
                                                "flex size-8 items-center justify-center rounded-full transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                                                on ? "hover:bg-background/20" : "hover:bg-muted"
                                            )}
                                        >
                                            <RbTrash className="size-3.5" aria-hidden="true" />
                                        </button>
                                    </div>
                                );
                            })}
                            {isAddingRegion ? (
                                <div className="flex items-center gap-1">
                                    <Input
                                        size="sm"
                                        autoFocus
                                        value={newRegionName}
                                        onChange={e => { setNewRegionName(e.target.value); if (addRegionError) setAddRegionError(''); }}
                                        onKeyDown={e => {
                                            if (e.key === 'Enter') handleSaveRegion();
                                            if (e.key === 'Escape') cancelAddRegion();
                                        }}
                                        placeholder="Bölge adı..."
                                        aria-label="Yeni bölge adı"
                                        aria-invalid={addRegionError ? true : undefined}
                                        aria-describedby={addRegionError ? 'new-region-error' : undefined}
                                        className="w-40 rounded-full"
                                    />
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        onClick={handleSaveRegion}
                                        loading={savingRegion}
                                        aria-label="Bölgeyi kaydet"
                                        className="rounded-full text-rb-green"
                                    >
                                        {!savingRegion && <Check aria-hidden="true" />}
                                    </Button>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        onClick={cancelAddRegion}
                                        aria-label="Vazgeç"
                                        className="rounded-full text-muted-foreground"
                                    >
                                        <X aria-hidden="true" />
                                    </Button>
                                </div>
                            ) : (
                                <Button
                                    variant="secondary"
                                    onClick={startAddRegion}
                                    className="rounded-full border-dashed px-3.5 text-body text-muted-foreground hover:text-foreground"
                                >
                                    <RbPlus aria-hidden="true" />
                                    Bölge Ekle
                                </Button>
                            )}
                        </div>
                        {isAddingRegion && addRegionError && (
                            <p id="new-region-error" role="alert" className="text-label text-rb-red">{addRegionError}</p>
                        )}

                        {regions.length > 0 && (
                            <SuggestedChips
                                options={REGION_SUGGESTIONS}
                                existingNames={regions.map(r => r.name)}
                                onPick={quickAddRegion}
                                storageKey="tables.regionSuggestionsOpen"
                            />
                        )}

                        {tables.length === 0 && (
                            <EmptyState
                                icon={RbTable}
                                title={regions.length === 0 ? 'Önce bir bölge oluştur' : 'Henüz masa tanımlanmadı'}
                                description={regions.length === 0
                                    ? 'Salon, Bahçe gibi masa grupları. Her masa bir bölgeye bağlıdır; sık kullanılanlardan tek tıkla başla ya da kendi bölgeni yaz.'
                                    : 'Masaları ekle; garsonlar bu masalara sipariş açar.'}
                                quickAdds={regions.length === 0 ? { options: REGION_SUGGESTIONS, onPick: quickAddRegion } : undefined}
                                action={regions.length === 0
                                    ? { label: 'Kendi bölgeni ekle', onClick: startAddRegion }
                                    : { label: 'İlk masayı ekle', onClick: openCreateModal }}
                                hint={regions.length === 0
                                    ? 'Kurulum listesinde 3. adım · sonra masa, kasa, personel'
                                    : 'Kurulum listesinde 4. adım · sonra kasa, personel'}
                            />
                        )}

                        {/* Dolu masayı başka masanın üstüne sürükleyince taşı / birleştir / yer değiştir sorulur. */}
                        {tables.length > 0 && tables.some(t => t.status === 2) && (
                            <p className="text-xs text-muted-foreground">
                                <span className="sm:hidden">İpucu: dolu masayı basılı tutup başka masaya bırakın; taşıma, birleştirme ya da yer değiştirme sorulur.</span>
                                <span className="hidden sm:inline">İpucu: dolu masayı tutup başka masanın üstüne bırakın (telefonda basılı tutun); taşıma, birleştirme ya da yer değiştirme sorulur. Sırayı değiştirmek için "Düzenle".</span>
                            </p>
                        )}
                        {tables.length > 0 && (
                            <TableDragTransferProvider tables={tables} enabled onDone={() => { void refreshTables(); }}>
                                <div className="space-y-5">
                                    {tableGroups.map(group => (
                                        <div key={group.region?.id ?? 'all'} className="space-y-3">
                                            {showRegionSections && (
                                                <h2 className="text-label font-semibold text-muted-foreground">
                                                    {group.region?.name} <span className="tabular-nums">({group.tables.length})</span>
                                                </h2>
                                            )}
                                            {group.tables.length === 0 && (
                                                <SearchEmptyState
                                                    noun="masa"
                                                    title="Bu bölgede masa yok"
                                                    description="Masa eklerken bu bölgeyi seç ya da tüm masalara dön."
                                                    onClear={() => setSelectedRegionId('all')}
                                                    clearLabel="Tüm masaları göster"
                                                />
                                            )}
                                            {/* Sütun sayısı alan genişliğine göre: kart en az 13rem (208 px); daha dar alanda tek sütun. */}
                                            <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,14.5rem),1fr))] gap-4">
                                                {group.tables.map(table => {
                                                    const cfg = STATUS_CARD[table.status as 1 | 2 | 3] ?? STATUS_CARD[1];
                                                    const qrCount = qrByTable.get(table.id) ?? 0;
                                                    const alertKind = tableAlertOf(table.id);
                                                    // Kartın "yanması" (index.css: .table-alert-glow): QR sipariş altın, çağrı kırmızı, hesap bilgi rengi.
                                                    const glow = qrCount > 0 ? 'qr' : alertKind;
                                                    const billRequested = table.status === 2 && !!table.billRequestedAt;
                                                    const readyCount = table.status === 2 ? table.readyItemCount ?? 0 : 0;
                                                    const cardLabel = [
                                                        table.name,
                                                        cfg.label,
                                                        table.status === 2 ? `${formatPrice(table.activeOrderTotal)} ₺` : null,
                                                        billRequested ? 'hesap istendi' : null,
                                                        qrCount > 0 ? `${qrCount} yeni QR sipariş` : null,
                                                        alertKind === 'call' ? 'garson çağırıyor' : null,
                                                        readyCount > 0 ? `${readyCount} ürün servis bekliyor` : null,
                                                        table.qrOrderingLocked ? 'QR siparişi kilitli' : null,
                                                    ].filter(Boolean).join(', ');
                                                    return (
                                                        <DraggableTable key={table.id} table={table} className="grid min-w-0 rounded-2xl">
                                                            {/* Kartın tamamı tek tıklanabilir yüzey: altta tam kaplayan <button> (odak halkalı); QR/düzenle/sil
                                                                düğmeleri onun üstünde (z-10). İç içe düğme olmasın diye kart <div>. */}
                                                            <div
                                                                data-glow={glow ?? undefined}
                                                                className={cn(
                                                                    "relative min-w-0 rounded-2xl border p-4 flex flex-col gap-2 min-h-36",
                                                                    "transition-all duration-150 hover:-translate-y-0.75 hover:shadow-md active:scale-[0.98]",
                                                                    cfg.bg, cfg.border,
                                                                    // Hesap istenen masa ızgarada uzaktan seçilsin: kalın amber çerçeve (yanıp sönen halka varsa o öndedir).
                                                                    billRequested && 'border-2 border-rb-amber',
                                                                    glow && 'table-alert-glow'
                                                                )}
                                                            >
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleTableClick(table)}
                                                                    aria-label={cardLabel}
                                                                    title={table.name}
                                                                    className="absolute inset-0 cursor-pointer rounded-2xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                                                                />
                                                                {/* 1. satır: ad (gerekirse iki satıra sarar) + durum rozeti. 2. satır: QR kilidi + QR/düzenle/sil.
                                                                    Böylece dar kartta da ikonlar ve rozet adın üstüne binmez. Bölge adı yazılmaz: kartlar zaten
                                                                    bölge başlığı ya da seçili bölge çipi altında. */}
                                                                <div className="flex items-start justify-between gap-2">
                                                                    <span className="min-w-0 font-serif text-title font-bold text-foreground leading-tight line-clamp-2 wrap-anywhere">
                                                                        {table.name}
                                                                    </span>
                                                                    <Badge variant={cfg.badge} className="mt-0.5 font-semibold">
                                                                        {cfg.label}
                                                                    </Badge>
                                                                </div>

                                                                {/* Hesap istendi: kartın en baskın öğesi (dolu şerit + simge + süre + kalın çerçeve). */}
                                                                {billRequested && (
                                                                    <BillRequestedBar since={table.billRequestedAt!} now={now}
                                                                        hint={<BillHintBadge paymentHint={table.billPaymentHint} splitCount={table.billSplitCount} />} />
                                                                )}

                                                                {table.qrOrderingLocked && (
                                                                    <div className="flex min-w-0 flex-wrap gap-1">
                                                                        <Badge variant="neutral" className="font-semibold text-foreground">
                                                                            <Lock aria-hidden="true" />QR kilitli
                                                                        </Badge>
                                                                    </div>
                                                                )}

                                                                {(qrCount > 0 || alertKind === 'call' || readyCount > 0) && (
                                                                    <div className="flex flex-wrap gap-1">
                                                                        {qrCount > 0 && (
                                                                            <span className="inline-flex items-center gap-1 rounded-full bg-rb-gold px-2 py-0.5 text-xs font-semibold text-rb-gold-foreground">
                                                                                <RbQrCode className="h-3.5 w-3.5" aria-hidden="true" />
                                                                                {qrCount > 1 ? `${qrCount} yeni sipariş` : 'Yeni sipariş'}
                                                                            </span>
                                                                        )}
                                                                        {alertKind === 'call' && (
                                                                            <span className="inline-flex items-center rounded-full bg-rb-red px-2 py-0.5 text-xs font-semibold text-rb-red-foreground">
                                                                                Garson çağırıyor
                                                                            </span>
                                                                        )}
                                                                        {/* Genel Bakış'taki "Masa durumu" etiketiyle aynı metin, simge ve renk (DashboardTablesShared: rb-info). */}
                                                                        {readyCount > 0 && (
                                                                            <Badge variant="info" className="max-w-full font-semibold tabular-nums">
                                                                                <RbServiceBell aria-hidden="true" />
                                                                                <span className="truncate">{readyCount} hazır, servis bekliyor</span>
                                                                            </Badge>
                                                                        )}
                                                                    </div>
                                                                )}

                                                                {/* Alt satır: masa bilgisi solda, işlemler (⋯) sağ altta aynı hizada. */}
                                                                <div className="flex-1 flex items-end gap-1">
                                                                <div className="min-w-0 flex-1 flex flex-col justify-end gap-1">
                                                                    {table.status === 1 && (
                                                                        <span className={cn("text-label mt-1", cfg.hint)}>
                                                                            ↑ Sipariş oluştur
                                                                        </span>
                                                                    )}
                                                                    {/* Dolu masa: bilgiler alt alta (tutar, ödenen/kalan, garson, süre); yan yana sıkışmasın.
                                                                        "Dolu" rozeti durumu zaten söylüyor; "Aktif sipariş" yalnız ekran okuyucuya. */}
                                                                    {table.status === 2 && (
                                                                        <div className="mt-1 flex min-w-0 flex-col gap-0.5">
                                                                            <span className="text-title font-bold leading-tight tabular-nums text-foreground">
                                                                                <span className="sr-only">Aktif sipariş </span>{formatPrice(table.activeOrderTotal)} ₺
                                                                            </span>
                                                                            {(table.paidAmount ?? 0) > 0 && (
                                                                                <span className="text-label font-semibold tabular-nums">
                                                                                    <span className="text-rb-green">Ödenen {formatPrice(table.paidAmount ?? 0)} ₺</span>
                                                                                    <span className="text-muted-foreground"> · </span>
                                                                                    <span className="text-foreground">Kalan {formatPrice(table.activeOrderTotal - (table.paidAmount ?? 0))} ₺</span>
                                                                                </span>
                                                                            )}
                                                                            {table.createdByUserName && (
                                                                                <span className="min-w-0 truncate text-label text-muted-foreground">
                                                                                    Garson: {table.createdByUserName}
                                                                                </span>
                                                                            )}
                                                                            {/* Tek süre: masanın açık kaldığı süre; açılış saati ekran okuyucuya da okunur. */}
                                                                            {table.occupiedSince && (
                                                                                <span className="inline-flex items-center gap-1 text-label tabular-nums text-muted-foreground">
                                                                                    <RbClock className="h-3.5 w-3.5" aria-hidden="true" />
                                                                                    <span className="sr-only">Açılış {formatTime(table.occupiedSince)}, açık kalma süresi </span>
                                                                                    {formatElapsed(table.occupiedSince, now)}
                                                                                </span>
                                                                            )}
                                                                        </div>
                                                                    )}
                                                                    {table.status === 3 && (
                                                                        <span className={cn("text-label", cfg.hint)}>
                                                                            Rezervasyon mevcut
                                                                        </span>
                                                                    )}
                                                                </div>
                                                                    {/* QR / düzenle / sil tek "⋯" menüsünde: kartın kendisi masayı açar, yanlışlıkla silme ya da
                                                                        QR penceresi açma olmasın (üç ikon kartın dokunulan yerine çok yakındı). */}
                                                                    <div className="relative z-10 -mb-2 -mr-2 flex shrink-0">
                                                                        <DropdownMenu>
                                                                            <DropdownMenuTrigger asChild>
                                                                                <Button
                                                                                    variant="ghost"
                                                                                    size="icon"
                                                                                    onClick={e => e.stopPropagation()}
                                                                                    aria-label={`${table.name} için işlemler`}
                                                                                    title="QR, düzenle, sil"
                                                                                    className={TABLE_ICON_BTN}
                                                                                >
                                                                                    <MoreHorizontal aria-hidden="true" />
                                                                                </Button>
                                                                            </DropdownMenuTrigger>
                                                                            <DropdownMenuContent align="end" sideOffset={6} className="w-48" onClick={e => e.stopPropagation()}>
                                                                                <DropdownMenuItem onSelect={() => setQrTable(table)} className="min-h-11 gap-2.5 cursor-pointer">
                                                                                    <RbQrCode className="w-4 h-4" aria-hidden="true" />
                                                                                    Müşteri QR kodu
                                                                                </DropdownMenuItem>
                                                                                <DropdownMenuItem onSelect={() => openEditModal(table)} className="min-h-11 gap-2.5 cursor-pointer">
                                                                                    <RbPencil className="w-4 h-4" aria-hidden="true" />
                                                                                    Düzenle
                                                                                </DropdownMenuItem>
                                                                                <DropdownMenuSeparator />
                                                                                <DropdownMenuItem onSelect={() => setDeleteTargetId(table.id)} className="min-h-11 gap-2.5 cursor-pointer text-rb-red focus:text-rb-red">
                                                                                    <RbTrash className="w-4 h-4" aria-hidden="true" />
                                                                                    Sil
                                                                                </DropdownMenuItem>
                                                                            </DropdownMenuContent>
                                                                        </DropdownMenu>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </DraggableTable>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </TableDragTransferProvider>
                        )}
                    </>
                )}
            </QueryState>

            {/* Masa Ekle / Düzenle */}
            {isModalOpen && (
                <Modal onClose={closeTableModal} dirty={tableFormDirty || savingTable}>
                    <ModalPanel size="md">
                        <ModalHeader title={editTable ? 'Masayı Düzenle' : 'Masa Ekle'} onClose={closeTableModal} closeDisabled={savingTable} />
                        <ModalBody>
                            <Field label="Masa Adı" error={fieldErrors.name} required>
                                <Input
                                    ref={tableNameInputRef}
                                    value={newTableName}
                                    onChange={e => setNewTableName(e.target.value)}
                                    onKeyDown={e => e.key === 'Enter' && handleSubmit(!editTable)}
                                    placeholder="Masa 1"
                                    autoFocus
                                />
                            </Field>
                            <Field label="Bölge" error={fieldErrors.regionId} required>
                                <NativeSelect
                                    value={newTableRegionId ?? ''}
                                    onChange={e => setNewTableRegionId(e.target.value || null)}
                                >
                                    <option value="">Bölge seçin</option>
                                    {regions.map(r => (
                                        <option key={r.id} value={r.id}>{r.name}</option>
                                    ))}
                                </NativeSelect>
                            </Field>
                            <Field
                                label="Kaç kişilik?"
                                error={fieldErrors.capacity}
                                hint="İsteğe bağlı. Online rezervasyonda masa kartında görünür; kişi sayısına dar gelen masa seçilemez."
                            >
                                <Input
                                    type="text"
                                    inputMode="numeric"
                                    className="tabular-nums"
                                    value={newTableCapacity}
                                    onChange={e => setNewTableCapacity(e.target.value)}
                                    onKeyDown={e => e.key === 'Enter' && handleSubmit(!editTable)}
                                    placeholder="ör. 4"
                                />
                            </Field>
                        </ModalBody>
                        <ModalFooter>
                            <Button variant="secondary" size="lg" onClick={closeTableModal} disabled={savingTable}>İptal</Button>
                            {!editTable && (
                                <Button variant="secondary" size="lg" onClick={() => handleSubmit(true)} disabled={savingTable}>
                                    Kaydet ve yeni ekle
                                </Button>
                            )}
                            <Button variant="primary" size="lg" onClick={() => handleSubmit()} loading={savingTable}>
                                Kaydet
                            </Button>
                        </ModalFooter>
                    </ModalPanel>
                </Modal>
            )}

            {/* Bölgeyi Düzenle */}
            {isRegionModalOpen && (
                <Modal onClose={closeRegionModal} dirty={newRegionName !== (editRegion?.name ?? '') || savingRegion}>
                    <ModalPanel size="md">
                        <ModalHeader title={editRegion ? 'Bölgeyi Düzenle' : 'Bölge Ekle'} onClose={closeRegionModal} closeDisabled={savingRegion} />
                        <ModalBody>
                            <Field label="Bölge Adı" error={regionFieldError || undefined} required>
                                <Input
                                    value={newRegionName}
                                    onChange={e => setNewRegionName(e.target.value)}
                                    placeholder="İç Mekan"
                                    autoFocus
                                    onKeyDown={e => e.key === 'Enter' && handleSaveRegion()}
                                />
                            </Field>
                        </ModalBody>
                        <ModalFooter>
                            <Button variant="secondary" size="lg" onClick={closeRegionModal} disabled={savingRegion}>İptal</Button>
                            <Button variant="primary" size="lg" onClick={handleSaveRegion} loading={savingRegion}>
                                Kaydet
                            </Button>
                        </ModalFooter>
                    </ModalPanel>
                </Modal>
            )}

            {qrTable && <TableQrModal table={qrTable} onClose={() => setQrTable(null)} />}
            {bulkQrOpen && <BulkTableQrModal tables={tables} regions={regions} onClose={() => setBulkQrOpen(false)} />}
            {bulkCreateOpen && (
                <BulkTableCreateModal
                    tables={tables}
                    regions={regions}
                    defaultRegionId={selectedRegionId === 'all' ? null : selectedRegionId}
                    onClose={() => setBulkCreateOpen(false)}
                    onCreated={refreshTables}
                />
            )}

            {/* Bölge Silme Onay */}
            <AlertDialog open={regionDeleteTargetId !== null} onOpenChange={open => !open && closeRegionDeleteDialog()}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Bölgeyi sil</AlertDialogTitle>
                        <AlertDialogDescription>
                            {regionDeleteError ?? "Bu bölgeyi silmek istediğinizden emin misiniz? Bu işlem geri alınamaz."}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>İptal</AlertDialogCancel>
                        {!regionDeleteError && (
                            <Button variant="danger" onClick={handleDeleteRegion}>Sil</Button>
                        )}
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* Masa Silme Onay */}
            <AlertDialog open={deleteTargetId !== null} onOpenChange={open => !open && closeTableDeleteDialog()}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Masayı sil</AlertDialogTitle>
                        <AlertDialogDescription>
                            {tableDeleteError ?? "Bu masayı silmek istediğinizden emin misiniz? Bu işlem geri alınamaz."}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>İptal</AlertDialogCancel>
                        {!tableDeleteError && (
                            <Button variant="danger" onClick={handleDelete}>Sil</Button>
                        )}
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* Masa Paneli — sağdan açılan panel (Modal kabuğu: odak tuzağı, Escape, ekran okuyucu); garson panelinin mantığı. */}
            {selectedTable && panelStatus && (
                <Modal variant="sheet" onClose={closePanel} dirty={panelDirty} overlayClassName="z-60">
                    <ModalPanel variant="sheet" className="w-full bg-background md:w-190">
                        {/* Başlık */}
                        <div className="shrink-0 border-b border-border px-6 pt-5 pb-4">
                            <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                    <ModalTitle className="font-serif text-heading font-bold text-foreground wrap-anywhere">{selectedTable.name}</ModalTitle>
                                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                        <Badge variant={panelStatus.variant} size="lg">{panelStatus.label}</Badge>
                                        {selectedTable.qrOrderingLocked && (
                                            <Badge variant="neutral" size="lg" className="text-foreground">
                                                <Lock aria-hidden="true" />QR siparişi kilitli
                                            </Badge>
                                        )}
                                    </div>
                                </div>
                                <div className="-mr-1.5 flex shrink-0 items-center gap-1">
                                    {/* Seyrek ve geri alınamayan işlemler: QR kilidi, siparişi iptal. Ana işlemlerin (Ödeme Al) yanında değil. */}
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <Button
                                                variant="ghost"
                                                size="icon-lg"
                                                aria-label="Masa işlemleri"
                                                title="Masa işlemleri"
                                                className="text-muted-foreground pointer-coarse:size-11"
                                            >
                                                <MoreHorizontal className="size-5" aria-hidden="true" />
                                            </Button>
                                        </DropdownMenuTrigger>
                                        {/* Panel z-60'ta; menü onun üstünde açılmalı. */}
                                        <DropdownMenuContent align="end" sideOffset={6} className="z-90 w-64">
                                            <DropdownMenuItem
                                                disabled={savingQrLock}
                                                onSelect={() => void toggleQrLock()}
                                                className="min-h-11 cursor-pointer items-start gap-2.5 py-2"
                                            >
                                                {selectedTable.qrOrderingLocked
                                                    ? <Unlock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                                                    : <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />}
                                                <span className="flex flex-col">
                                                    <span className="font-medium">{selectedTable.qrOrderingLocked ? 'QR siparişini aç' : 'QR siparişini kilitle'}</span>
                                                    <span className="text-xs text-muted-foreground">
                                                        {selectedTable.qrOrderingLocked
                                                            ? 'Masadaki her telefon QR ile sipariş gönderebilir.'
                                                            : 'Müşteri menüye bakar, hesabı görür; QR ile sipariş gönderemez.'}
                                                    </span>
                                                </span>
                                            </DropdownMenuItem>
                                            {tableOrder && (
                                                <>
                                                    <DropdownMenuSeparator />
                                                    <DropdownMenuItem
                                                        variant="destructive"
                                                        onSelect={() => setCancelConfirmOpen(true)}
                                                        className="min-h-11 cursor-pointer gap-2.5"
                                                    >
                                                        <Ban className="h-4 w-4" aria-hidden="true" />
                                                        Siparişi iptal et…
                                                    </DropdownMenuItem>
                                                </>
                                            )}
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                    <Button
                                        variant="ghost"
                                        size="icon-lg"
                                        onClick={closePanel}
                                        aria-label="Paneli kapat"
                                        className="text-muted-foreground pointer-coarse:size-11"
                                    >
                                        <X className="size-5" aria-hidden="true" />
                                    </Button>
                                </div>
                            </div>
                        </div>

                        {/* Hesap istendi: panelin en üstünde, hangi sekme açık olursa olsun. */}
                        {panelBillSince && (
                            <div className="shrink-0 border-b border-border px-6 py-3">
                                <BillRequestedBar
                                    variant="panel"
                                    since={panelBillSince}
                                    now={now}
                                    hint={<BillHintBadge paymentHint={selectedTable.billPaymentHint ?? tableOrder?.billPaymentHint} splitCount={selectedTable.billSplitCount ?? tableOrder?.billSplitCount} />}
                                    action={tableOrder && tableOrder.orderItems.length > 0 && (
                                        <Button variant="secondary" onClick={() => setPaymentOrder(tableOrder)} className="shrink-0 font-semibold">
                                            Ödeme Al
                                        </Button>
                                    )}
                                />
                            </div>
                        )}

                        {/* Bu masanın onay bekleyen QR siparişleri: panelin en üstünde Onayla/Reddet. */}
                        {(qrByTable.get(selectedTable.id) ?? 0) > 0 && (
                            <div className="shrink-0 max-h-[45vh] overflow-y-auto border-b border-border px-6 py-4">
                                <CustomerOrderRequests
                                    requests={orderRequests.filter(r => r.tableId === selectedTable.id)}
                                    title="Onay bekleyen QR sipariş"
                                    compact
                                    onChanged={() => {
                                        loadOrderRequests();
                                        void refreshTables();
                                        orderService.getOrderByTableId(selectedTable.id)
                                            .then(data => { if (data) { setTableOrder(data); setActiveTab('orders'); } })
                                            .catch(() => {});
                                    }}
                                />
                            </div>
                        )}

                        {/* Sekmeler */}
                        <Tabs value={activeTab} onValueChange={value => setActiveTab(value as PanelTab)} className="min-h-0 flex-1 flex-col gap-0">
                            <TabsList
                                variant="line"
                                className="w-full shrink-0 border-b border-border px-4 group-data-horizontal/tabs:h-auto [&>[data-slot=tabs-trigger]]:h-11 [&>[data-slot=tabs-trigger]]:text-body"
                            >
                                {visibleTabs.map(tab => (
                                    <TabsTrigger key={tab} value={tab}>
                                        {tab === 'orders' ? 'Siparişler' : tab === 'new-order' ? 'Yeni Sipariş' : 'Rezervasyon'}
                                    </TabsTrigger>
                                ))}
                            </TabsList>

                            <TabsContent value={activeTab} className="flex min-h-0 flex-col text-body">
                        {panelLoading ? (
                            <div className="flex-1 overflow-hidden px-4 py-4">
                                <SkeletonList rows={5} />
                            </div>
                        ) : panelError ? (
                            <div className="flex-1 overflow-y-auto px-4 py-4">
                                <PageError
                                    title="Masa bilgileri yüklenemedi"
                                    message={getApiErrorMessage(panelError, 'Bağlantınızı kontrol edip tekrar deneyin.')}
                                    onRetry={retryPanel}
                                />
                            </div>
                        ) : activeTab === 'new-order' ? (
                            <div className="flex-1 flex flex-col md:flex-row overflow-hidden min-h-0">
                                {/* Sol: Kategori çipleri + Ürün listesi */}
                                <div className="flex-1 flex flex-col overflow-hidden min-h-0 min-w-0">
                                    {/* Ürün araması: tüm kategorilerde, Türkçe harf/aksan duyarsız ("cay" → "Çay"); Esc temizler. */}
                                    <div className="shrink-0 px-4 pt-3">
                                        <div className="relative">
                                            <RbSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                                            <Input
                                                type="search"
                                                value={productQuery}
                                                onChange={e => setProductQuery(e.target.value)}
                                                onKeyDown={e => {
                                                    if (e.key === 'Escape' && productQuery) {
                                                        e.preventDefault();
                                                        e.stopPropagation();
                                                        setProductQuery('');
                                                    }
                                                }}
                                                placeholder="Ürün ara…"
                                                aria-label="Ürün ara (tüm kategorilerde)"
                                                enterKeyHint="search"
                                                autoComplete="off"
                                                className="pl-9 pr-11 pointer-coarse:h-11 [&::-webkit-search-cancel-button]:hidden"
                                            />
                                            {productQuery && (
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    onClick={() => setProductQuery('')}
                                                    aria-label="Aramayı temizle"
                                                    className="absolute right-0.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-coarse:size-10"
                                                >
                                                    <X aria-hidden="true" />
                                                </Button>
                                            )}
                                        </div>
                                    </div>
                                    {/* Kategori çipleri: sığmayan alt satıra geçer (yatay kaydırma tekerlekle yapılamıyordu); çok kategoride
                                        alan sınırlı kalır ve dikey kayar. Arama yazılıyken seçim yok sayılır; bir çipe basmak aramayı temizler. */}
                                    <div className="flex max-h-28 flex-wrap gap-2 overflow-y-auto px-4 py-3 shrink-0 border-b border-border">
                                        {/* Tümü: kategori filtresi yok (selectedCategoryId null). */}
                                        <Chip
                                            size="sm"
                                            selected={!foldedProductQuery && selectedCategoryId === null}
                                            onClick={() => { setSelectedCategoryId(null); setProductQuery(''); }}
                                        >
                                            Tümü
                                        </Chip>
                                        {/* Menüler: yalnızca satışta menü varsa. */}
                                        {setMenus.length > 0 && (
                                            <Chip
                                                size="sm"
                                                selected={!foldedProductQuery && selectedCategoryId === SET_MENUS_CHIP}
                                                onClick={() => { setSelectedCategoryId(SET_MENUS_CHIP); setProductQuery(''); }}
                                            >
                                                Menüler
                                            </Chip>
                                        )}
                                        {pickerCategories.map(cat => (
                                            <Chip
                                                key={cat.id}
                                                size="sm"
                                                selected={!foldedProductQuery && selectedCategoryId === cat.id}
                                                onClick={() => { setSelectedCategoryId(cat.id); setProductQuery(''); }}
                                            >
                                                {cat.name}
                                            </Chip>
                                        ))}
                                    </div>

                                    {/* Ürün listesi */}
                                    <div className="flex-1 overflow-y-auto px-4">
                                        {foldedProductQuery && (
                                            <p className="pt-3 text-xs text-muted-foreground" aria-live="polite">
                                                Tüm kategorilerde “{productQuery.trim()}”: {pickerResultCount} ürün
                                            </p>
                                        )}
                                        {pickerResultCount === 0 ? (
                                            <p className="text-center text-muted-foreground text-body py-8">
                                                {foldedProductQuery ? 'Aramaya uyan ürün yok' : 'Ürün bulunamadı'}
                                            </p>
                                        ) : (
                                            <>
                                            {showSections ? (
                                                <>
                                                    {filteredSetMenus.length > 0 && (
                                                        <section aria-label="Menüler">
                                                            <PickerSectionTitle>Menüler</PickerSectionTitle>
                                                            {filteredSetMenus.map(renderSetMenuRow)}
                                                        </section>
                                                    )}
                                                    {productSections.map(section => (
                                                        <section key={section.key} aria-label={section.title}>
                                                            <PickerSectionTitle>{section.title}</PickerSectionTitle>
                                                            {section.items.map(renderProductRow)}
                                                        </section>
                                                    ))}
                                                </>
                                            ) : (
                                                <>
                                                    {filteredSetMenus.map(renderSetMenuRow)}
                                                    {filteredProducts.map(renderProductRow)}
                                                </>
                                            )}
                                            </>
                                        )}
                                    </div>
                                </div>

                                {/* Sağ: Sepet + not + gönder */}
                                <div className="w-full md:w-90 shrink-0 max-h-[45vh] md:max-h-none border-t md:border-t-0 md:border-l border-border overflow-y-auto flex flex-col px-4 py-4">
                                    {cartCount === 0 ? (
                                        <p className="text-center text-muted-foreground text-body py-8">
                                            Sepetiniz boş.<br />Menüden ürün seçerek başlayın.
                                        </p>
                                    ) : (
                                        <>
                                            <div className="flex items-center justify-between mb-4">
                                                <span className="text-label text-muted-foreground tabular-nums">Sepet ({cartCount} ürün)</span>
                                                <span className="text-body font-bold tabular-nums text-foreground">{formatPrice(cartTotal)} ₺</span>
                                            </div>
                                            <Textarea
                                                value={orderNote}
                                                onChange={e => setOrderNote(e.target.value)}
                                                placeholder="Sipariş notu (isteğe bağlı) — örn. acısız, az pişmiş..."
                                                aria-label="Sipariş notu"
                                                rows={2}
                                                className="mb-3 shrink-0 resize-none"
                                            />
                                            <Button
                                                variant="primary"
                                                size="touch"
                                                onClick={handleSendOrder}
                                                loading={isSendingOrder}
                                                className="w-full shrink-0"
                                            >
                                                {isSendingOrder ? 'Gönderiliyor...' : 'Siparişi Gönder'}
                                            </Button>
                                        </>
                                    )}
                                </div>
                            </div>
                        ) : activeTab === 'reservation' ? (
                            selectedTable.status === 3 ? (
                                <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
                                    <div className="rounded-xl bg-rb-amber-bg text-rb-amber text-label px-4 py-3">
                                        Bu masa rezerve edilmiştir.
                                    </div>

                                    {activeReservation ? (
                                        <dl className="rounded-xl border border-border divide-y divide-border">
                                            <div className="flex justify-between items-center gap-3 px-4 py-3">
                                                <dt className="text-label text-muted-foreground">Ad Soyad</dt>
                                                <dd className="text-body font-bold text-foreground">{activeReservation.guestName || '—'}</dd>
                                            </div>
                                            {activeReservation.code && (
                                                <div className="flex justify-between items-center gap-3 px-4 py-3">
                                                    <dt className="text-label text-muted-foreground">Rezervasyon kodu</dt>
                                                    <dd className="font-mono text-body font-bold tracking-[0.08em] text-foreground">{activeReservation.code}</dd>
                                                </div>
                                            )}
                                            <div className="flex justify-between items-center gap-3 px-4 py-3">
                                                <dt className="text-label text-muted-foreground">Saat</dt>
                                                <dd className="text-body font-bold tabular-nums text-rb-amber">
                                                    {formatTime(activeReservation.reservationTime)}
                                                </dd>
                                            </div>
                                            <div className="flex justify-between items-center gap-3 px-4 py-3">
                                                <dt className="text-label text-muted-foreground">İletişim</dt>
                                                <dd className="text-body font-medium text-foreground">{activeReservation.contact || '—'}</dd>
                                            </div>
                                            <div className="flex justify-between items-center gap-3 px-4 py-3">
                                                <dt className="text-label text-muted-foreground">Not</dt>
                                                <dd className="text-body font-medium text-foreground text-right">{activeReservation.note || '—'}</dd>
                                            </div>
                                        </dl>
                                    ) : (
                                        <p className="text-center text-muted-foreground text-body py-6">
                                            Bu rezervasyon için detay girilmemiş.
                                        </p>
                                    )}

                                    <Button
                                        variant="success"
                                        size="touch"
                                        onClick={handleCustomerArrived}
                                        loading={arriving}
                                        disabled={cancelingReservation}
                                        className="w-full"
                                    >
                                        {arriving ? 'Açılıyor...' : 'Müşteri Geldi (Masayı Aç)'}
                                    </Button>

                                    <Button
                                        variant="destructive"
                                        size="touch"
                                        onClick={handleCancelReservation}
                                        loading={cancelingReservation}
                                        disabled={arriving}
                                        className="w-full"
                                    >
                                        {cancelingReservation ? 'İptal ediliyor...' : 'Rezervasyonu İptal Et'}
                                    </Button>
                                </div>
                            ) : (
                                <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
                                    <div className="rounded-xl bg-rb-amber-bg text-rb-amber text-label px-4 py-3">
                                        Bu masayı belirli bir saat için ayırın. Rezervasyon kaydedildiğinde masa durumu "Rezerve" olarak güncellenir.
                                    </div>

                                    <Field label="Ad Soyad" error={reservationErrors.name} required>
                                        <Input
                                            value={reservationName}
                                            onChange={e => { setReservationName(e.target.value); if (reservationErrors.name) setReservationErrors(prev => ({ ...prev, name: undefined })); }}
                                            placeholder="Misafir adı..."
                                            autoComplete="off"
                                        />
                                    </Field>

                                    <Field label="İletişim">
                                        <Input
                                            value={reservationContact}
                                            onChange={e => setReservationContact(e.target.value)}
                                            placeholder="Telefon numarası..."
                                            inputMode="tel"
                                            autoComplete="off"
                                        />
                                    </Field>

                                    <Field label="Rezervasyon Saati" error={reservationErrors.time} required>
                                        <Input
                                            value={reservationTime}
                                            onChange={e => { setReservationTime(formatTimeDigits(e.target.value)); if (reservationErrors.time) setReservationErrors(prev => ({ ...prev, time: undefined })); }}
                                            placeholder="19:30"
                                            inputMode="numeric"
                                            maxLength={5}
                                            className="tabular-nums"
                                        />
                                    </Field>

                                    <Field label="Not (isteğe bağlı)">
                                        <Input
                                            value={reservationNote}
                                            onChange={e => setReservationNote(e.target.value)}
                                            placeholder="Doğum günü, özel istek..."
                                        />
                                    </Field>

                                    <Button
                                        variant="primary"
                                        size="touch"
                                        onClick={handleSaveReservation}
                                        loading={savingReservation}
                                        className="w-full"
                                    >
                                        {savingReservation ? 'Kaydediliyor...' : 'Rezervasyonu Kaydet'}
                                    </Button>
                                </div>
                            )
                        ) : (
                            /* Siparişler sekmesi */
                            <div className="flex-1 overflow-y-auto px-4 py-3 flex flex-col">
                                {!tableOrder || tableOrder.orderItems.length === 0 ? (
                                    <p className="text-center text-muted-foreground text-body py-10">
                                        Aktif sipariş bulunmuyor
                                    </p>
                                ) : (
                                    <>
                                        {tableOrder.note && (
                                            <div className="rounded-xl bg-rb-amber-bg text-rb-amber text-label px-4 py-3 mb-3">
                                                <span className="font-bold">Not: </span>{tableOrder.note}
                                            </div>
                                        )}
                                        <div className="divide-y divide-border">
                                            {groupOrderLines(tableOrder.orderItems).map(({ key, item, quantity, total, statuses, contents }) => {
                                                const imageUrl = item.setMenuId
                                                    ? setMenus.find(m => m.id === item.setMenuId)?.imageUrl
                                                    : products.find(p => p.id === item.productId)?.imageUrl;
                                                const expanded = expandedLineKey === key;
                                                const editing = editingItemNoteId === item.id;
                                                const actionsId = `order-line-actions-${item.id}`;
                                                return (
                                                    <div key={key}>
                                                        {/* Satıra basınca altında işlemler açılır (aynı anda tek satır): not ekle/düzenle ve iptal. */}
                                                        <button
                                                            type="button"
                                                            aria-expanded={expanded}
                                                            aria-controls={actionsId}
                                                            onClick={() => setExpandedLineKey(expanded ? null : key)}
                                                            className="flex w-full min-h-11 items-center gap-3 rounded-lg py-3 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                                                        >
                                                            {imageUrl ? (
                                                                <img src={imageUrl} alt="" loading="lazy" className="h-12 w-12 rounded-lg object-cover shrink-0" />
                                                            ) : (
                                                                <span className="h-12 w-12 rounded-lg bg-muted flex items-center justify-center shrink-0">
                                                                    <ImageIcon className="h-5 w-5 text-muted-foreground/40" aria-hidden="true" />
                                                                </span>
                                                            )}
                                                            <span className="min-w-0 flex-1">
                                                                <span className="flex min-w-0 items-center gap-1.5 text-body text-foreground">
                                                                    <span className="shrink-0 font-bold tabular-nums">{quantity}×</span>
                                                                    <span className="truncate font-medium">{item.productName}</span>
                                                                    {item.isTakeaway && <TakeawayBadge />}
                                                                </span>
                                                                {contents && (
                                                                    <span className="mt-0.5 block truncate text-label text-muted-foreground">{contents}</span>
                                                                )}
                                                                <span className="mt-1 flex flex-wrap gap-1">
                                                                    {statuses.map(([status, count]) => (
                                                                        <span
                                                                            key={status}
                                                                            className={`rounded-full px-2 py-0.5 text-xs font-medium tabular-nums ${ORDER_ITEM_STATUS_CHIP[status] ?? 'bg-muted text-muted-foreground'}`}
                                                                        >
                                                                            {statuses.length > 1 || quantity > count
                                                                                ? `${count} ${(ORDER_ITEM_STATUS_LABELS[status] ?? '').toLocaleLowerCase('tr-TR')}`
                                                                                : ORDER_ITEM_STATUS_LABELS[status]}
                                                                        </span>
                                                                    ))}
                                                                </span>
                                                                {!editing && item.note && (
                                                                    <span className="mt-1 block truncate text-xs text-rb-amber">Not: {item.note}</span>
                                                                )}
                                                            </span>
                                                            <span className="text-body font-semibold tabular-nums text-foreground shrink-0">{formatPrice(total)} ₺</span>
                                                            <ChevronDown
                                                                className={`size-4 shrink-0 text-muted-foreground transition-transform ${expanded ? 'rotate-180' : ''}`}
                                                                aria-hidden="true"
                                                            />
                                                        </button>
                                                        {editing && (
                                                            <div className="pb-3 pl-15">
                                                                <Input
                                                                    id={`order-item-note-${item.id}`}
                                                                    size="sm"
                                                                    autoFocus
                                                                    value={itemNoteDraft}
                                                                    onChange={e => setItemNoteDraft(e.target.value)}
                                                                    onBlur={() => commitItemNote(item.id)}
                                                                    onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                                                                    placeholder="Ürün notu ekle..."
                                                                    aria-label={`${item.productName} ürün notu`}
                                                                />
                                                            </div>
                                                        )}
                                                        {expanded && (
                                                            <div id={actionsId} className="flex gap-2 pb-3 pl-15">
                                                                <Button
                                                                    variant="secondary"
                                                                    size="touch"
                                                                    onClick={() => { setExpandedLineKey(null); startEditingItemNote(item.id, item.note); }}
                                                                    className="flex-1 basis-0 min-w-0 px-3"
                                                                >
                                                                    <RbPencil aria-hidden="true" />
                                                                    {item.note ? 'Notu düzenle' : 'Not ekle'}
                                                                </Button>
                                                                {/* Tek dokunuşla iptal yok: adet/sebep soran onay penceresi açılır. */}
                                                                <Button
                                                                    variant="danger-ghost"
                                                                    size="touch"
                                                                    onClick={() => { setExpandedLineKey(null); setCancelItem(item); }}
                                                                    className="flex-1 basis-0 min-w-0 px-3"
                                                                >
                                                                    <Ban aria-hidden="true" />
                                                                    İptal et…
                                                                </Button>
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                        <div className="flex justify-between pt-4 mt-2 border-t border-border text-body font-bold tabular-nums text-foreground">
                                            <span>Ara Toplam</span>
                                            <span>{formatPrice(tableOrder.totalPrice)} ₺</span>
                                        </div>
                                        {(tableOrder.paidAmount ?? 0) > 0 && (
                                            <div className="flex justify-between pt-1.5 text-label font-semibold tabular-nums">
                                                <span className="text-rb-green">Ödenen {formatPrice(tableOrder.paidAmount ?? 0)} ₺</span>
                                                <span className="text-foreground">Kalan {formatPrice(tableOrder.remainingAmount ?? tableOrder.totalPrice)} ₺</span>
                                            </div>
                                        )}
                                    </>
                                )}

                                {/* Masayı Taşı · Ödeme Al — panelin altına yapışık; Ödeme Al ana işlem (geniş, dolu).
                                    "Siparişi iptal et" burada değil: başlıktaki "⋯ Masa işlemleri" menüsünde, onay penceresiyle.
                                    Siparişte ürün yoksa (yanlış açılmış masa) Ödeme Al da yoktur; o zaman iptal burada küçük ve sade durur. */}
                                {tableOrder && (
                                    <div className="sticky bottom-0 mt-auto -mx-4 px-4 pt-3 pb-1 bg-background border-t border-border">
                                        <div className="flex gap-2">
                                            <Button
                                                variant="secondary"
                                                size="touch"
                                                onClick={() => setTransferModalOpen(true)}
                                                className="flex-1 basis-0 min-w-0 px-2"
                                            >
                                                Masayı Taşı
                                            </Button>
                                            {tableOrder.orderItems.length > 0 ? (
                                                <Button
                                                    variant="primary"
                                                    size="touch"
                                                    onClick={() => setPaymentOrder(tableOrder)}
                                                    className="flex-[2] basis-0 min-w-0 px-3 font-bold"
                                                >
                                                    Ödeme Al · <span className="tabular-nums">{formatPrice(tableOrder.remainingAmount ?? tableOrder.totalPrice)} ₺</span>
                                                </Button>
                                            ) : (
                                                <Button
                                                    variant="destructive"
                                                    size="touch"
                                                    onClick={() => setCancelConfirmOpen(true)}
                                                    className="shrink-0 px-3 font-medium"
                                                >
                                                    Siparişi iptal et
                                                </Button>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                            </TabsContent>
                        </Tabs>

                        {/* Menü seçim penceresi (garson ekranındakiyle aynı): panelin altından açılır. Esc yalnız bunu kapatır
                            (açıkken panel "dirty"dir). */}
                        {setPicker && pickerSetMenu && (
                            <SetMenuSheet
                                key={`${setPicker.setMenuId}:${setPicker.lineId ?? 'new'}`}
                                setMenu={pickerSetMenu}
                                line={pickerSetLine}
                                onChange={(selections, note) => {
                                    if (setPicker.lineId) setSetMenuLines(prev => updateSetLine(prev, setPicker.lineId!, { selections, note }));
                                }}
                                onAdd={(selections, note) => setSetMenuLines(prev => addSet(prev, pickerSetMenu.id, selections, note))}
                                onClose={closeSetPicker}
                            />
                        )}
                    </ModalPanel>
                </Modal>
            )}

            {/* Ödeme paneli: hazırlık (bölme, indirim, nakit) varken dışarı tıklama ve Escape kapatmaz. */}
            {paymentOrder && (
                <Modal variant="sheet" onClose={closePayment} dirty={paymentDirty} overlayClassName="z-80 bg-black/60">
                    <ModalPanel variant="sheet" className="w-full md:w-190 lg:w-240">
                        <ModalTitle className="sr-only">
                            {selectedTable ? `${selectedTable.name} · Ödeme` : 'Ödeme'}
                        </ModalTitle>
                        <PaymentPanel
                            order={paymentOrder}
                            cashRegisterMode="manual"
                            onPartialPayment={() => void refreshTables()}
                            onClose={closePayment}
                            onDirtyChange={setPaymentDirty}
                            onComplete={async () => {
                                closePayment();
                                await refreshTables();
                                closePanel();
                            }}
                        />
                    </ModalPanel>
                </Modal>
            )}

            {/* Masayı Taşı modalı */}
            {transferModalOpen && selectedTable && (
                <TableTransferModal
                    sourceTable={selectedTable}
                    tables={tables}
                    onClose={() => setTransferModalOpen(false)}
                    onDone={async () => {
                        setTransferModalOpen(false);
                        await refreshTables();
                        closePanel();
                    }}
                />
            )}

            {/* Ürün bazlı iptal: satırın bir kısmı ya da tamamı */}
            {tableOrder && (
                <CancelOrderItemDialog
                    order={tableOrder}
                    item={cancelItem}
                    onClose={() => setCancelItem(null)}
                    onCancelled={() => {
                        if (selectedTable) {
                            orderService.getOrderByTableId(selectedTable.id.toString()).then(setTableOrder).catch(() => {});
                        }
                        void refreshTables();
                    }}
                />
            )}

            {/* Siparişi İptal Et onayı (eski adı "Masayı Kapat"; iptal ediyordu, adı yanıltıcıydı) */}
            <AlertDialog open={cancelConfirmOpen} onOpenChange={setCancelConfirmOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Siparişi iptal et</AlertDialogTitle>
                        <AlertDialogDescription>{selectedTable?.name} için aktif sipariş iptal edilecek ve masa boşaltılacak. Bu işlem ödeme almaz ve geri alınamaz. Emin misiniz?</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Vazgeç</AlertDialogCancel>
                        <AlertDialogAction onClick={handleCancelOrder} variant="danger">Siparişi İptal Et</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}

// Ürün seçicide "Tümü" bölüm başlığı (Menüler, İçecekler…): kaydırırken üstte kalır.
function PickerSectionTitle({ children }: { children: ReactNode }) {
    return (
        <h3 className="sticky top-0 z-10 -mx-4 border-b border-border bg-card/95 px-4 pb-1.5 pt-4 text-label font-bold uppercase tracking-wide text-muted-foreground backdrop-blur-sm">
            {children}
        </h3>
    );
}

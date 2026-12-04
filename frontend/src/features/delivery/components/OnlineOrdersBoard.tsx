import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ChevronDown, ChevronRight, Columns3, List, MoreHorizontal, X, type LucideIcon } from 'lucide-react';
import { RbBag, RbBank, RbBanknote, RbCashRegister, RbChefHat, RbCreditCard, RbMapPin, RbStore, RbClipboardCheck, RbCourier, RbPackage, RbPhone, RbSearch, RbSettings } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Modal, ModalTitle } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { SegmentedControl } from '@/components/ui/chip';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { InlineError, PageError } from '@/components/ui/page-state';
import { PageHeader } from '@/components/ui/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { SwitchTrack } from '@/components/ui/switch';
import CourierCashPanel from '@/pages/cashier/components/CourierCashPanel';
import type { CourierCashSummary } from '@/features/courier/types';
import { getApiErrorMessage } from '@/lib/apiError';
import { formatElapsed, formatMinutes, formatPrice, formatTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { deliveryService, type OnlineOrderingStatus } from '../api/deliveryService';
import {
    ETA_CHOICES, PICKUP_ETA_CHOICES, boardColumnOf, countdownText, deliveryLateness, mergeBoardOrders, orderTitle, type BoardColumnKey,
} from '../deliveryStatus';
import { markOnlineOrderSeen, subscribeOnlineOrders } from '../onlineOrdersHub';
import { DeliveryStatus, DoorPayment, doorPaymentWord, type DeliveryLine, type DeliveryOrder } from '../types';
import { useMenuImages } from '../useMenuImages';
import CourierPicker from './CourierPicker';
import DeliveryOrderDetail from './DeliveryOrderDetail';
import PickupBadge from './PickupBadge';
import PhoneOrderBadge from './PhoneOrderBadge';
import PhoneOrderSheet from './PhoneOrderSheet';
import LatenessBadge from './LatenessBadge';

interface Props {
    /** Engelleme (telefon kara listesi) yalnızca Owner/Admin. */
    canBlockPhone: boolean;
    /** Kök kutunun iç boşluğu; yönetici sayfası kendi boşluğunu verdiği için "" geçer. */
    className?: string;
    /** Yönetici sayfası: üst satırdaki büyük başlık (kasiyer sekmesinde yok). */
    title?: string;
    /** Yönetici sayfası: "⋯" menüsünde "Ayarlar" bağlantısı (online sipariş ayarları). */
    settingsHref?: string;
}

type View = 'board' | 'list';

/** Panonun beş sütunu; son sütun bugün teslim edilenler. Reddedilen/iptal edilen panoda yok. */
type LaneKey = BoardColumnKey;

// Her sütunun ikonu ve tek satırlık "burada ne var" açıklaması: sütunlar boşken de ayırt edilsin.
const LANES: { key: LaneKey; label: string; hint: string; empty: string; icon: typeof RbBag }[] = [
    { key: 'new', label: 'Yeni', hint: 'Onay bekliyor', empty: 'Yeni sipariş yok', icon: RbBag },
    { key: 'preparing', label: 'Mutfakta', hint: 'Hazırlanıyor', empty: 'Mutfakta sipariş yok', icon: RbChefHat },
    { key: 'ready', label: 'Hazır', hint: 'Kurye ya da müşteri bekliyor', empty: 'Bekleyen sipariş yok', icon: RbPackage },
    { key: 'onTheWay', label: 'Yolda', hint: 'Kuryede, teslim ediliyor', empty: 'Yolda sipariş yok', icon: RbCourier },
    { key: 'delivered', label: 'Teslim edildi', hint: 'Bugün', empty: 'Bugün teslim edilen yok', icon: RbClipboardCheck },
];

/** Liste görünümündeki durum rozetleri (DESIGN.md §1 rol renkleri). Pano kartlarında rozet yok. */
const STATUS_TONE: Record<BoardColumnKey, { label: string; badge: 'info' | 'busy' | 'success' | 'neutral' }> = {
    new: { label: 'Onay bekliyor', badge: 'info' },
    preparing: { label: 'Mutfakta', badge: 'busy' },
    ready: { label: 'Hazır', badge: 'success' },
    onTheWay: { label: 'Yolda', badge: 'neutral' },
    delivered: { label: 'Teslim edildi', badge: 'neutral' },
};

/** Gecikme kısa yazılır ki kartın sağ üstünde tek satırda kalsın: bir günü geçince yalnız gün ("13 gün"). */
function shortDuration(minutes: number): string {
    return minutes >= 1440 ? `${Math.floor(minutes / 1440)} gün` : formatMinutes(minutes);
}

/** Klavye odağı: uygulamanın tek halkası (Button/Chip ile aynı). */
const FOCUS = 'outline-none focus-visible:ring-3 focus-visible:ring-ring/50';

/**
 * Sütun ızgarası (kapsayıcı genişliğine göre): telefon 1, tablet/kasiyer sekmesi 2, geniş 4, çok geniş (≥90rem) 5.
 * 4 sütunda "Teslim edildi" alta tam satır iner (Lane içinde col-span); 5 sütun dar ekranda kartları sıkıştırır.
 */
const LANE_GRID = 'grid grid-cols-1 gap-4 @3xl:grid-cols-2 @6xl:grid-cols-4 @[90rem]:grid-cols-5';

// Gel al siparişine kurye atanmaz; müşteri restorandan alır.
const canAssignCourier = (order: DeliveryOrder) => !order.isPickup
    && (order.status === DeliveryStatus.Accepted || order.status === DeliveryStatus.Preparing || order.status === DeliveryStatus.Ready);

/** Gel al: onaylanmış, müşteriye henüz verilmemiş (mutfak "hazır" demeden de müşteri gelebilir). */
const canHandOverPickup = (order: DeliveryOrder) => !!order.isPickup
    && (order.status === DeliveryStatus.Accepted || order.status === DeliveryStatus.Preparing || order.status === DeliveryStatus.Ready);

function timeOf(iso?: string | null): string {
    return iso ? formatTime(iso) : '';
}

function itemCount(order: DeliveryOrder): number {
    return order.lines.reduce((sum, l) => sum + l.quantity, 0);
}

function firstName(name: string): string {
    return name.trim().split(/\s+/)[0] ?? name;
}

/** Hazır, kuryesi atanmış paket: personel "Kurye aldı · Yola çıkar" diyebilir (sunucu: yalnız Hazır + kurye atanmış). */
const canDispatch = (order: DeliveryOrder) => !order.isPickup && order.status === DeliveryStatus.Ready && !!order.courierUserId;

/**
 * Siparişin ŞU ANKİ adımında geçen süre (baştan sona tek saat değil): mutfakta → kabulden beri, yolda → yola çıkıştan
 * beri. Hazır adımının süresi yok: sunucu "hazır" anını siparişte tutmuyor (readyAt yok). Söz verilen saate göre
 * gecikme ayrı rozet olarak gösterilir.
 */
function stageElapsed(order: DeliveryOrder, now: number): string | null {
    if (order.status === DeliveryStatus.Accepted || order.status === DeliveryStatus.Preparing) {
        return `Mutfakta ${formatElapsed(order.acceptedAt ?? order.createdAt, now)}`;
    }
    if (order.status === DeliveryStatus.OnTheWay && order.dispatchedAt) {
        return `Yolda ${formatElapsed(order.dispatchedAt, now)}`;
    }
    return null;
}

const isUrgent = (order: DeliveryOrder, now: number) =>
    !!order.autoRejectAt && new Date(order.autoRejectAt).getTime() - now < 2 * 60_000;

function etaChoicesFor(order: DeliveryOrder): number[] {
    const choices: readonly number[] = order.isPickup ? PICKUP_ETA_CHOICES : ETA_CHOICES;
    const suggested = order.suggestedEtaMinutes > 0 ? order.suggestedEtaMinutes : 30;
    return choices.includes(suggested)
        ? [...choices]
        : [...choices, suggested].sort((a, b) => a - b).slice(-4);
}

/** Akış sırası: söz verilen saate en yakın (geciken) üstte; söz yoksa geliş sırası. */
function byPromise(a: DeliveryOrder, b: DeliveryOrder, now: number): number {
    const pa = deliveryLateness(a, now)?.promisedAt.getTime() ?? Infinity;
    const pb = deliveryLateness(b, now)?.promisedAt.getTime() ?? Infinity;
    return pa - pb || a.createdAt.localeCompare(b.createdAt);
}

// Online paket siparişler panosu: kasiyer ekranında sekme, yöneticide /admin/online-orders sayfası.
// Üst satır: başlık, "Siparişe açık" anahtarı ve "⋯" menüsü (kurye kasası, liste görünümü, ayarlar). Ses üst çubuktaki
// tek ses menüsünde. Pano beş sütun: Yeni → Mutfakta → Hazır → Yolda → Teslim edildi (bugün); kartta numara, müşteri,
// tutar, mahalle · ürün sayısı · ödeme, adımın süresi ve kurye, altta o adımın tek işi. "Hazır" yalnız mutfak ekranından gelir (masa siparişleriyle aynı): Mutfakta
// sütununda "Hazır" düğmesi yok (yalnız kurye atama / gel al teslim kısayolu). Renk yalnız uyarıda (gecikme, IBAN simgesi, kuryede bekleyen para). Karta dokununca ayrıntı sağdan
// açılır. "Liste" görünümü (yoğun şube: filtre ve arama) menüden açılır. Canlı olaylar uyarılarla aynı bağlantıdan.
export default function OnlineOrdersBoard({ canBlockPhone, className, title, settingsHref }: Props) {
    const [params, setParams] = useSearchParams();
    const [orders, setOrders] = useState<DeliveryOrder[] | null>(null);
    const [couriers, setCouriers] = useState<CourierCashSummary[]>([]);
    const [status, setStatus] = useState<OnlineOrderingStatus | null>(null);
    const [loadFailed, setLoadFailed] = useState(false);
    const [view, setView] = useState<View>('board');
    // Kartlardaki küçük ürün görselleri (menüden productId / setMenuId ile eşlenir).
    const getImage = useMenuImages();
    const [now, setNow] = useState(() => Date.now());
    const [pausing, setPausing] = useState(false);
    /** Kartın altında kurye seçicisi açık olan sipariş (aynı anda bir tane). */
    const [pickerFor, setPickerFor] = useState<string | null>(null);
    const [assigning, setAssigning] = useState(false);
    /** Kabul işlemi süren sipariş. */
    const [actingId, setActingId] = useState<string | null>(null);
    /** Seçilen teslim süresi (seçilmediyse bölgenin önerisi). */
    const [etaFor, setEtaFor] = useState<Record<string, number>>({});
    /** Detay "Reddet" adımında açılsın (liste görünümündeki Reddet düğmesi). */
    const [rejectFor, setRejectFor] = useState<string | null>(null);
    /** Kurye kasası çekmecesi; courierId verilirse o kurye açık gelir. */
    const [kasa, setKasa] = useState<{ courierId?: string } | null>(() => (params.get('kasa') !== null ? {} : null));
    /** "Telefon siparişi" penceresi. */
    const [phoneOrderOpen, setPhoneOrderOpen] = useState(false);
    const reloadTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    const selectedId = params.get('siparis');

    // "?kasa=1" ile gelinirse (ör. Verileri sil engelinden) kurye kasası açık başlar; parametre adresten silinir.
    const openKasaParam = params.get('kasa') !== null;
    useEffect(() => {
        if (!openKasaParam) return;
        setParams(prev => {
            const next = new URLSearchParams(prev);
            next.delete('kasa');
            return next;
        }, { replace: true });
    }, [openKasaParam, setParams]);

    const load = useCallback(() => {
        Promise.all([deliveryService.getOrders('active'), deliveryService.getOrders('today')])
            .then(([active, today]) => {
                setOrders(mergeBoardOrders(active, today));
                setLoadFailed(false);
            })
            .catch(() => setLoadFailed(true));
        deliveryService.getCouriers().then(setCouriers).catch(() => {});
    }, []);

    const loadStatus = useCallback(() => {
        deliveryService.getStatus().then(setStatus).catch(() => {});
    }, []);

    useEffect(() => {
        load();
        loadStatus();
        // Art arda gelen olaylar (kabul + mutfak) tek yenilemede toplanır.
        const unsubscribe = subscribeOnlineOrders(() => {
            if (reloadTimer.current) clearTimeout(reloadTimer.current);
            reloadTimer.current = setTimeout(load, 250);
        });
        const onFocus = () => { load(); loadStatus(); };
        window.addEventListener('focus', onFocus);
        return () => {
            unsubscribe();
            window.removeEventListener('focus', onFocus);
            if (reloadTimer.current) clearTimeout(reloadTimer.current);
        };
    }, [load, loadStatus]);

    const hasNew = (orders ?? []).some(o => o.status === DeliveryStatus.Received);
    useEffect(() => {
        // Yeni sipariş varken geri sayım saniyede bir, yoksa yaş ve gecikme bilgisi yarım dakikada bir yenilenir.
        const timer = setInterval(() => setNow(Date.now()), hasNew ? 1000 : 30_000);
        return () => clearInterval(timer);
    }, [hasNew]);

    // Açılan yeni siparişin uyarısı ve sesi bu cihazda susar.
    useEffect(() => {
        if (selectedId) markOnlineOrderSeen(selectedId);
    }, [selectedId]);

    const columns = useMemo(() => {
        const grouped: Record<BoardColumnKey, DeliveryOrder[]> = { new: [], preparing: [], ready: [], onTheWay: [], delivered: [] };
        for (const order of orders ?? []) {
            const key = boardColumnOf(order.status);
            if (key) grouped[key].push(order);
        }
        // Yeniler otomatik rete en yakın üstte; teslim edilenler en yeni üstte.
        grouped.new.sort((a, b) => (a.autoRejectAt ?? a.createdAt).localeCompare(b.autoRejectAt ?? b.createdAt));
        grouped.delivered.sort((a, b) => (b.deliveredAt ?? b.createdAt).localeCompare(a.deliveredAt ?? a.createdAt));
        return grouped;
    }, [orders]);

    const courierCash = couriers.reduce((sum, c) => sum + c.outstandingCash, 0);

    const selected = selectedId ? (orders ?? []).find(o => o.id === selectedId) ?? null : null;

    const openOrder = (id: string, reject = false) => {
        setRejectFor(reject ? id : null);
        setParams(prev => {
            const next = new URLSearchParams(prev);
            next.set('siparis', id);
            return next;
        });
    };
    const closeOrder = () => {
        setRejectFor(null);
        setParams(prev => {
            const next = new URLSearchParams(prev);
            next.delete('siparis');
            return next;
        }, { replace: true });
    };

    // Anahtar "Siparişe açık" gösterir (açık = sipariş alınıyor); sunucudaki alan "paused" (tersi) olarak kalır.
    const setOpen = async (open: boolean) => {
        setPausing(true);
        try {
            const result = await deliveryService.setPaused(!open);
            setStatus(result);
            toast.success(result.paused ? 'Online sipariş durduruldu. Müşteriler şu an sipariş veremez.' : 'Online sipariş yeniden açıldı.');
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Online sipariş durumu değiştirilemedi.'));
        } finally {
            setPausing(false);
            // Durdurma olay göndermez; başka bir ekranın değiştirmiş olabileceğine karşı yeniden okunur.
            loadStatus();
        }
    };

    const assignFromCard = async (order: DeliveryOrder, courierUserId: string | null) => {
        setAssigning(true);
        try {
            await deliveryService.assignCourier(order.id, courierUserId);
            const name = couriers.find(c => c.userId === courierUserId)?.fullName;
            toast.success(courierUserId
                ? `${orderTitle(order)} · kurye ${name ?? ''} atandı.`
                : `${orderTitle(order)} · kurye ataması kaldırıldı.`);
            setPickerFor(null);
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Kurye atanamadı.'));
        } finally {
            setAssigning(false);
            load();
        }
    };

    const etaOf = (order: DeliveryOrder) => etaFor[order.id] ?? (order.suggestedEtaMinutes > 0 ? order.suggestedEtaMinutes : 30);

    const acceptFromCard = async (order: DeliveryOrder) => {
        const eta = etaOf(order);
        setActingId(order.id);
        markOnlineOrderSeen(order.id);
        try {
            await deliveryService.accept(order.id, eta);
            toast.success(`${orderTitle(order)} kabul edildi · ${eta} dk. Mutfağa gönderildi.`);
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Sipariş kabul edilemedi.'));
        } finally {
            setActingId(null);
            load();
        }
    };

    // "Kurye aldı · Yola çıkar": kuryenin kendi "Yola çıktım"ı ile aynı geçiş, kasadan yapılır.
    const dispatchFromCard = async (order: DeliveryOrder) => {
        setActingId(order.id);
        try {
            await deliveryService.dispatch(order.id);
            toast.success(`${orderTitle(order)} yola çıktı${order.courierName ? ` · ${order.courierName}` : ''}.`);
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Sipariş yola çıkarılamadı.'));
        } finally {
            setActingId(null);
            load();
        }
    };

    const togglePicker = (id: string) => setPickerFor(prev => (prev === id ? null : id));

    const deliveredTotal = columns.delivered.reduce((sum, o) => sum + (o.collectedAmount ?? o.total), 0);
    const paused = !!status?.enabled && status.paused;

    return (
        <div className={cn('flex min-h-0 flex-1 flex-col gap-5', className ?? 'overflow-y-auto p-4 sm:p-6')}>
            <BoardHeader
                title={title}
                settingsHref={settingsHref}
                status={status}
                pausing={pausing}
                onSetOpen={setOpen}
                view={view}
                onView={setView}
                courierCash={courierCash}
                onOpenKasa={() => setKasa({})}
                onPhoneOrder={() => setPhoneOrderOpen(true)}
            />

            {paused && (
                <div role="status" className="flex flex-wrap items-center gap-3 rounded-xl border border-rb-red/40 bg-rb-red-bg px-4 py-2.5">
                    <p className="flex-1 text-body font-semibold text-rb-red">Online sipariş durduruldu · müşteriler şu an sipariş veremez.</p>
                    <Button variant="secondary" size="touch" onClick={() => setOpen(true)} loading={pausing}>
                        Yeniden aç
                    </Button>
                </div>
            )}

            {/* Liste ekrandayken yenileme başarısız: eski liste kalır, üstte şerit. */}
            {orders !== null && loadFailed && <InlineError onRetry={load} />}

            {orders === null ? (
                loadFailed ? (
                    <PageError size="touch" title="Paket siparişler yüklenemedi" onRetry={load} />
                ) : (
                    <div role="status" aria-label="Yükleniyor" className="@container">
                        <div className={LANE_GRID}>
                            {[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-64 rounded-2xl" />)}
                        </div>
                    </div>
                )
            ) : view === 'list' ? (
                <ListView
                    orders={orders}
                    now={now}
                    couriers={couriers}
                    pickerFor={pickerFor}
                    onTogglePicker={togglePicker}
                    assigning={assigning}
                    onAssign={assignFromCard}
                    actingId={actingId}
                    etaOf={etaOf}
                    onAccept={acceptFromCard}
                    onOpen={openOrder}
                />
            ) : (
                <>
                    {/* Sütun sayısı kapsayıcıya göre: çok geniş 5, geniş 4 (+ teslim edilenler altta tam satır),
                        kasiyer sekmesi/tablet 2, telefon 1. */}
                    <div className="@container">
                        <div className={LANE_GRID}>
                            {LANES.map(lane => {
                                if (lane.key === 'delivered') {
                                    return (
                                        <Lane key={lane.key} lane={lane} count={columns.delivered.length} total={deliveredTotal} paused={paused}>
                                            {columns.delivered.map(order => (
                                                <DeliveredCard
                                                    key={order.id}
                                                    order={order}
                                                    now={now}
                                                    onOpen={() => openOrder(order.id)}
                                                    onOpenKasa={() => setKasa({ courierId: order.courierUserId ?? undefined })}
                                                />
                                            ))}
                                        </Lane>
                                    );
                                }
                                const laneOrders = lane.key === 'new'
                                    ? columns.new
                                    : [...columns[lane.key]].sort((a, b) => byPromise(a, b, now));
                                return (
                                    <Lane key={lane.key} lane={lane} count={laneOrders.length} paused={paused}>
                                        {laneOrders.map(order => (
                                            <OrderCard
                                                key={order.id}
                                                order={order}
                                                laneKey={lane.key}
                                                now={now}
                                                couriers={couriers}
                                                pickerOpen={pickerFor === order.id}
                                                onTogglePicker={() => togglePicker(order.id)}
                                                assigning={assigning}
                                                onAssign={id => assignFromCard(order, id)}
                                                busy={actingId === order.id}
                                                eta={etaOf(order)}
                                                onEta={m => setEtaFor(prev => ({ ...prev, [order.id]: m }))}
                                                onAccept={() => acceptFromCard(order)}
                                                onDispatch={() => dispatchFromCard(order)}
                                                onOpen={() => openOrder(order.id)}
                                                getImage={getImage}
                                            />
                                        ))}
                                    </Lane>
                                );
                            })}
                        </div>
                    </div>
                </>
            )}

            {selected && (
                <DeliveryOrderDetail
                    key={selected.id}
                    order={selected}
                    couriers={couriers}
                    canBlockPhone={canBlockPhone}
                    now={now}
                    onClose={closeOrder}
                    onChanged={load}
                    initialStep={rejectFor === selected.id && selected.status === DeliveryStatus.Received ? 'reject' : 'main'}
                />
            )}

            {phoneOrderOpen && <PhoneOrderSheet onClose={() => setPhoneOrderOpen(false)} onCreated={load} />}

            {kasa && (
                <Modal onClose={() => { setKasa(null); load(); }} overlayClassName="z-80 items-stretch justify-end overflow-hidden bg-black/40">
                    <aside className="flex h-dvh w-full max-w-xl flex-col bg-background shadow-xl motion-safe:animate-in motion-safe:slide-in-from-right-10 motion-safe:fade-in motion-safe:duration-200">
                        <div className="flex items-center justify-between gap-3 border-b border-border bg-card px-5 py-4">
                            <ModalTitle className="text-heading font-bold text-foreground">Kurye kasası</ModalTitle>
                            <Button variant="ghost" size="icon-touch" onClick={() => { setKasa(null); load(); }} aria-label="Kapat" className="text-muted-foreground">
                                <X aria-hidden="true" />
                            </Button>
                        </div>
                        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
                            <CourierCashPanel initialCourierId={kasa.courierId} />
                        </div>
                    </aside>
                </Modal>
            )}
        </div>
    );
}

// ── Üst satır ─────────────────────────────────────────────────────────────────────────────────

interface HeaderProps {
    title?: string;
    settingsHref?: string;
    status: OnlineOrderingStatus | null;
    pausing: boolean;
    onSetOpen: (open: boolean) => void;
    view: View;
    onView: (view: View) => void;
    courierCash: number;
    onOpenKasa: () => void;
    onPhoneOrder: () => void;
}

// Solda başlık (yönetici sayfasında; kasiyer sekmesinde başlık yok), sağda "Siparişe açık" anahtarı ve "⋯" menüsü.
// İkincil her şey (kurye kasası, liste görünümü, ayarlar) menüde. Ses düğmesi yok: üst çubuktaki tek ses menüsü
// (HeaderSoundMenu). Elle yenileme yok: pano canlı olaylarla, bağlantı geri gelince ve pencereye dönünce yenilenir.
function BoardHeader({ title, settingsHref, status, pausing, onSetOpen, view, onView, courierCash, onOpenKasa, onPhoneOrder }: HeaderProps) {
    const open = !!status?.enabled && !status.paused;
    const pill = 'inline-flex min-h-11 items-center gap-2.5 rounded-full border border-border bg-card px-4 text-body font-semibold whitespace-nowrap';
    const itemClass = 'min-h-11 gap-2.5 px-3 text-body';

    const controls = (
        <>
            {view === 'list' && (
                <Button variant="secondary" size="touch" className="h-11" onClick={() => onView('board')}>
                    <Columns3 aria-hidden="true" />Panoya dön
                </Button>
            )}

            {/* Telefonla gelen sipariş: ikincil düğme (altın dolu yalnız kartlardaki "Kabul et"). */}
            <Button variant="secondary" size="touch" className="h-11" onClick={onPhoneOrder}>
                <RbPhone aria-hidden="true" />Telefon siparişi
            </Button>

            {!status ? (
                <span className={cn(pill, 'text-muted-foreground')}>Durum okunuyor…</span>
            ) : !status.enabled ? (
                <span className={cn(pill, 'text-muted-foreground')}>Ayarlarda kapalı</span>
            ) : (
                <button
                    type="button"
                    role="switch"
                    aria-checked={open}
                    disabled={pausing}
                    onClick={() => onSetOpen(!open)}
                    title={open ? 'Durdurmak için dokunun' : 'Yeniden açmak için dokunun'}
                    className={cn(pill, 'text-foreground hover:border-muted-foreground/50 disabled:opacity-50', FOCUS)}
                >
                    <SwitchTrack checked={open} />
                    Siparişe açık
                </button>
            )}

            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button variant="secondary" size="icon-touch" aria-label="Diğer: kurye kasası, liste görünümü, ayarlar">
                        <MoreHorizontal aria-hidden="true" />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" sideOffset={8} className="w-64">
                    <DropdownMenuItem className={itemClass} onSelect={onOpenKasa}>
                        <RbCourier aria-hidden="true" />
                        <span className="flex-1">Kurye kasası</span>
                        <span className="tabular-nums text-muted-foreground">{formatPrice(courierCash)} ₺</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem className={itemClass} onSelect={() => onView(view === 'board' ? 'list' : 'board')}>
                        {view === 'board' ? <List aria-hidden="true" /> : <Columns3 aria-hidden="true" />}
                        {view === 'board' ? 'Liste görünümü' : 'Pano görünümü'}
                    </DropdownMenuItem>
                    {settingsHref && (
                        <DropdownMenuItem className={itemClass} asChild>
                            <Link to={settingsHref}>
                                <RbSettings aria-hidden="true" />Ayarlar
                            </Link>
                        </DropdownMenuItem>
                    )}
                </DropdownMenuContent>
            </DropdownMenu>
        </>
    );

    if (title) {
        return <PageHeader title={title} actions={controls} />;
    }

    return <div className="flex flex-wrap items-center justify-end gap-2">{controls}</div>;
}

// ── Sütun ─────────────────────────────────────────────────────────────────────────────────────

// Sütun: her biri kendi çukur yüzeyinde (sütunlar arası ayrım net), başlıkta ikon + ad + sayı + kısa açıklama.
// "Yeni" altın tonlu yüzeyde, sayısı altın (dikkat orada). Boş sütun ortalanmış sakin bir not gösterir; sütunlar
// geniş ekranda eşit boyda uzar ve en az belli bir yükseklikte durur ki sayfa boş görünmesin. "Teslim edildi" sütunu
// 2 ve 4 sütunlu düzende alta tam satır iner (kartları kendi içinde yan yana dizilir); 5 sütunda diğerleri gibi durur.
// total verilirse açıklamanın yanında günün tutarı yazar.
function Lane({ lane, count, total, paused, children }: {
    lane: (typeof LANES)[number]; count: number; total?: number; paused: boolean; children: ReactNode;
}) {
    const headingId = `lane-${lane.key}`;
    const isNew = lane.key === 'new';
    const isDelivered = lane.key === 'delivered';
    const Icon = lane.icon;
    return (
        <section
            aria-labelledby={headingId}
            className={cn(
                'flex min-h-80 min-w-0 flex-col gap-3 rounded-2xl border p-3 @6xl:min-h-[calc(100vh-20rem)]',
                isNew ? 'border-rb-gold/40 bg-rb-gold-bg' : 'border-border bg-muted/60',
                isDelivered && 'min-h-0 @3xl:col-span-2 @6xl:col-span-4 @6xl:min-h-0 @[90rem]:col-span-1 @[90rem]:min-h-[calc(100vh-20rem)]',
            )}
        >
            <div className="flex items-start gap-2.5 border-b border-border/70 px-1 pb-3 pt-1">
                <span className={cn(
                    'flex size-9 shrink-0 items-center justify-center rounded-lg',
                    isNew ? 'bg-primary text-primary-foreground' : 'bg-card text-foreground',
                )}>
                    <Icon className="size-[18px]" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                    <h2 id={headingId} className="flex items-center gap-2 text-title font-bold text-foreground">
                        {lane.label}
                        {isNew && count > 0 && <span aria-hidden="true" className="online-order-pulse online-order-pulse-fast size-2 rounded-full bg-primary" />}
                    </h2>
                    <p className="truncate text-label text-muted-foreground">
                        {lane.hint}
                        {total !== undefined && <> · <b className="font-semibold tabular-nums text-foreground">{formatPrice(total)} ₺</b></>}
                    </p>
                </div>
                {isNew && count > 0 ? (
                    <Badge variant="brand" className="mt-1 tabular-nums" aria-label={`${count} sipariş`}>{count}</Badge>
                ) : (
                    <span
                        className="mt-1 flex h-6 min-w-6 items-center justify-center rounded-full bg-card px-2 text-label font-semibold tabular-nums text-muted-foreground"
                        aria-label={`${count} sipariş`}
                    >
                        {count}
                    </span>
                )}
            </div>
            {count === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border px-4 py-10 text-center">
                    <Icon className="size-6 text-muted-foreground/60" aria-hidden="true" />
                    <p className="text-label text-muted-foreground">
                        {isNew && paused ? 'Online sipariş durduruldu.' : lane.empty}
                    </p>
                </div>
            ) : (
                <ul className={isDelivered
                    ? 'grid grid-cols-1 gap-2 @3xl:grid-cols-2 @6xl:grid-cols-4 @[90rem]:grid-cols-1'
                    : 'flex flex-col gap-3'}>{children}</ul>
            )}
        </section>
    );
}

// ── Kart ──────────────────────────────────────────────────────────────────────────────────────

interface CardProps {
    order: DeliveryOrder;
    laneKey: LaneKey;
    now: number;
    couriers: CourierCashSummary[];
    pickerOpen: boolean;
    onTogglePicker: () => void;
    assigning: boolean;
    onAssign: (courierUserId: string | null) => void;
    busy: boolean;
    eta: number;
    onEta: (minutes: number) => void;
    onAccept: () => void;
    onDispatch: () => void;
    onOpen: () => void;
    getImage: (line: DeliveryLine) => string | undefined;
}

// Kart (üç bilgi satırı + o adımın TEK işi):
//   1. numara + müşteri adı (kısaltılır) … tutar
//   2. mahalle (gel alda "Gel al") · N ürün · ödeme (Nakit / Kart / IBAN / Kasada)
//   3. adımın süresi ("Mutfakta 6 dk", "Yolda 8 dk") · kurye (ilk adı, hiç kesilmez) · "Gecikti" rozeti · Telefon rozeti · ›
// Kartın tamamı ayrıntıyı açar: numara düğmesinin ::after'ı kartı kaplar ("stretched link"; aria-label
// "Sipariş #12 ayrıntısı"). İç içe düğme yok: süre çipleri, eylem düğmesi ve kurye seçicisi "relative" ile onun üstünde
// durur, tıklamaları ayrıntıyı açmaz. Üzerine gelince kenar koyulaşır, sağ alttaki "›" kayar; klavye odağında halka.
// Sol kenar adımın renginde şerit (Mutfakta turuncu, Hazır yeşil, Yolda mavi); 2. satırda küçük ikonlar ve sağda
// en çok 2 ürün görseli üst üste. Gecikmiş kartta kalın kırmızı kenar ve küçük "Gecikti 12 dk" rozeti; IBAN'da küçük banka simgesi.
// Yeni kart altın kenarlı ve nabız gibi atar (son 2 dakikada hızlı). "Kabul et" ekrandaki tek altın düğme türü.
// Mutfakta sütununda "Hazır" düğmesi yok (yalnız mutfak ekranından gelir): kuryesiz pakette "Kurye ata", gel alda
// "Teslim et" kısayolu; kuryesi atanmış pakette düğme yok (kurye 3. satırda). Hazır'da kuryesi atanmış pakete
// "Kurye aldı · Yola çıkar".
function OrderCard({
    order, laneKey, now, couriers, pickerOpen, onTogglePicker, assigning, onAssign, busy, eta, onEta, onAccept, onDispatch, onOpen, getImage,
}: CardProps) {
    const isNew = laneKey === 'new';
    const lateness = isNew ? null : deliveryLateness(order, now);
    const late = lateness?.level === 'late';
    const urgent = isNew && isUrgent(order, now);
    const titleId = `order-card-${order.id}`;
    const etaLabelId = `order-card-eta-${order.id}`;

    // 3. satır: yeni → otomatik ret sayacı; diğerleri → adımın süresi, kurye, gecikme. Her parça kendi içinde
    // bölünmez (whitespace-nowrap); sığmazsa parça bütün olarak alt satıra iner, ad ortadan kesilmez.
    const facts: ReactNode[] = [];
    if (isNew) {
        facts.push(order.autoRejectAt ? (
            <span key="r" className={cn('whitespace-nowrap font-semibold tabular-nums', urgent ? 'font-bold text-rb-red' : 'text-rb-amber')}>
                Otomatik ret {countdownText(order.autoRejectAt, now)}
            </span>
        ) : (
            <span key="r" className="whitespace-nowrap tabular-nums text-muted-foreground">{formatElapsed(order.createdAt, now)} önce</span>
        ));
    } else {
        const stage = stageElapsed(order, now);
        if (stage) facts.push(<span key="s" className="whitespace-nowrap tabular-nums text-muted-foreground">{stage}</span>);
        if (order.courierName) {
            facts.push(
                <span key="c" className="inline-flex items-center gap-1 whitespace-nowrap font-semibold text-foreground" title={order.courierName}>
                    <RbCourier className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="sr-only">Kurye </span>{firstName(order.courierName)}
                </span>
            );
        } else if (laneKey === 'ready' && !order.isPickup) {
            facts.push(<span key="c" className="whitespace-nowrap font-semibold text-rb-amber">Kurye bekliyor</span>);
        }
        if (late && lateness) {
            const promised = timeOf(lateness.promisedAt.toISOString());
            facts.push(
                <span key="l" title={`Müşteriye söz verilen teslim saati ${promised}`}
                    className="whitespace-nowrap rounded-md bg-rb-red-bg px-1.5 py-0.5 text-xs font-bold tabular-nums text-rb-red">
                    Gecikti {shortDuration(lateness.minutes)}
                </span>
            );
        }
    }
    if (order.isPhoneOrder) facts.push(<PhoneOrderBadge key="p" className="shrink-0" />);

    let action: ReactNode = null;
    if (isNew) {
        action = (
            <>
                <span id={etaLabelId} className="sr-only">Müşteriye söylenecek süre</span>
                <div className="relative flex gap-1.5" role="radiogroup" aria-labelledby={etaLabelId}>
                    {etaChoicesFor(order).map(m => (
                        <button
                            key={m}
                            type="button"
                            role="radio"
                            aria-checked={eta === m}
                            onClick={() => onEta(m)}
                            className={cn(
                                'flex min-h-11 min-w-0 flex-1 items-center justify-center rounded-lg border px-1 text-body font-semibold tabular-nums transition-colors',
                                eta === m ? 'border-selected bg-selected text-selected-foreground' : 'border-border bg-card text-foreground hover:border-muted-foreground/50',
                                FOCUS
                            )}
                        >
                            {m} dk
                        </button>
                    ))}
                </div>
                <Button variant="primary" size="touch" className="relative w-full" onClick={onAccept} loading={busy}
                    aria-label={`Sipariş #${order.number}: ${eta} dakikayla kabul et`}>
                    {busy ? 'Kabul ediliyor…' : 'Kabul et'}
                </Button>
            </>
        );
    } else if (laneKey === 'onTheWay') {
        // Tahsilat yöntemi ayrıntıda seçilir (kurye kartla almış olabilir); kart ayrıntıyı açar.
        action = (
            <Button variant="secondary" size="touch" className="relative w-full" onClick={onOpen}
                aria-label={`Sipariş #${order.number}: teslim edildi`}>
                Teslim edildi
            </Button>
        );
    } else if (laneKey === 'preparing' && !order.isPickup && order.courierUserId) {
        // Kuryesi önceden atanmış: yapılacak iş yok, mutfak "hazır" diyene kadar düğme yok (kurye 3. satırda).
        action = null;
    } else if (canDispatch(order)) {
        // Kurye paketi kasadan aldı ama kendi ekranında "Yola çıktım" demedi: kasiyer yola çıkarır.
        action = (
            <Button variant="secondary" size="touch" className="relative w-full" onClick={onDispatch} loading={busy}
                aria-label={`Sipariş #${order.number}: kurye aldı, yola çıkar`}>
                {!busy && <RbCourier aria-hidden="true" />}{busy ? 'Yola çıkarılıyor…' : 'Kurye aldı · Yola çıkar'}
            </Button>
        );
    } else if (canHandOverPickup(order)) {
        // Gel al: kasa ve ödeme ayrıntıda seçilip "Müşteri aldı" denir.
        action = (
            <Button variant="secondary" size="touch" className="relative w-full" onClick={onOpen}
                aria-label={`Sipariş #${order.number}: müşteriye teslim et`}>
                Teslim et
            </Button>
        );
    } else if (canAssignCourier(order)) {
        // Mutfakta: mutfak bitirmeden kurye atanabilir ("Kurye ata"); Hazır'da kuryesiz paket "Kuryeye ver".
        // Atanmış kuryeyi değiştirmek ayrıntıdan.
        const label = pickerOpen ? 'Vazgeç'
            : order.courierUserId ? 'Kuryeyi değiştir'
                : laneKey === 'ready' ? 'Kuryeye ver' : 'Kurye ata';
        action = (
            <>
                <Button variant="secondary" size="touch" className="relative w-full" onClick={onTogglePicker} aria-expanded={pickerOpen}
                    aria-label={pickerOpen ? 'Kurye seçimini kapat' : `Sipariş #${order.number}: ${label.toLocaleLowerCase('tr-TR')}`}>
                    {!pickerOpen && <RbCourier aria-hidden="true" />}{label}
                </Button>
                {pickerOpen && (
                    <div className="relative motion-safe:animate-in motion-safe:fade-in">
                        <CourierPicker couriers={couriers} selectedId={order.courierUserId} disabled={assigning} onPick={onAssign} />
                    </div>
                )}
            </>
        );
    }

    return (
        <li>
            <article
                aria-labelledby={titleId}
                className={cn(
                    'group relative flex flex-col gap-3 rounded-xl bg-card transition-colors',
                    isNew ? cn('border-2 border-primary p-3.5 online-order-pulse', urgent && 'online-order-pulse-fast')
                        : late ? 'border-2 border-rb-red p-3.5'
                            : cn('border border-l-4 border-border py-4 pl-3.5 pr-4 hover:border-muted-foreground/60', LANE_ACCENT[laneKey])
                )}
            >
                <div className="flex flex-col gap-1.5">
                    <div className="flex items-baseline gap-2">
                        <h3 className="shrink-0 text-title font-bold tabular-nums text-foreground">
                            <button
                                id={titleId}
                                type="button"
                                onClick={onOpen}
                                aria-label={`Sipariş #${order.number} ayrıntısı`}
                                className="cursor-pointer rounded-md outline-none after:absolute after:inset-0 after:rounded-xl after:content-[''] focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
                            >
                                #{order.number}
                            </button>
                        </h3>
                        <span className="min-w-0 flex-1 truncate text-body font-semibold text-foreground" title={order.customerName}>
                            {order.customerName}
                        </span>
                        <span className="shrink-0 text-title font-bold tabular-nums text-foreground">{formatPrice(order.total)} ₺</span>
                    </div>
                    <CardSummary order={order} />
                    <div className="flex items-center gap-2">
                        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-label">{facts}</div>
                        <CardThumbs order={order} getImage={getImage} />
                        <ChevronRight
                            className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground"
                            aria-hidden="true"
                        />
                    </div>
                </div>
                {action}
            </article>
        </li>
    );
}

/** Ödeme şeklinin kısa adı: Nakit / Kart / IBAN; tercih yoksa (gel al) "Kasada". */
function paymentShort(order: DeliveryOrder): string {
    const method = order.collectedMethod ?? order.paymentPreference;
    if (method == null) return 'Kasada';
    return method === DoorPayment.Nakit ? 'Nakit' : method === DoorPayment.Iban ? 'IBAN' : 'Kart';
}

/** Kartın sol kenar şeridi: adımın rengi (ayrıntıdaki durum şeridiyle aynı). Yeni ve gecikmiş kartın kendi kenarı var. */
const LANE_ACCENT: Record<LaneKey, string> = {
    new: 'border-l-primary hover:border-l-primary',
    preparing: 'border-l-rb-orange hover:border-l-rb-orange',
    ready: 'border-l-rb-green hover:border-l-rb-green',
    onTheWay: 'border-l-rb-info hover:border-l-rb-info',
    delivered: 'border-l-rb-green hover:border-l-rb-green',
};

/** Ödeme şeklinin ikonu ve rengi: nakit yeşil, kart mavi, IBAN mor, kasada nötr. */
function paymentIcon(order: DeliveryOrder): { Icon: LucideIcon; color: string } {
    const method = order.collectedMethod ?? order.paymentPreference;
    if (method == null) return { Icon: RbCashRegister, color: '' };
    if (method === DoorPayment.Nakit) return { Icon: RbBanknote, color: 'text-rb-green' };
    if (method === DoorPayment.Iban) return { Icon: RbBank, color: 'text-rb-purple' };
    return { Icon: RbCreditCard, color: 'text-rb-info' };
}

/** Kartın 2. satırı: mahalle (iğne) · N ürün (çanta) · ödeme (ikon). Mahalle kısalır; ürün sayısı ve ödeme hep görünür. */
function CardSummary({ order }: { order: DeliveryOrder }) {
    const place = order.isPickup ? 'Gel al' : order.zoneName || 'Adrese teslim';
    const PlaceIcon = order.isPickup ? RbStore : RbMapPin;
    const pay = paymentIcon(order);
    return (
        <p className="flex min-w-0 items-center gap-2.5 text-label text-muted-foreground">
            <span className="inline-flex min-w-0 items-center gap-1">
                <PlaceIcon className="size-3.5 shrink-0 text-rb-orange" aria-hidden="true" />
                <span className="truncate">{place}</span>
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap tabular-nums">
                <RbBag className="size-3.5 shrink-0" aria-hidden="true" />
                {itemCount(order)} ürün
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap">
                <pay.Icon className={cn('size-3.5 shrink-0', pay.color)} aria-hidden="true" />
                {paymentShort(order)}
            </span>
        </p>
    );
}

/** 3. satırın sağı: görseli olan ilk 2 ürün üst üste küçük daireler (yoksa hiç; satır yüksekliği değişmez). */
function CardThumbs({ order, getImage }: { order: DeliveryOrder; getImage: (line: DeliveryLine) => string | undefined }) {
    const images = order.lines.map(getImage).filter((u): u is string => !!u).slice(0, 2);
    if (images.length === 0) return null;
    return (
        <span aria-hidden="true" className="flex shrink-0 -space-x-1.5">
            {images.map((src, i) => (
                <img key={i} src={src} alt="" loading="lazy" className="size-5 rounded-full object-cover ring-2 ring-card" />
            ))}
        </span>
    );
}

// ── Teslim edilenler ──────────────────────────────────────────────────────────────────────────

// Bugün teslim edilen sipariş: sade kart (numara, yer, tutar ve ödeme şekli). Kartın tamamı ayrıntıyı açar (stretched
// link). Para hâlâ kuryedeyse amber "Kuryede · Ad" düğmesi kurye kasasını o kuryeyle açar; kasaya alındıysa soluk
// "Kasada". Geç teslim kırmızı metin.
function DeliveredCard({ order, now, onOpen, onOpenKasa }: { order: DeliveryOrder; now: number; onOpen: () => void; onOpenKasa: () => void }) {
    const amount = order.collectedAmount ?? order.total;
    const paidWith = order.collectedMethod ?? order.paymentPreference;
    const method = paidWith == null ? '' : doorPaymentWord(paidWith);
    const place = order.isPickup ? 'Gel al' : order.zoneName || 'Adrese teslim';
    const atCourier = !order.settledAt;
    const lateness = deliveryLateness(order, now);
    return (
        <li>
            <article className="group relative flex flex-col gap-1.5 rounded-xl border border-border bg-card px-3 py-2.5 transition-colors hover:border-muted-foreground/60">
                <div className="flex items-baseline justify-between gap-2">
                    <button
                        type="button"
                        onClick={onOpen}
                        aria-label={`Sipariş #${order.number} ayrıntısı`}
                        className="shrink-0 cursor-pointer rounded-md text-body font-bold tabular-nums text-foreground outline-none after:absolute after:inset-0 after:rounded-xl after:content-[''] focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
                    >
                        #{order.number}
                    </button>
                    <span className="min-w-0 flex-1 truncate text-label font-semibold text-foreground" title={order.customerName}>
                        {order.customerName}
                    </span>
                    <span className="shrink-0 text-body font-semibold tabular-nums text-foreground">
                        {formatPrice(amount)} ₺{method && <span className="ml-1 text-label font-semibold text-muted-foreground">{method}</span>}
                    </span>
                    <ChevronRight className="size-4 shrink-0 self-center text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" aria-hidden="true" />
                </div>
                <div className="flex items-center justify-between gap-2 text-label text-muted-foreground">
                    <span className="min-w-0 truncate">
                        {place}{order.deliveredAt ? ` · ${timeOf(order.deliveredAt)}` : ''}
                        {lateness?.level === 'late' && <b className="tabular-nums text-rb-red"> · {shortDuration(lateness.minutes)} geç</b>}
                    </span>
                    {atCourier ? (
                        <button
                            type="button"
                            onClick={onOpenKasa}
                            aria-label={`Sipariş #${order.number}: para kuryede${order.courierName ? ` (${order.courierName})` : ''}, kurye kasasını aç`}
                            className={cn('relative -my-2 -mr-1 flex min-h-11 max-w-[60%] shrink-0 items-center rounded-lg px-1', FOCUS)}
                        >
                            <span className="truncate rounded-full border border-rb-amber/50 bg-rb-amber-bg px-2 py-0.5 text-label font-semibold text-rb-amber">
                                Kuryede{order.courierName ? ` · ${firstName(order.courierName)}` : ''}
                            </span>
                        </button>
                    ) : (
                        <span className="shrink-0">Kasada</span>
                    )}
                </div>
            </article>
        </li>
    );
}

// ── Liste görünümü ────────────────────────────────────────────────────────────────────────────

type ListFilter = 'open' | BoardColumnKey;

const LIST_FILTERS: { key: ListFilter; label: string }[] = [
    { key: 'open', label: 'Açık' },
    { key: 'new', label: 'Onay bekliyor' },
    { key: 'preparing', label: 'Mutfakta' },
    { key: 'ready', label: 'Hazır' },
    { key: 'onTheWay', label: 'Yolda' },
    { key: 'delivered', label: 'Teslim' },
];

/** Liste sırası: önce onay bekleyenler (rete yakın üstte), sonra gecikenler, sonra söz verilen saate göre. */
function urgencyRank(order: DeliveryOrder, now: number): number {
    if (order.status === DeliveryStatus.Received) return 0;
    if (order.status === DeliveryStatus.Delivered) return 3;
    return deliveryLateness(order, now)?.level === 'late' ? 1 : 2;
}

function digits(value: string): string {
    return value.replace(/\D/g, '');
}

interface ListViewProps {
    orders: DeliveryOrder[];
    now: number;
    couriers: CourierCashSummary[];
    pickerFor: string | null;
    onTogglePicker: (id: string) => void;
    assigning: boolean;
    onAssign: (order: DeliveryOrder, courierUserId: string | null) => void;
    actingId: string | null;
    etaOf: (order: DeliveryOrder) => number;
    onAccept: (order: DeliveryOrder) => void;
    onOpen: (id: string, reject?: boolean) => void;
}

// Yoğun şube için tek liste: durum filtresi, numara/isim/telefon araması; satırda kabul, ret ve kurye seçimi.
function ListView({ orders, now, couriers, pickerFor, onTogglePicker, assigning, onAssign, actingId, etaOf, onAccept, onOpen }: ListViewProps) {
    const [filter, setFilter] = useState<ListFilter>('open');
    const [query, setQuery] = useState('');

    const counts = useMemo(() => {
        const c: Record<ListFilter, number> = { open: 0, new: 0, preparing: 0, ready: 0, onTheWay: 0, delivered: 0 };
        for (const o of orders) {
            const key = boardColumnOf(o.status);
            if (!key) continue;
            c[key]++;
            if (key !== 'delivered') c.open++;
        }
        return c;
    }, [orders]);

    const rows = useMemo(() => {
        const q = query.trim().toLocaleLowerCase('tr-TR');
        const qDigits = digits(q);
        return orders
            .filter(o => {
                const key = boardColumnOf(o.status);
                if (!key) return false;
                if (filter === 'open' ? key === 'delivered' : key !== filter) return false;
                if (!q) return true;
                return String(o.number).includes(q.replace('#', ''))
                    || o.customerName.toLocaleLowerCase('tr-TR').includes(q)
                    || o.zoneName.toLocaleLowerCase('tr-TR').includes(q)
                    || (qDigits.length >= 3 && digits(o.customerPhone).includes(qDigits));
            })
            .sort((a, b) => {
                const rank = urgencyRank(a, now) - urgencyRank(b, now);
                if (rank !== 0) return rank;
                if (a.status === DeliveryStatus.Received) return (a.autoRejectAt ?? '').localeCompare(b.autoRejectAt ?? '');
                if (a.status === DeliveryStatus.Delivered) return (b.deliveredAt ?? '').localeCompare(a.deliveredAt ?? '');
                const pa = deliveryLateness(a, now)?.promisedAt.getTime() ?? Infinity;
                const pb = deliveryLateness(b, now)?.promisedAt.getTime() ?? Infinity;
                return pa - pb;
            });
    }, [orders, filter, query, now]);

    return (
        <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
                {/* Tek seçimli durum süzgeci; onay bekleyen varken "Onay bekliyor" bilgi tonuyla dikkat çeker. */}
                <div className="-mx-1 overflow-x-auto px-1 pb-1 lg:pb-0">
                    <SegmentedControl
                        label="Durum filtresi"
                        size="touch"
                        value={filter}
                        onChange={setFilter}
                        className="flex-nowrap"
                        options={LIST_FILTERS.map(f => ({
                            value: f.key,
                            label: f.key === 'new' && counts.new > 0 && filter !== 'new'
                                ? <span className="text-rb-info">{f.label}</span>
                                : f.label,
                            count: counts[f.key],
                        }))}
                    />
                </div>
                <div className="relative lg:ml-auto lg:w-64">
                    <RbSearch className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                    <Input
                        type="search"
                        value={query}
                        onChange={e => setQuery(e.target.value)}
                        placeholder="No, isim, telefon"
                        aria-label="Sipariş ara"
                        className="h-11 pl-9"
                    />
                </div>
            </div>

            {rows.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border px-3 py-8 text-center text-body text-muted-foreground">
                    {query ? 'Aramaya uyan sipariş yok.' : 'Bu durumda sipariş yok.'}
                </p>
            ) : (
                <div className="overflow-hidden rounded-xl border border-border bg-card">
                    <div className="hidden grid-cols-[minmax(0,2fr)_120px_170px_130px_minmax(0,1fr)_auto] gap-3 border-b border-border px-4 py-2.5 text-label font-semibold text-muted-foreground lg:grid">
                        <span>Sipariş</span><span>Durum</span><span>Süre</span><span className="text-right">Tutar</span><span>Kurye</span><span />
                    </div>
                    <ul className="divide-y divide-border">
                        {rows.map(order => (
                            <ListRow
                                key={order.id}
                                order={order}
                                now={now}
                                couriers={couriers}
                                pickerOpen={pickerFor === order.id}
                                onTogglePicker={() => onTogglePicker(order.id)}
                                assigning={assigning}
                                onAssign={id => onAssign(order, id)}
                                busy={actingId === order.id}
                                eta={etaOf(order)}
                                onAccept={() => onAccept(order)}
                                onReject={() => onOpen(order.id, true)}
                                onOpen={() => onOpen(order.id)}
                            />
                        ))}
                    </ul>
                </div>
            )}
        </div>
    );
}

interface ListRowProps {
    order: DeliveryOrder;
    now: number;
    couriers: CourierCashSummary[];
    pickerOpen: boolean;
    onTogglePicker: () => void;
    assigning: boolean;
    onAssign: (courierUserId: string | null) => void;
    busy: boolean;
    eta: number;
    onAccept: () => void;
    onReject: () => void;
    onOpen: () => void;
}

function ListRow({ order, now, couriers, pickerOpen, onTogglePicker, assigning, onAssign, busy, eta, onAccept, onReject, onOpen }: ListRowProps) {
    const key = boardColumnOf(order.status) ?? 'delivered';
    const pill = STATUS_TONE[key];
    const isNew = order.status === DeliveryStatus.Received;
    const urgent = isNew && isUrgent(order, now);
    const canAssign = canAssignCourier(order);
    const cash = order.paymentPreference === DoorPayment.Nakit;
    // Listede kurye ayrı sütunda; süre "Mutfakta 6 dk", "Yolda 8 dk".
    const stage = stageElapsed(order, now);

    return (
        <li className={cn(isNew && 'bg-rb-info-bg')}>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 lg:grid lg:grid-cols-[minmax(0,2fr)_120px_170px_130px_minmax(0,1fr)_auto]">
                <button type="button" onClick={onOpen} className={cn('min-h-11 min-w-0 flex-1 rounded-md text-left lg:flex-none', FOCUS)}>
                    <span className="flex min-w-0 items-center gap-2">
                        <span className="truncate text-title font-bold text-foreground">{orderTitle(order)}</span>
                        {order.isPhoneOrder && <PhoneOrderBadge className="shrink-0" />}
                    </span>
                    <span className="block truncate text-label text-muted-foreground">{order.customerName} · {itemCount(order)} ürün</span>
                </button>
                <span><Badge variant={pill.badge} size="lg">{pill.label}</Badge></span>
                {/* Süre: onay bekleyende otomatik rete kalan; diğerlerinde o adımın süresi (mutfakta / yolda) ve altında
                    söz verilen saate göre rozet. Hazır ve teslim edilende adım süresi yok. */}
                <span className="flex min-w-0 flex-col items-start gap-1">
                    {isNew && order.autoRejectAt ? (
                        <span className={cn('text-label font-bold whitespace-nowrap tabular-nums', urgent ? 'text-rb-red' : 'text-rb-amber')}>
                            ret {countdownText(order.autoRejectAt, now)}
                        </span>
                    ) : isNew ? (
                        <span className="text-label whitespace-nowrap tabular-nums text-muted-foreground">{formatElapsed(order.createdAt, now)}</span>
                    ) : (
                        <>
                            {stage && <span className="text-label whitespace-nowrap tabular-nums text-muted-foreground">{stage}</span>}
                            <LatenessBadge order={order} now={now} />
                        </>
                    )}
                </span>
                <span className="ml-auto text-right text-title font-bold tabular-nums text-foreground lg:ml-0">
                    {formatPrice(order.total)} ₺{' '}
                    {order.paymentPreference == null ? (
                        <span className="font-sans text-label font-semibold text-muted-foreground">kasada</span>
                    ) : (
                        <span className={cn('font-sans text-label font-semibold', cash ? 'text-rb-green' : order.paymentPreference === DoorPayment.Iban ? 'text-rb-info' : 'text-foreground')}>
                            {cash ? 'nakit' : order.paymentPreference === DoorPayment.Iban ? 'IBAN' : 'kart'}
                        </span>
                    )}
                </span>
                <span className="min-w-0">
                    {canAssign ? (
                        <button
                            type="button"
                            onClick={onTogglePicker}
                            aria-expanded={pickerOpen}
                            className={cn(
                                'flex h-11 w-full max-w-44 items-center justify-between gap-1 rounded-lg border bg-card px-2.5 text-label font-semibold',
                                FOCUS,
                                order.courierName ? 'border-border text-foreground'
                                    : order.status === DeliveryStatus.Ready ? 'border-rb-amber/60 text-rb-amber' : 'border-border text-muted-foreground'
                            )}
                        >
                            <span className="flex min-w-0 items-center gap-1.5 truncate">
                                <RbCourier className="size-3.5 shrink-0" aria-hidden="true" />{order.courierName ?? 'Kurye seç'}
                            </span>
                            <ChevronDown className={cn('size-4 shrink-0 transition-transform', pickerOpen && 'rotate-180')} aria-hidden="true" />
                        </button>
                    ) : order.isPickup ? (
                        <PickupBadge />
                    ) : (
                        <span className="text-label font-semibold text-foreground">{order.courierName ?? <span className="text-muted-foreground">—</span>}</span>
                    )}
                </span>
                <span className="flex w-full justify-end gap-2 lg:w-auto">
                    {canHandOverPickup(order) && (
                        <Button variant="secondary" className="h-11 px-3 text-label" onClick={onOpen}>
                            Müşteri aldı →
                        </Button>
                    )}
                    {isNew && (
                        <>
                            <Button variant="destructive" className="h-11 px-3 text-label" onClick={onReject} disabled={busy}>
                                Reddet
                            </Button>
                            <Button variant="success" className="h-11 px-3 text-label" onClick={onAccept} loading={busy}>
                                {busy ? 'Kabul ediliyor…' : `Kabul · ${eta} dk`}
                            </Button>
                        </>
                    )}
                </span>
            </div>
            {canAssign && pickerOpen && (
                <div className="border-t border-border bg-muted/30 px-4 py-3 lg:pl-[calc(50%)]">
                    <CourierPicker couriers={couriers} selectedId={order.courierUserId} disabled={assigning} onPick={onAssign} />
                </div>
            )}
        </li>
    );
}

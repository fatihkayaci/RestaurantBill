import { useEffect, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, Ban, Check, MoreHorizontal, X, XCircle, type LucideIcon } from 'lucide-react';
import {
    RbBag, RbBank, RbBanknote, RbChefHat, RbClipboardCheck, RbCourier, RbCreditCard, RbMapPin, RbMessage,
    RbPackage, RbPhone, RbServiceBell, RbSetMenu, RbStore, RbUser, RbUtensils,
} from '@/components/icons';
import { Modal, ModalTitle } from '@/components/ui/modal';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Field } from '@/components/ui/field';
import { NativeSelect, Textarea } from '@/components/ui/input';
import { InlineError } from '@/components/ui/page-state';
import { Skeleton } from '@/components/ui/skeleton';
import { useActiveShift } from '@/features/cashier/context/activeShiftStore';
import { shiftService } from '@/features/cashier/api/shiftService';
import type { OpenRegister } from '@/features/cashier/types';
import type { CourierCashSummary } from '@/features/courier/types';
import { mapsUrl, telUrl } from '@/features/courier/types';
import { getApiErrorMessage } from '@/lib/apiError';
import { formatAmount, formatElapsed, formatMinutes, formatTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { deliveryService } from '../api/deliveryService';
import { useMenuImages } from '../useMenuImages';
import { STAGE, paymentLook, type BandTone } from '../orderLook';
import { FactChip, SectionCard } from './OrderSection';
import { CANCEL_REASONS, ETA_CHOICES, PICKUP_ETA_CHOICES, REJECT_REASONS, countdownText, deliveryLateness, orderTitle } from '../deliveryStatus';
import CourierPicker from './CourierPicker';
import { DeliveryStatus, DoorPayment, doorPaymentLabel, doorPaymentWord, type DeliveryOrder, type DoorPaymentMethod } from '../types';

interface Props {
    order: DeliveryOrder;
    couriers: CourierCashSummary[];
    canBlockPhone: boolean;
    now: number;
    onClose: () => void;
    /** İşlemden sonra pano yeniden çeker (canlı olay da gelir). */
    onChanged: () => void;
    /** Listedeki "Reddet" detayı doğrudan gerekçe adımında açar. */
    initialStep?: 'main' | 'reject';
}

type Step = 'main' | 'reject' | 'cancel' | 'block';

const FOCUS = 'outline-none focus-visible:ring-3 focus-visible:ring-ring/50';

/** Seçenek düğmesi (süre, ödeme şekli): seçili = koyu dolgu (DESIGN.md §2), altın değil. */
const option = (selected: boolean) => cn(
    'flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg border text-body font-semibold tabular-nums transition-colors',
    selected ? 'border-selected bg-selected text-selected-foreground' : 'border-border bg-card text-foreground hover:border-muted-foreground/50',
    FOCUS
);

/** Bölüm içindeki küçük işlem ("Değiştir", "Kaldır", "Kurye ata"): sessiz ama dokunmaya uygun (44 px). */
const SMALL_ACTION = 'h-11 px-2.5 text-body';

function timeOf(iso?: string | null): string {
    return iso ? formatTime(iso) : '';
}

/** Gecikme kısa yazılır: bir günü geçince yalnız gün. */
function shortDuration(minutes: number): string {
    return minutes >= 1440 ? `${Math.floor(minutes / 1440)} gün` : formatMinutes(minutes);
}

function firstName(name: string): string {
    return name.trim().split(/\s+/)[0] ?? name;
}

// ── Durum şeridi ve adımlar ───────────────────────────────────────────────────────────────────

type StepState = 'done' | 'current' | 'todo';

interface TimelineStep {
    label: string;
    time: string;
    state: StepState;
    icon: LucideIcon;
}

// Yatay adımlar: Geldi → Kabul → Hazır → Yolda → Teslim (gel alda Geldi → Kabul → Hazır → Aldı). Her adımın ikonu
// dairede: biten adım yeşil dolu (iptal/retde gri), şu anki adım şeridin renginde, büyük ve halkalı, gelecek adım
// boş halka ve soluk. Biten adımlar arası çizgi renkli. Saat varsa altında; "hazır" anı sunucuda tutulmuyor.
function StepTimeline({ steps, tone, stopped }: { steps: TimelineStep[]; tone: BandTone; stopped: boolean }) {
    const doneCircle = stopped ? 'bg-muted-foreground text-card' : 'bg-rb-green-strong text-card';
    const doneLine = stopped ? 'bg-muted-foreground' : 'bg-rb-green-strong';
    return (
        <ol aria-label="Sipariş adımları" className={cn('grid', steps.length === 5 ? 'grid-cols-5' : 'grid-cols-4')}>
            {steps.map((step, i) => {
                const next = steps[i + 1];
                const Icon = step.state === 'done' ? Check : step.icon;
                return (
                    <li key={step.label} aria-current={step.state === 'current' ? 'step' : undefined}
                        className="relative flex flex-col items-center gap-1.5 text-center">
                        {next && (
                            <span aria-hidden="true" className={cn(
                                'absolute top-[17px] left-1/2 h-1 w-full rounded-full',
                                next.state === 'todo' ? 'bg-border' : doneLine
                            )} />
                        )}
                        <span aria-hidden="true" className={cn(
                            'relative z-1 flex size-9 items-center justify-center rounded-full',
                            step.state === 'done' && doneCircle,
                            step.state === 'current' && cn(STAGE[tone].circle, 'ring-4', STAGE[tone].ring),
                            step.state === 'todo' && 'border-2 border-dashed border-border bg-card text-muted-foreground'
                        )}>
                            <Icon className="size-4" aria-hidden="true" />
                        </span>
                        <span className={cn(
                            'text-label',
                            step.state === 'todo' ? 'text-muted-foreground' : 'font-semibold text-foreground',
                            step.state === 'current' && cn('font-bold', STAGE[tone].text)
                        )}>
                            {step.label}
                            <span className="sr-only">
                                {step.state === 'done' ? ' (tamamlandı)' : step.state === 'current' ? ' (şu anki adım)' : ' (bekliyor)'}
                            </span>
                        </span>
                        <span className="min-h-4 text-xs tabular-nums text-muted-foreground">{step.time}</span>
                    </li>
                );
            })}
        </ol>
    );
}

/** Ürün görseli (48 px); yoksa nötr kutu + çatal bıçak (set menüde menü ikonu). */
function LineThumb({ src, setMenu }: { src?: string; setMenu: boolean }) {
    const [failed, setFailed] = useState(false);
    if (src && !failed) {
        return <img src={src} alt="" loading="lazy" onError={() => setFailed(true)}
            className="size-12 shrink-0 rounded-xl border border-border bg-muted object-cover" />;
    }
    const Icon = setMenu ? RbSetMenu : RbUtensils;
    return (
        <span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-border bg-muted text-muted-foreground">
            <Icon className="size-5" aria-hidden="true" />
        </span>
    );
}

// Online siparişin ayrıntısı: panonun sağından açılan çekmece. Düzen yukarıdan aşağı:
//   başlık: numara, takip kodu; sağda "⋯" (siparişi iptal et, numarayı engelle) ve Kapat;
//   altında renkli DURUM ŞERİDİ: adımın renginde ikonlu daire, büyük adım adı + süresi, sağda sayaç/söz hapı
//   (yenide otomatik ret sayacı; sonra kalan/geciken süre), altında söz verilen saat ya da ret/iptal gerekçesi;
//   bilgi çipleri: ödeme · ürün sayısı · paket/gel al · semt · telefon siparişi;
//   gövde (gri zemin üstünde kartlar): adımlar (ikonlu, saatleriyle) → Müşteri (ad, arama çipi) → Adres (tarif,
//   "Haritada aç") → Müşteri notu → Ürünler (görselli satırlar; set menü seçimleri altta girintili; vurgulu toplam) →
//   Ödeme ve Kurye (geniş çekmecede yan yana; kurye seçici yalnız atarken açılır).
// Altta tek işlem alanı: o adımın ana işi (kabul, kurye aldı · yola çıkar, müşteri aldı, teslim edildi; "hazır" mutfak
// ekranından gelir); yenide altında sessiz "Reddet". Gerekçe adımları (ret, iptal, engelleme) işlem alanının yerine açılır.
// Yola çıkmış siparişe ürün eklenmez; bu ekranda ürün ekleme yoktur. Gel al siparişinde kurye ve adres yoktur; müşteri
// gelince kasa ve ödeme seçilip "Müşteri aldı" denir (ödeme o anda kasaya yazılır, sipariş kapanır).
export default function DeliveryOrderDetail({ order, couriers, canBlockPhone, now, onClose, onChanged, initialStep = 'main' }: Props) {
    const [step, setStep] = useState<Step>(initialStep);
    const [busy, setBusy] = useState(false);
    const suggested = order.suggestedEtaMinutes > 0 ? order.suggestedEtaMinutes : 30;
    const [eta, setEta] = useState<number>(suggested);
    const [reason, setReason] = useState('');

    const isPickup = !!order.isPickup;
    const baseEta: readonly number[] = isPickup ? PICKUP_ETA_CHOICES : ETA_CHOICES;
    const etaChoices = baseEta.includes(suggested)
        ? [...baseEta]
        : [...baseEta, suggested].sort((a, b) => a - b);

    const isNew = order.status === DeliveryStatus.Received;
    // "Hazır" yalnız mutfak ekranından gelir (masa siparişleriyle aynı); bu ekranda hazır deme yok.
    const inKitchen = order.status === DeliveryStatus.Accepted || order.status === DeliveryStatus.Preparing;
    const inProgress = inKitchen || order.status === DeliveryStatus.Ready;
    const onTheWay = order.status === DeliveryStatus.OnTheWay;
    const delivered = order.status === DeliveryStatus.Delivered;
    const canAssign = inProgress && !isPickup;
    const canHandOver = inProgress && isPickup;
    // Hazır + kuryesi atanmış: kurye paketi aldıysa personel yola çıkarır (sunucu kuralı: yalnız Hazır ve kurye atanmış).
    const canDispatch = !isPickup && order.status === DeliveryStatus.Ready && !!order.courierUserId;
    const canCancel = inProgress || onTheWay;
    const canBlock = canBlockPhone && !order.isPhoneBlocked;
    const cash = order.paymentPreference === DoorPayment.Nakit;
    const iban = order.paymentPreference === DoorPayment.Iban;
    // Gel al'da tercih yoksa müşteri restoranda öder; yöntem "Müşteri aldı"da seçilir.
    const atCounter = order.paymentPreference == null;
    const urgent = !!order.autoRejectAt && new Date(order.autoRejectAt).getTime() - now < 2 * 60_000;
    const lateness = deliveryLateness(order, now);
    const itemTotal = order.lines.reduce((s, l) => s + l.quantity, 0);
    // Kurye seçici yalnız atarken/değiştirirken açılır; paket hazır ve kuryesizse (asıl iş bu) açık başlar.
    const [pickerOpen, setPickerOpen] = useState(canAssign && order.status === DeliveryStatus.Ready && !order.courierUserId);

    const run = async (action: () => Promise<void>, success: string, fallback: string, close = false) => {
        setBusy(true);
        try {
            await action();
            toast.success(success);
            onChanged();
            if (close) onClose();
            else setStep('main');
        } catch (err) {
            toast.error(getApiErrorMessage(err, fallback));
            onChanged();
        } finally {
            setBusy(false);
        }
    };

    const accept = () => run(() => deliveryService.accept(order.id, eta),
        `${orderTitle(order)} kabul edildi · ${eta} dk. Mutfağa gönderildi.`, 'Sipariş kabul edilemedi.', true);
    const reject = () => run(() => deliveryService.reject(order.id, reason.trim()),
        `${orderTitle(order)} reddedildi.`, 'Sipariş reddedilemedi.', true);
    const cancel = () => run(() => deliveryService.cancel(order.id, reason.trim()),
        `${orderTitle(order)} iptal edildi.`, 'Sipariş iptal edilemedi.', true);
    const block = () => run(() => deliveryService.blockPhone(order.id, reason.trim() || undefined),
        'Numara engellendi. Bu numara artık online sipariş veremez.', 'Numara engellenemedi.');
    const assign = (courierUserId: string | null) => run(() => deliveryService.assignCourier(order.id, courierUserId),
        courierUserId ? 'Kurye atandı.' : 'Kurye ataması kaldırıldı.', 'Kurye atanamadı.');
    const dispatch = () => run(() => deliveryService.dispatch(order.id),
        `${orderTitle(order)} yola çıktı${order.courierName ? ` · ${order.courierName}` : ''}.`, 'Sipariş yola çıkarılamadı.');

    // ── Yolda: "Teslim edildi" (kuryenin ekranındaki teslimle aynı uç; tahsilat yöntemi seçilir) ──
    // IBAN yalnız müşteri IBAN'ı seçtiyse kaydedilebilir (sunucu kuralı).
    const deliverMethods: DoorPaymentMethod[] = iban
        ? [DoorPayment.Iban, DoorPayment.Nakit, DoorPayment.Kart]
        : [DoorPayment.Nakit, DoorPayment.Kart];
    const [deliverMethod, setDeliverMethod] = useState<DoorPaymentMethod>(order.paymentPreference ?? DoorPayment.Nakit);
    const deliver = () => run(() => deliveryService.deliver(order.id, deliverMethod),
        `${orderTitle(order)} teslim edildi · ${doorPaymentWord(deliverMethod)} ${formatAmount(order.total)} ₺.`, 'Sipariş teslim edildi olarak işaretlenemedi.', true);

    const openStep = (next: Step) => { setReason(''); setStep(next); };

    // ── Gel al: "Müşteri aldı" ──
    // Kasiyer kendi açık vardiyasının kasasına alır; vardiyası olmayan (yönetici) açık günü olan kasalardan seçer.
    const { shift } = useActiveShift();
    const ownRegisterId = shift?.cashRegisterId ?? null;
    const [openRegisters, setOpenRegisters] = useState<OpenRegister[] | null>(null);
    // Kasa listesi alınamazsa "açık kasa yok" denmez: hata şeridi + Tekrar dene (deneme sayacı yeniden çeker).
    const [registersFailed, setRegistersFailed] = useState(false);
    const [registersAttempt, setRegistersAttempt] = useState(0);
    const [pickedRegisterId, setPickedRegisterId] = useState('');
    const [pickupMethod, setPickupMethod] = useState<DoorPaymentMethod>(order.paymentPreference ?? DoorPayment.Nakit);
    useEffect(() => {
        if (!canHandOver || ownRegisterId) return;
        let cancelled = false;
        shiftService.getOpenRegisters()
            .then(list => {
                if (cancelled) return;
                setRegistersFailed(false);
                setOpenRegisters(list);
                setPickedRegisterId(current => current || list[0]?.cashRegisterId || '');
            })
            .catch(() => { if (!cancelled) setRegistersFailed(true); });
        return () => { cancelled = true; };
    }, [canHandOver, ownRegisterId, registersAttempt]);
    const registerId = ownRegisterId ?? (pickedRegisterId || null);
    // Kasada her yöntem alınabilir (müşteri orada da havale yapabilir); IBAN'ı önceden seçtiyse o öne gelir.
    const pickupMethods: DoorPaymentMethod[] = order.paymentPreference === DoorPayment.Iban
        ? [DoorPayment.Iban, DoorPayment.Nakit, DoorPayment.Kart]
        : [DoorPayment.Nakit, DoorPayment.Kart, DoorPayment.Iban];
    const completePickup = () => {
        if (!registerId) {
            toast.error(ownRegisterId === null ? 'Ödemeyi almak için açık günü olan bir kasa seçin.' : 'Ödemeyi almak için açık bir vardiyanız olmalı.');
            return;
        }
        return run(() => deliveryService.completePickup(order.id, registerId, pickupMethod),
            `${orderTitle(order)} müşteriye verildi · ${doorPaymentWord(pickupMethod)} ${formatAmount(order.total)} ₺ kasaya alındı.`,
            'Sipariş teslim edilemedi.', true);
    };

    const methodRadios = (methods: DoorPaymentMethod[], value: DoorPaymentMethod, onChange: (m: DoorPaymentMethod) => void, ibanLabel: string) => (
        <div className="flex gap-1.5" role="radiogroup" aria-label="Ödeme şekli">
            {methods.map(m => {
                const Icon = m === DoorPayment.Nakit ? RbBanknote : m === DoorPayment.Iban ? RbBank : RbCreditCard;
                return (
                    <button key={m} type="button" role="radio" aria-checked={value === m} onClick={() => onChange(m)} className={option(value === m)}>
                        <Icon className="size-4" aria-hidden="true" />
                        {m === DoorPayment.Nakit ? 'Nakit' : m === DoorPayment.Iban ? ibanLabel : 'Kart'}
                    </button>
                );
            })}
        </div>
    );

    const reasonStep = (title: string, presets: readonly string[], warning: string | null, confirmLabel: string, onConfirm: () => void, required: boolean) => (
        <div className="flex flex-col gap-3">
            <p className="text-body font-semibold text-foreground">{title}</p>
            {warning && (
                <p className="flex items-start gap-2 text-label text-muted-foreground">
                    <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-rb-amber" aria-hidden="true" />
                    {warning}
                </p>
            )}
            <div className="flex flex-wrap gap-2">
                {presets.map(p => (
                    <Chip key={p} size="touch" selected={reason === p} onClick={() => setReason(p)} className="text-label">
                        {p}
                    </Chip>
                ))}
            </div>
            <Textarea
                value={reason}
                onChange={e => setReason(e.target.value)}
                maxLength={step === 'block' ? 200 : 300}
                rows={2}
                placeholder="Ya da kendiniz yazın"
                aria-label="Gerekçe"
                className="min-h-16"
            />
            <div className="flex gap-2">
                <Button variant="secondary" size="touch" className="flex-1" onClick={() => { setStep('main'); setReason(''); }} disabled={busy}>
                    Vazgeç
                </Button>
                <Button variant="danger" size="touch" className="flex-[1.5]" onClick={onConfirm} disabled={required && !reason.trim()} loading={busy}>
                    {confirmLabel}
                </Button>
            </div>
        </div>
    );

    const pickCourier = (courierUserId: string | null) => { setPickerOpen(false); assign(courierUserId); };

    // ── Durum şeridi: büyük adım adı + o adımın süresi (baştan sona tek saat değil); sağda sayaç/söz hapı;
    // altında söz verilen saat ya da ret/iptal gerekçesi ──
    let bandTone: BandTone;
    let bandIcon: LucideIcon;
    let bandStage: string;
    let bandSub: string | null = null;
    let bandPill: ReactNode = null;
    let bandDetail: ReactNode = null;
    const pill = 'inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-3 text-label font-bold tabular-nums';
    if (isNew) {
        bandTone = 'gold';
        bandIcon = RbServiceBell;
        bandStage = 'Onay bekliyor';
        bandSub = `${formatElapsed(order.createdAt, now)} önce geldi`;
        bandPill = order.autoRejectAt ? (
            <span className={cn(pill, urgent ? 'bg-rb-red text-rb-red-foreground' : 'border border-rb-amber/50 bg-card text-rb-amber')}>
                <span className="sr-only">Yanıtlanmazsa </span>Otomatik ret {countdownText(order.autoRejectAt, now)}
            </span>
        ) : null;
    } else if (inKitchen) {
        bandTone = 'orange';
        bandIcon = RbChefHat;
        bandStage = 'Mutfakta';
        bandSub = `${formatElapsed(order.acceptedAt ?? order.createdAt, now)} · hazırlanıyor`;
    } else if (order.status === DeliveryStatus.Ready) {
        bandTone = 'green';
        bandIcon = RbPackage;
        bandStage = 'Hazır';
        bandSub = isPickup ? 'Müşteri bekleniyor'
            : order.courierName ? `${firstName(order.courierName)} alacak` : 'Kurye bekliyor';
    } else if (onTheWay) {
        bandTone = 'info';
        bandIcon = RbCourier;
        bandStage = 'Yolda';
        bandSub = [order.courierName ? firstName(order.courierName) : null, order.dispatchedAt ? formatElapsed(order.dispatchedAt, now) : null]
            .filter(Boolean).join(' · ') || null;
    } else if (delivered) {
        bandTone = 'green';
        bandIcon = Check;
        bandStage = isPickup ? 'Müşteri aldı' : 'Teslim edildi';
        bandSub = order.deliveredAt ? timeOf(order.deliveredAt) : null;
    } else if (order.status === DeliveryStatus.Rejected) {
        bandTone = 'red';
        bandIcon = X;
        bandStage = order.isAutoRejected ? 'Otomatik reddedildi' : 'Reddedildi';
        bandDetail = order.rejectReason || null;
    } else {
        bandTone = 'red';
        bandIcon = X;
        bandStage = order.cancelledByCustomer ? 'Müşteri iptal etti' : 'İptal edildi';
        bandDetail = order.cancelReason || null;
    }
    if (lateness) {
        const promised = formatTime(lateness.promisedAt);
        const promiseWord = isPickup ? 'Hazır sözü' : 'Teslim sözü';
        const late = lateness.level === 'late';
        bandDetail = (
            <>
                {promiseWord} <b className="font-semibold">{promised}</b>
                {order.estimatedMinutes ? <span className="text-muted-foreground"> ({order.estimatedMinutes} dk)</span> : null}
            </>
        );
        bandPill = delivered ? (
            late
                ? <span className={cn(pill, 'bg-rb-red text-rb-red-foreground')}>{shortDuration(lateness.minutes)} geç teslim</span>
                : <span className={cn(pill, 'border border-rb-green/40 bg-card text-rb-green')}><Check className="size-3.5" aria-hidden="true" />Zamanında</span>
        ) : late ? (
            <span className={cn(pill, 'bg-rb-red text-rb-red-foreground')}>
                <AlertTriangle className="size-3.5" aria-hidden="true" />{shortDuration(lateness.minutes)} gecikti
            </span>
        ) : (
            <span className={cn(pill, lateness.level === 'soon' ? 'border border-rb-amber/50 bg-card text-rb-amber' : 'border border-border bg-card text-foreground')}>
                {shortDuration(lateness.minutes)} kaldı
            </span>
        );
    }
    const BandIcon = bandIcon;

    // ── Adımlar ──
    const stepDefs: { label: string; at?: string | null; icon: LucideIcon }[] = isPickup
        ? [{ label: 'Geldi', at: order.createdAt, icon: RbServiceBell }, { label: 'Kabul', at: order.acceptedAt, icon: RbChefHat },
            { label: 'Hazır', icon: RbPackage }, { label: 'Aldı', at: order.deliveredAt, icon: RbStore }]
        : [{ label: 'Geldi', at: order.createdAt, icon: RbServiceBell }, { label: 'Kabul', at: order.acceptedAt, icon: RbChefHat },
            { label: 'Hazır', icon: RbPackage }, { label: 'Yolda', at: order.dispatchedAt, icon: RbCourier },
            { label: 'Teslim', at: order.deliveredAt, icon: RbClipboardCheck }];
    const currentIndex = isNew ? 0 : inKitchen ? 1 : order.status === DeliveryStatus.Ready ? 2 : onTheWay ? 3 : delivered ? stepDefs.length - 1 : -1;
    // Reddedilen / iptal edilen: şu anki adım yok; saati olan adımlara kadar tamamlandı sayılır.
    const reachedIndex = currentIndex >= 0 ? currentIndex : stepDefs.reduce((last, s, i) => (s.at ? i : last), 0);
    const steps: TimelineStep[] = stepDefs.map((s, i) => ({
        label: s.label,
        icon: s.icon,
        time: timeOf(s.at),
        state: (delivered || currentIndex < 0
            ? (i <= reachedIndex ? 'done' : 'todo')
            : i < currentIndex ? 'done' : i === currentIndex ? 'current' : 'todo') as StepState,
    }));

    // ── Ödeme ──
    const payLabel = atCounter ? 'Restoranda ödeyecek' : iban ? 'IBAN (havale)' : `${isPickup ? 'Kasada' : 'Kapıda'} ${cash ? 'nakit' : 'kart'}`;
    const payNote = iban
        ? (isPickup ? 'Havale hesaba geçti mi kontrol edin.' : 'Kurye para almaz. Havale hesaba geçti mi kontrol edin.')
        : atCounter ? 'Ödeme şekli müşteri gelince seçilir.' : null;
    const pay = paymentLook(delivered && order.collectedMethod ? order.collectedMethod : order.paymentPreference);
    const getImage = useMenuImages();

    const showCourier = !isPickup && (canAssign || !!order.courierName);
    const hasMenu = canCancel || canBlock;
    const hasMain = isNew || canHandOver || onTheWay || canDispatch;

    return (
        <Modal onClose={onClose} closeOnOverlay={!busy} dirty={step !== 'main' && reason.trim() !== ''}
            overlayClassName="z-80 items-stretch justify-end overflow-hidden bg-black/40">
            <aside className="flex h-dvh w-full max-w-lg flex-col border-l border-border bg-card shadow-xl motion-safe:animate-in motion-safe:slide-in-from-right-10 motion-safe:fade-in motion-safe:duration-200">
                <header className="space-y-3 border-b border-border px-5 py-4">
                    <div className="flex items-start gap-2">
                        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                                <ModalTitle className="text-heading font-bold tabular-nums text-foreground">
                                    #{order.number}
                                    <span className="sr-only"> numaralı paket sipariş</span>
                                </ModalTitle>
                            </div>
                            {/* Telefondaki müşteriye okunur: sipariş sitesindeki "Siparişimi takip et"e bu kod yazılır. */}
                            {order.trackingCode && (
                                <p className="text-label text-muted-foreground">
                                    Takip kodu <span className="select-all font-mono font-semibold tracking-[0.08em] text-foreground">{order.trackingCode}</span>
                                </p>
                            )}
                        </div>
                        {hasMenu && (
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button variant="ghost" size="icon-touch" aria-label="Diğer işlemler: iptal, numarayı engelle" className="text-muted-foreground" disabled={busy}>
                                        <MoreHorizontal aria-hidden="true" />
                                    </Button>
                                </DropdownMenuTrigger>
                                {/* Çekmece z-80'de; menü onun üstünde açılmalı. */}
                                <DropdownMenuContent align="end" sideOffset={6} className="z-90 w-60">
                                    {canCancel && (
                                        <DropdownMenuItem variant="destructive" className="min-h-11 cursor-pointer gap-2.5 px-3 text-body" onSelect={() => openStep('cancel')}>
                                            <XCircle aria-hidden="true" />Siparişi iptal et…
                                        </DropdownMenuItem>
                                    )}
                                    {canBlock && (
                                        <DropdownMenuItem className="min-h-11 cursor-pointer gap-2.5 px-3 text-body" onSelect={() => openStep('block')}>
                                            <Ban aria-hidden="true" />Numarayı engelle…
                                        </DropdownMenuItem>
                                    )}
                                </DropdownMenuContent>
                            </DropdownMenu>
                        )}
                        <Button variant="ghost" size="icon-touch" onClick={onClose} aria-label="Kapat" className="-mr-1 text-muted-foreground">
                            <X aria-hidden="true" />
                        </Button>
                    </div>

                    {/* Durum şeridi: adımın renginde dolu daire + ikon, büyük adım adı ve süresi; sağda sayaç/söz hapı;
                        altında söz verilen saat ya da gerekçe. */}
                    <div className={cn('rounded-2xl border px-4 py-3.5', STAGE[bandTone].band)}>
                        <div className="flex items-center gap-3">
                            <span aria-hidden="true" className={cn('flex size-12 shrink-0 items-center justify-center rounded-full shadow-sm', STAGE[bandTone].circle)}>
                                <BandIcon className="size-6" aria-hidden="true" />
                            </span>
                            <div className="min-w-0 flex-1">
                                <p className={cn('text-heading font-bold leading-tight', STAGE[bandTone].text)}>{bandStage}</p>
                                {bandSub && <p className="truncate text-body font-semibold tabular-nums text-foreground">{bandSub}</p>}
                            </div>
                            {bandPill}
                        </div>
                        {bandDetail && <p className="mt-2 break-words text-body tabular-nums text-foreground">{bandDetail}</p>}
                    </div>

                    {/* Bir bakışta: ödeme · ürün sayısı · semt · paket / gel al · telefon siparişi */}
                    <ul aria-label="Sipariş özeti" className="flex flex-wrap gap-1.5">
                        <FactChip icon={pay.icon} tone={pay.tone}>{pay.short}</FactChip>
                        <FactChip icon={RbBag} tone="neutral">{itemTotal} ürün</FactChip>
                        {isPickup
                            ? <FactChip icon={RbStore} tone="gold">Gel al</FactChip>
                            : <FactChip icon={RbCourier} tone="info">Paket</FactChip>}
                        {!isPickup && order.zoneName && <FactChip icon={RbMapPin} tone="orange">{order.zoneName}</FactChip>}
                        {order.isPhoneOrder && <FactChip icon={RbPhone} tone="neutral">Telefon siparişi</FactChip>}
                    </ul>
                </header>

                <div className="flex-1 space-y-3 overflow-y-auto bg-muted/50 px-4 py-4">
                    {/* Adımlar */}
                    <section className="rounded-2xl border border-border bg-card px-2 pb-3 pt-4 shadow-xs">
                        <StepTimeline steps={steps} tone={bandTone} stopped={currentIndex < 0 && !delivered} />
                    </section>

                    {/* Müşteri: ad, telefon (arama çipi) */}
                    <SectionCard icon={RbUser} tone="info" title="Müşteri">
                        <p className="flex flex-wrap items-center gap-2 text-title font-semibold text-foreground">
                            <span className="break-words">{order.customerName}</span>
                            {order.isPhoneBlocked && <Badge variant="danger">Engelli numara</Badge>}
                        </p>
                        <a href={telUrl(order.customerPhone)} title="Ara"
                            className={cn('mt-2 inline-flex min-h-11 items-center gap-2 rounded-full border border-rb-green/40 bg-rb-green-bg px-4 text-body font-semibold tabular-nums text-rb-green transition-colors hover:border-rb-green', FOCUS)}>
                            <RbPhone className="size-4 shrink-0" aria-hidden="true" />
                            {order.customerPhone}
                            <span className="sr-only">: {order.customerName} müşterisini ara</span>
                        </a>
                        {isPickup && (
                            <p className="mt-2 flex items-center gap-2 text-body text-muted-foreground">
                                <RbStore className="size-4 shrink-0" aria-hidden="true" />
                                Gel al · müşteri restorana gelip alacak, kurye yok.
                            </p>
                        )}
                    </SectionCard>

                    {/* Adres: adres + semt + tarif, "Haritada aç" çipi */}
                    {!isPickup && (
                        <SectionCard icon={RbMapPin} tone="orange" title="Adres" aside={order.zoneName || undefined}>
                            <p className="break-words text-body text-foreground">{order.address}</p>
                            {order.addressDirections && (
                                <p className="mt-1 break-words text-body text-muted-foreground">
                                    <span className="font-semibold text-foreground">Tarif:</span> {order.addressDirections}
                                </p>
                            )}
                            <a href={mapsUrl([order.address, order.zoneName].filter(Boolean).join(', '))} target="_blank" rel="noreferrer"
                                className={cn('mt-2.5 inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-card px-4 text-body font-semibold text-foreground transition-colors hover:border-muted-foreground/60', FOCUS)}>
                                <RbMapPin className="size-4 shrink-0 text-rb-orange" aria-hidden="true" />
                                Haritada aç
                                <span className="sr-only"> (yeni sekmede)</span>
                            </a>
                        </SectionCard>
                    )}

                    {/* Müşteri notu */}
                    {order.note && (
                        <SectionCard icon={RbMessage} tone="amber" title="Müşteri notu" className="border-rb-amber/40 bg-rb-amber-bg">
                            <p className="break-words text-body font-semibold text-foreground">{order.note}</p>
                        </SectionCard>
                    )}

                    {/* Ürünler: görsel + "adet × ad … tutar"; set menü seçimleri altta girintili liste; vurgulu toplam */}
                    <SectionCard icon={RbUtensils} tone="gold" title="Ürünler" aside={`${itemTotal} ürün`}>
                        <ul className="divide-y divide-border">
                            {order.lines.map((line, i) => (
                                <li key={i} className="py-2.5 first:pt-0">
                                    <div className="flex items-center gap-3">
                                        <LineThumb src={getImage(line)} setMenu={!!line.setMenuId} />
                                        <span className="min-w-0 flex-1 break-words text-body font-semibold text-foreground">
                                            <span className="mr-1.5 inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-rb-neutral-bg px-1.5 text-label font-bold tabular-nums">
                                                {line.quantity}×
                                            </span>
                                            {line.name}
                                        </span>
                                        <span className="shrink-0 text-body font-semibold tabular-nums text-foreground">{formatAmount(line.lineTotal)} ₺</span>
                                    </div>
                                    {line.selections.length > 0 && (
                                        <ul className="mt-1.5 space-y-0.5 pl-[60px] text-label text-muted-foreground">
                                            {line.selections.map((sel, j) => (
                                                <li key={j} className="flex gap-1.5 break-words">
                                                    <span aria-hidden="true">–</span>{sel}
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                    {line.note && (
                                        <p className="mt-1.5 ml-[60px] flex items-start gap-1.5 rounded-lg bg-rb-amber-bg px-2 py-1 text-label font-semibold text-rb-amber">
                                            <RbMessage className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />{line.note}
                                        </p>
                                    )}
                                </li>
                            ))}
                        </ul>
                        <dl className="mt-2 space-y-1">
                            {order.deliveryFee > 0 && (
                                <>
                                    <div className="flex justify-between gap-3 px-3 text-body text-muted-foreground">
                                        <dt>Ara toplam</dt><dd className="tabular-nums">{formatAmount(order.subtotal)} ₺</dd>
                                    </div>
                                    <div className="flex justify-between gap-3 px-3 text-body text-muted-foreground">
                                        <dt>Teslimat</dt><dd className="tabular-nums">{formatAmount(order.deliveryFee)} ₺</dd>
                                    </div>
                                </>
                            )}
                            <div className="mt-1.5 flex items-baseline justify-between gap-3 rounded-xl border border-rb-gold/40 bg-rb-gold-bg px-3 py-2.5 text-foreground">
                                <dt className="text-title font-bold">Toplam</dt>
                                <dd className="text-heading font-bold tabular-nums">{formatAmount(order.total)} ₺</dd>
                            </div>
                        </dl>
                    </SectionCard>

                    {/* Ödeme ve Kurye: geniş çekmecede yan yana */}
                    <div className={cn('grid gap-3', showCourier && 'sm:grid-cols-2')}>
                        <SectionCard icon={pay.icon} tone={pay.tone} title="Ödeme">
                            {delivered && order.collectedMethod ? (
                                <>
                                    <p className="text-body font-semibold tabular-nums text-foreground">
                                        {doorPaymentLabel(order.collectedMethod)} · {formatAmount(order.collectedAmount ?? order.total)} ₺ alındı
                                    </p>
                                    {isPickup ? (
                                        <p className="text-body text-muted-foreground">Kasaya alındı.</p>
                                    ) : order.settledAt ? (
                                        <p className="text-body text-muted-foreground">Kasaya teslim edildi.</p>
                                    ) : (
                                        <p className="text-body font-semibold text-rb-amber">Para kuryede, kasaya teslim edilmedi.</p>
                                    )}
                                </>
                            ) : (
                                <>
                                    <p className="text-body font-semibold text-foreground">{payLabel}</p>
                                    {payNote && <p className="text-body text-muted-foreground">{payNote}</p>}
                                </>
                            )}
                        </SectionCard>

                        {showCourier && (
                            <SectionCard icon={RbCourier} tone="info" title="Kurye">
                                {order.courierName ? (
                                    <div>
                                        <p className="break-words text-body font-semibold text-foreground">{order.courierName}</p>
                                        {canAssign && step === 'main' && (
                                            <span className="-ml-2.5 flex">
                                                <Button variant="ghost" className={cn(SMALL_ACTION, 'text-rb-gold')} disabled={busy}
                                                    aria-expanded={pickerOpen} onClick={() => setPickerOpen(o => !o)}>
                                                    {pickerOpen ? 'Vazgeç' : 'Değiştir'}
                                                </Button>
                                                <Button variant="ghost" className={cn(SMALL_ACTION, 'text-muted-foreground hover:bg-rb-red-bg hover:text-rb-red')} disabled={busy}
                                                    onClick={() => pickCourier(null)} aria-label="Kurye atamasını kaldır">
                                                    Kaldır
                                                </Button>
                                            </span>
                                        )}
                                    </div>
                                ) : (
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <p className={cn('text-body text-rb-amber', order.status === DeliveryStatus.Ready && 'font-bold')}>
                                            {order.status === DeliveryStatus.Ready ? 'Paket hazır, kurye seçin' : 'Atanmadı'}
                                        </p>
                                        {step === 'main' && (
                                            <Button variant="secondary" className={SMALL_ACTION} disabled={busy}
                                                aria-expanded={pickerOpen} onClick={() => setPickerOpen(o => !o)}>
                                                {pickerOpen ? 'Vazgeç' : <><RbCourier aria-hidden="true" />Kurye ata</>}
                                            </Button>
                                        )}
                                    </div>
                                )}
                            </SectionCard>
                        )}
                    </div>
                    {canAssign && pickerOpen && step === 'main' && (
                        <div className="rounded-2xl border border-border bg-card p-3 shadow-xs motion-safe:animate-in motion-safe:fade-in">
                            <CourierPicker couriers={couriers} selectedId={order.courierUserId} disabled={busy} onPick={pickCourier} />
                        </div>
                    )}
                </div>

                {/* Tek işlem alanı: gerekçe adımı ya da o adımın ana işi; yenide altta sessiz "Reddet".
                    İptal ve numara engelleme başlıktaki "⋯" menüsünde; seçilince gerekçe adımı burada açılır. */}
                {(step !== 'main' || hasMain) && (
                    <footer className="space-y-3 border-t border-border px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4">
                        {step === 'reject' && reasonStep('Neden reddediyorsunuz?', REJECT_REASONS,
                            'Gerekçe müşterinin takip sayfasında görünür.', 'Reddet', reject, true)}
                        {step === 'cancel' && reasonStep('Neden iptal ediyorsunuz?', CANCEL_REASONS,
                            'Gerekçe müşterinin takip sayfasında görünür. Mutfaktaki sipariş de iptal olur.', 'İptal et', cancel, true)}
                        {step === 'block' && reasonStep('Bu numara engellensin mi?', ['Sahte sipariş', 'Teslim alınmadı', 'Kötü niyetli kullanım'],
                            'Engellenen numara bu şubeden online sipariş veremez. Engel "Online sipariş → Engelli numaralar"dan kaldırılır.',
                            'Numarayı engelle', block, false)}

                        {step === 'main' && isNew && (
                            <>
                                <div>
                                    <p id="detail-eta" className="mb-1.5 text-label font-semibold text-muted-foreground">Müşteriye söylenecek süre</p>
                                    <div className="flex gap-1.5" role="radiogroup" aria-labelledby="detail-eta">
                                        {etaChoices.map(m => (
                                            <button key={m} type="button" role="radio" aria-checked={eta === m} onClick={() => setEta(m)} className={option(eta === m)}>
                                                {m} dk
                                            </button>
                                        ))}
                                    </div>
                                </div>
                                <Button variant="primary" size="touch" className="w-full" onClick={accept} loading={busy}>
                                    {busy ? 'Kabul ediliyor…' : `Kabul et · ${eta} dk`}
                                </Button>
                                <Button variant="ghost" className="h-11 px-2 text-body text-rb-red hover:bg-rb-red-bg hover:text-rb-red" onClick={() => openStep('reject')} disabled={busy}>
                                    <XCircle aria-hidden="true" />Reddet
                                </Button>
                            </>
                        )}

                        {step === 'main' && canDispatch && (
                            <div className="flex flex-col gap-3">
                                <p className="text-body font-semibold text-foreground">
                                    {order.courierName ? `${order.courierName} paketi aldıysa` : 'Kurye paketi aldıysa'} siparişi yola çıkarın.
                                </p>
                                <Button variant="primary" size="touch" className="w-full" onClick={dispatch} loading={busy}>
                                    {busy ? 'Yola çıkarılıyor…' : 'Kurye aldı · Yola çıkar'}
                                </Button>
                            </div>
                        )}

                        {step === 'main' && onTheWay && (
                            <div className="flex flex-col gap-3">
                                <p className="text-body font-semibold text-foreground">Kurye teslim ettiyse tahsilatı seçin.</p>
                                {methodRadios(deliverMethods, deliverMethod, setDeliverMethod, 'IBAN ile')}
                                <Button variant="primary" size="touch" className="w-full" onClick={deliver} loading={busy}>
                                    {busy ? 'Kaydediliyor…' : `Teslim edildi · ${formatAmount(order.total)} ₺ ${doorPaymentWord(deliverMethod)}`}
                                </Button>
                            </div>
                        )}

                        {step === 'main' && canHandOver && (
                            <div className="flex flex-col gap-3">
                                <p className="text-body font-semibold text-foreground">
                                    {order.status === DeliveryStatus.Ready ? 'Sipariş hazır. Müşteri gelince ödemeyi alıp teslim edin.' : 'Müşteri geldiyse ödemeyi alıp teslim edin.'}
                                </p>
                                {ownRegisterId === null && (
                                    registersFailed ? (
                                        <InlineError message="Kasa listesi alınamadı." onRetry={() => setRegistersAttempt(n => n + 1)} />
                                    ) : openRegisters === null ? (
                                        <Skeleton className="h-11 rounded-lg" role="status" aria-label="Kasalar yükleniyor" />
                                    ) : openRegisters.length === 0 ? (
                                        <p className="text-body text-muted-foreground">Açık günü olan kasa yok. Önce bir kasada gün başlatın.</p>
                                    ) : (
                                        <Field label="Hangi kasaya alınsın">
                                            <NativeSelect size="touch" value={pickedRegisterId} onChange={e => setPickedRegisterId(e.target.value)} disabled={busy}>
                                                {openRegisters.map(r => (
                                                    <option key={r.cashRegisterId} value={r.cashRegisterId}>
                                                        {r.cashRegisterName}{r.shiftOwnerName ? ` · ${r.shiftOwnerName}` : ''}
                                                    </option>
                                                ))}
                                            </NativeSelect>
                                        </Field>
                                    )
                                )}
                                {methodRadios(pickupMethods, pickupMethod, setPickupMethod, 'IBAN geldi')}
                                <Button variant="primary" size="touch" className="w-full" onClick={completePickup} disabled={!registerId} loading={busy}>
                                    {busy ? 'Kaydediliyor…' : `Müşteri aldı · ${formatAmount(order.total)} ₺ ${doorPaymentWord(pickupMethod)}`}
                                </Button>
                            </div>
                        )}
                    </footer>
                )}
            </aside>
        </Modal>
    );
}

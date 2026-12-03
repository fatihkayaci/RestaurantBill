import { useEffect, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, Ban, X, XCircle } from 'lucide-react';
import { RbBank, RbBanknote, RbCreditCard, RbMapPin, RbPhone } from '@/components/icons';
import { Modal, ModalTitle } from '@/components/ui/modal';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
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
import { CANCEL_REASONS, ETA_CHOICES, PICKUP_ETA_CHOICES, REJECT_REASONS, countdownText, deliveryLateness, orderTitle } from '../deliveryStatus';
import CourierPicker from './CourierPicker';
import { DeliveryStatus, DoorPayment, doorPaymentWord, type DeliveryOrder, type DoorPaymentMethod } from '../types';

interface Props {
    order: DeliveryOrder;
    couriers: CourierCashSummary[];
    canBlockPhone: boolean;
    /** Mutfaktaki siparişe "Hazır" denebilir mi (mutfak durumu ucu kasiyere kapalı). */
    canMarkReady?: boolean;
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

function timeOf(iso?: string | null): string {
    return iso ? formatTime(iso) : '';
}

/** Gecikme kısa yazılır: bir günü geçince yalnız gün. */
function shortDuration(minutes: number): string {
    return minutes >= 1440 ? `${Math.floor(minutes / 1440)} gün` : formatMinutes(minutes);
}

/** Bölüm başlığı: küçük, soluk. */
function SectionLabel({ children }: { children: ReactNode }) {
    return <h3 className="mb-1.5 text-label font-semibold text-muted-foreground">{children}</h3>;
}

// Online siparişin ayrıntısı: panonun sağından açılan çekmece. Düzen yukarıdan aşağı: başlık (numara, durum, gecikme
// ya da otomatik ret sayacı) → müşteri ve "Ara" → adres ve tarif → ürünler ve toplam → ödeme kutusu → müşteri notu →
// durum geçmişi ve kurye. Altta tek işlem alanı: o adımın ana işi (kabul, hazır, müşteri aldı, teslim edildi); altında
// sessiz ikincil işler (reddet, siparişi iptal et, numarayı engelle). Gerekçe adımları işlem alanının yerine açılır.
// Yola çıkmış siparişe ürün eklenmez; bu ekranda ürün ekleme yoktur. Gel al siparişinde kurye ve adres yoktur; müşteri
// gelince kasa ve ödeme seçilip "Müşteri aldı" denir (ödeme o anda kasaya yazılır, sipariş kapanır).
export default function DeliveryOrderDetail({ order, couriers, canBlockPhone, canMarkReady = false, now, onClose, onChanged, initialStep = 'main' }: Props) {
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
    const inKitchen = order.status === DeliveryStatus.Accepted || order.status === DeliveryStatus.Preparing;
    const inProgress = inKitchen || order.status === DeliveryStatus.Ready;
    const onTheWay = order.status === DeliveryStatus.OnTheWay;
    const canAssign = inProgress && !isPickup;
    const canHandOver = inProgress && isPickup;
    const canReady = canMarkReady && inKitchen && !!order.orderId;
    const canCancel = inProgress || onTheWay;
    const canBlock = canBlockPhone && !order.isPhoneBlocked;
    const cash = order.paymentPreference === DoorPayment.Nakit;
    const iban = order.paymentPreference === DoorPayment.Iban;
    // Gel al'da tercih yoksa müşteri restoranda öder; yöntem "Müşteri aldı"da seçilir.
    const atCounter = order.paymentPreference == null;
    const urgent = !!order.autoRejectAt && new Date(order.autoRejectAt).getTime() - now < 2 * 60_000;
    const lateness = deliveryLateness(order, now);
    const itemTotal = order.lines.reduce((s, l) => s + l.quantity, 0);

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
    const markReady = () => run(() => deliveryService.markReady(order.orderId!),
        `${orderTitle(order)} hazır.`, 'Sipariş hazır olarak işaretlenemedi.');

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

    // Durum satırları: etiket solda soluk, değer sağda koyu.
    const timeline: [string, ReactNode][] = [];
    timeline.push(['Geldi', <>{timeOf(order.createdAt)} · {formatElapsed(order.createdAt, now)} önce</>]);
    if (order.acceptedAt) timeline.push(['Kabul', <>{timeOf(order.acceptedAt)}{order.estimatedMinutes ? ` · müşteriye ${order.estimatedMinutes} dk söylendi` : ''}</>]);
    if (order.dispatchedAt) timeline.push(['Yola çıktı', timeOf(order.dispatchedAt)]);
    if (order.deliveredAt && isPickup) {
        timeline.push(['Müşteri aldı', <>
            {timeOf(order.deliveredAt)}
            {order.collectedMethod ? ` · ${doorPaymentWord(order.collectedMethod)} ${formatAmount(order.collectedAmount ?? 0)} ₺ kasaya alındı` : ''}
        </>]);
    } else if (order.deliveredAt) {
        timeline.push(['Teslim', <>
            {timeOf(order.deliveredAt)}
            {order.collectedMethod ? ` · ${doorPaymentWord(order.collectedMethod)} ${formatAmount(order.collectedAmount ?? 0)} ₺` : ''}
        </>]);
        timeline.push(['Kasa', order.settledAt
            ? 'Kasaya alındı'
            : <span className="text-rb-amber">Kurye kasaya teslim etmedi</span>]);
    }

    // Başlığın altındaki tek satır: durum · (gel al) · otomatik ret sayacı ya da gecikme.
    const statusLine: ReactNode[] = [<span key="s">{order.statusLabel}</span>];
    if (isPickup) statusLine.push(<span key="p">Gel al</span>);
    else if (order.status === DeliveryStatus.Ready && !order.courierUserId) statusLine.push(<span key="c">kurye bekliyor</span>);
    if (isNew && order.autoRejectAt) {
        statusLine.push(
            <b key="r" className={cn('font-semibold tabular-nums', urgent ? 'text-rb-red' : 'text-rb-amber')}>
                otomatik ret {countdownText(order.autoRejectAt, now)}
            </b>
        );
    } else if (lateness) {
        const promised = formatTime(lateness.promisedAt);
        const delivered = order.status === DeliveryStatus.Delivered;
        const text = lateness.level === 'late'
            ? `${shortDuration(lateness.minutes)} ${delivered ? 'geç teslim' : 'gecikti'}`
            : delivered ? 'zamanında teslim' : `söz ${promised} · ${shortDuration(lateness.minutes)} kaldı`;
        statusLine.push(
            <span key="l" title={`Müşteriye söz verilen teslim saati ${promised}`}
                className={cn('tabular-nums', lateness.level === 'late' && 'font-bold text-rb-red')}>
                {text}
            </span>
        );
    }

    const payLabel = atCounter ? 'Restoranda ödeyecek' : iban ? 'IBAN (havale)' : `${isPickup ? 'Kasada' : 'Kapıda'} ${cash ? 'nakit' : 'kart'}`;
    const payNote = iban
        ? (isPickup ? 'Havale hesaba geçti mi kontrol edin.' : 'Kurye para almaz. Havale hesaba geçti mi kontrol edin.')
        : atCounter ? 'Ödeme şekli müşteri gelince seçilir.' : null;

    const hasSecondary = isNew || canCancel || canBlock;
    const secondary = step === 'main' && hasSecondary && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {isNew && (
                <Button variant="ghost" className="h-11 px-2 text-body text-rb-red hover:bg-rb-red-bg hover:text-rb-red" onClick={() => openStep('reject')} disabled={busy}>
                    <XCircle aria-hidden="true" />Reddet
                </Button>
            )}
            {canCancel && (
                <Button variant="ghost" className="h-11 px-2 text-body text-rb-red hover:bg-rb-red-bg hover:text-rb-red" onClick={() => openStep('cancel')} disabled={busy}>
                    <XCircle aria-hidden="true" />Siparişi iptal et
                </Button>
            )}
            {canBlock && (
                <Button variant="ghost" className="ml-auto h-11 px-2 text-body text-muted-foreground" onClick={() => openStep('block')} disabled={busy}>
                    <Ban aria-hidden="true" />Numarayı engelle
                </Button>
            )}
        </div>
    );

    const hasMain = isNew || canHandOver || canReady || onTheWay;

    return (
        <Modal onClose={onClose} closeOnOverlay={!busy} dirty={step !== 'main' && reason.trim() !== ''}
            overlayClassName="z-80 items-stretch justify-end overflow-hidden bg-black/40">
            <aside className="flex h-dvh w-full max-w-md flex-col border-l border-border bg-card shadow-xl motion-safe:animate-in motion-safe:slide-in-from-right-10 motion-safe:fade-in motion-safe:duration-200">
                <header className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
                    <div className="flex min-w-0 flex-col gap-1">
                        <ModalTitle className="text-heading font-bold tabular-nums text-foreground">
                            #{order.number}
                            <span className="sr-only"> numaralı paket sipariş</span>
                        </ModalTitle>
                        <p className="flex flex-wrap gap-x-1.5 text-body text-muted-foreground">
                            {statusLine.map((part, i) => <span key={i} className="contents">{i > 0 && <span aria-hidden="true">·</span>}{part}</span>)}
                        </p>
                    </div>
                    <Button variant="ghost" size="icon-touch" onClick={onClose} aria-label="Kapat" className="-mr-1 text-muted-foreground">
                        <X aria-hidden="true" />
                    </Button>
                </header>

                <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
                    {/* Müşteri + Ara */}
                    <section>
                        <SectionLabel>Müşteri</SectionLabel>
                        <div className="flex items-center justify-between gap-3">
                            <div className="min-w-0">
                                <p className="flex flex-wrap items-center gap-2 text-body font-semibold text-foreground">
                                    <span className="break-words">{order.customerName}</span>
                                    {order.isPhoneBlocked && <Badge variant="danger">Engelli numara</Badge>}
                                </p>
                                <p className="text-body tabular-nums text-muted-foreground">{order.customerPhone}</p>
                            </div>
                            <Button variant="secondary" className="h-11 shrink-0 px-4" asChild>
                                <a href={telUrl(order.customerPhone)} aria-label={`${order.customerName} müşterisini ara`}>
                                    <RbPhone aria-hidden="true" />Ara
                                </a>
                            </Button>
                        </div>
                    </section>

                    {/* Adres + tarif (gel alda teslim şekli) */}
                    <section>
                        {isPickup ? (
                            <>
                                <SectionLabel>Teslim</SectionLabel>
                                <p className="text-body text-foreground">Gel al · müşteri restorana gelip alacak, kurye yok.</p>
                            </>
                        ) : (
                            <>
                                <SectionLabel>Adres{order.zoneName ? ` · ${order.zoneName}` : ''}</SectionLabel>
                                <a href={mapsUrl([order.address, order.zoneName].filter(Boolean).join(', '))} target="_blank" rel="noreferrer"
                                    className={cn('-ml-1 flex min-h-11 items-start gap-2 rounded-lg px-1 py-1 text-body text-foreground hover:underline', FOCUS)}>
                                    <RbMapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                                    <span className="min-w-0 break-words">
                                        {order.address}
                                        {order.addressDirections && <span className="mt-0.5 block text-muted-foreground">{order.addressDirections}</span>}
                                    </span>
                                </a>
                            </>
                        )}
                    </section>

                    {/* Ürünler ve toplam */}
                    <section>
                        <SectionLabel>Ürünler · {itemTotal}</SectionLabel>
                        <ul className="space-y-2">
                            {order.lines.map((line, i) => (
                                <li key={i} className="flex justify-between gap-3 text-body">
                                    <span className="min-w-0 break-words text-foreground">
                                        <b className="tabular-nums">{line.quantity}×</b> {line.name}
                                        {line.selections.length > 0 && <span className="text-muted-foreground"> · {line.selections.join(', ')}</span>}
                                        {line.note && <span className="block text-label font-semibold text-rb-amber">Not: {line.note}</span>}
                                    </span>
                                    <span className="shrink-0 tabular-nums text-foreground">{formatAmount(line.lineTotal)} ₺</span>
                                </li>
                            ))}
                            <li className="flex justify-between gap-3 text-body text-muted-foreground">
                                <span>{isPickup ? 'Gel al · teslimat ücreti yok' : 'Teslimat'}</span>
                                {!isPickup && <span className="tabular-nums">{formatAmount(order.deliveryFee)} ₺</span>}
                            </li>
                        </ul>
                        <p className="mt-3 flex justify-between border-t border-border pt-3 text-title font-bold text-foreground">
                            <span>Toplam</span><span className="tabular-nums">{formatAmount(order.total)} ₺</span>
                        </p>
                    </section>

                    {/* Ödeme */}
                    <section className="rounded-xl bg-muted px-4 py-3">
                        <SectionLabel>Ödeme</SectionLabel>
                        <p className="text-body font-semibold text-foreground">{payLabel}</p>
                        {payNote && <p className="text-body text-muted-foreground">{payNote}</p>}
                    </section>

                    {/* Müşteri notu */}
                    {order.note && (
                        <section>
                            <SectionLabel>Müşteri notu</SectionLabel>
                            <p className="break-words text-body text-foreground">{order.note}</p>
                        </section>
                    )}

                    {/* Kurye: atanabilirken seçici (Hazır'da asıl iş), sonra yalnızca ad */}
                    {(canAssign || order.courierName) && step === 'main' && (
                        <section>
                            <SectionLabel>
                                Kurye
                                {canAssign && !order.courierUserId && (
                                    <span className={cn('ml-1.5 text-rb-amber', order.status === DeliveryStatus.Ready && 'font-bold')}>
                                        · {order.status === DeliveryStatus.Ready ? 'paket hazır, kurye seçin' : 'atanmadı'}
                                    </span>
                                )}
                            </SectionLabel>
                            {canAssign ? (
                                <CourierPicker couriers={couriers} selectedId={order.courierUserId} disabled={busy} onPick={assign} />
                            ) : (
                                <p className="text-body font-semibold text-foreground">{order.courierName}</p>
                            )}
                        </section>
                    )}

                    {/* Durum geçmişi */}
                    <section>
                        <SectionLabel>Durum</SectionLabel>
                        <dl className="grid grid-cols-[6rem_minmax(0,1fr)] gap-x-3 gap-y-1 text-body">
                            {timeline.map(([label, value]) => (
                                <div key={label} className="contents">
                                    <dt className="text-muted-foreground">{label}</dt>
                                    <dd className="tabular-nums text-foreground">{value}</dd>
                                </div>
                            ))}
                        </dl>
                    </section>
                </div>

                {/* Tek işlem alanı: gerekçe adımı ya da o adımın ana işi; reddet, iptal ve engelleme altta sessiz */}
                {(step !== 'main' || hasMain || secondary) && (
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
                            </>
                        )}

                        {step === 'main' && canReady && (
                            // Gel alda ana iş "Müşteri aldı"; "Hazır" ikincil kalır (ekranda tek altın düğme).
                            <Button variant={canHandOver ? 'secondary' : 'primary'} size="touch" className="w-full" onClick={markReady} loading={busy}>
                                Hazır
                            </Button>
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

                        {secondary}
                    </footer>
                )}
            </aside>
        </Modal>
    );
}

import { useEffect, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, Ban, X, XCircle } from 'lucide-react';
import { RbBank, RbBanknote, RbCreditCard, RbMapPin, RbPhone, RbWallet } from '@/components/icons';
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
import { formatAmount, formatElapsed, formatTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { deliveryService } from '../api/deliveryService';
import { CANCEL_REASONS, ETA_CHOICES, PICKUP_ETA_CHOICES, REJECT_REASONS, boardColumnOf, countdownText, deliveryLateness, orderTitle, type BoardColumnKey } from '../deliveryStatus';
import CourierPicker from './CourierPicker';
import LatenessBadge from './LatenessBadge';
import PickupBadge from './PickupBadge';
import { DeliveryStatus, DoorPayment, doorPaymentWord, type DeliveryOrder, type DoorPaymentMethod } from '../types';

interface Props {
    order: DeliveryOrder;
    couriers: CourierCashSummary[];
    canBlockPhone: boolean;
    now: number;
    onClose: () => void;
    /** İşlemden sonra pano yeniden çeker (canlı olay da gelir). */
    onChanged: () => void;
    /** Panodaki "Reddet" detayı doğrudan gerekçe adımında açar. */
    initialStep?: 'main' | 'reject';
}

type Step = 'main' | 'reject' | 'cancel' | 'block';

/** Durum rozeti: panodaki şerit renkleriyle aynı (yeni bilgi tonu, mutfak turuncu, hazır yeşil, yolda nötr). */
const STATUS_CHIP: Record<BoardColumnKey, string> = {
    new: 'bg-rb-info-bg text-rb-info',
    preparing: 'bg-rb-orange-bg text-rb-orange-text',
    ready: 'bg-rb-green-bg text-rb-green',
    onTheWay: 'bg-rb-neutral-bg text-rb-neutral',
    delivered: 'bg-muted text-muted-foreground',
};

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

/** Bölüm başlığı: küçük, soluk. */
function SectionLabel({ children }: { children: ReactNode }) {
    return <h3 className="mb-2 text-label font-semibold text-muted-foreground">{children}</h3>;
}

// Online siparişin detayı ve işlemleri. Düzen yukarıdan aşağı: başlık (numara, durum, saat/söz, toplam ve ödeme) →
// müşteri → ürünler ve tutar dökümü → durum ve kurye → altta tek işlem alanı (o adımın ana işi; iptal ve numara
// engelleme ayrı ve sessiz). Gerekçe adımları (ret, iptal, engelleme) işlem alanının yerine açılır.
// Yola çıkmış siparişe ürün eklenmez; bu ekranda ürün ekleme yoktur. Gel al siparişinde kurye ve adres yoktur; müşteri
// gelince işlem alanında kasa ve ödeme seçilip "Müşteri aldı" denir (ödeme o anda kasaya yazılır, sipariş kapanır).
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
    const inProgress = order.status === DeliveryStatus.Accepted || order.status === DeliveryStatus.Preparing || order.status === DeliveryStatus.Ready;
    const canAssign = inProgress && !isPickup;
    const canHandOver = inProgress && isPickup;
    const canCancel = inProgress || order.status === DeliveryStatus.OnTheWay;
    const canBlock = canBlockPhone && !order.isPhoneBlocked;
    const cash = order.paymentPreference === DoorPayment.Nakit;
    const iban = order.paymentPreference === DoorPayment.Iban;
    // Gel al'da tercih yoksa müşteri restoranda öder; yöntem "Müşteri aldı"da seçilir.
    const atCounter = order.paymentPreference == null;
    const PayIcon = atCounter ? RbWallet : cash ? RbBanknote : iban ? RbBank : RbCreditCard;
    const column = boardColumnOf(order.status);
    const urgent = !!order.autoRejectAt && new Date(order.autoRejectAt).getTime() - now < 2 * 60_000;
    const hasLateness = !!deliveryLateness(order, now);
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

    const secondary = step === 'main' && (canCancel || canBlock) && (
        <div className={cn('flex flex-wrap gap-x-2 gap-y-1', isNew && 'border-t border-border pt-2')}>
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

    return (
        <Modal onClose={onClose} closeOnOverlay={!busy} dirty={step !== 'main' && reason.trim() !== ''} overlayClassName="z-80 bg-black/60 sm:p-4">
            <div className="flex h-dvh w-full max-w-lg flex-col bg-card shadow-xl sm:h-auto sm:max-h-[92dvh] sm:rounded-2xl sm:border sm:border-border">
                {/* Başlık: numara + durum | toplam + ödeme; altında saat ve söz/geri sayım */}
                <header className="flex flex-col gap-3 border-b border-border px-5 pb-4 pt-4">
                    <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
                            <ModalTitle className="text-heading font-bold tabular-nums text-foreground">
                                #{order.number}
                                <span className="sr-only"> numaralı paket sipariş</span>
                            </ModalTitle>
                            <span className={cn('inline-flex rounded-full px-2.5 py-1 text-label font-semibold', column ? STATUS_CHIP[column] : 'bg-rb-red-bg text-rb-red')}>
                                {order.statusLabel}
                            </span>
                        </div>
                        <Button variant="ghost" size="icon-touch" onClick={onClose} aria-label="Kapat" className="-mt-1 -mr-1 text-muted-foreground">
                            <X aria-hidden="true" />
                        </Button>
                    </div>
                    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
                        <div className="flex min-w-0 flex-col gap-1.5 text-label text-muted-foreground">
                            <span className="tabular-nums">
                                {isPickup ? <PickupBadge className="mr-1.5" /> : order.zoneName && <b className="font-semibold text-foreground">{order.zoneName} · </b>}
                                {timeOf(order.createdAt)} geldi · {formatElapsed(order.createdAt, now)} önce
                            </span>
                            {isNew && order.autoRejectAt ? (
                                <span className={cn('text-label font-semibold tabular-nums', urgent ? 'text-rb-red' : 'text-rb-amber')}>
                                    Yanıtlanmazsa {countdownText(order.autoRejectAt, now)} içinde otomatik reddedilir
                                </span>
                            ) : hasLateness && <LatenessBadge order={order} now={now} className="px-2.5 py-1" />}
                        </div>
                        <div className="text-right">
                            <p className="text-heading font-bold tabular-nums text-foreground">{formatAmount(order.total)} ₺</p>
                            <p className={cn('mt-1 flex items-center justify-end gap-1 text-label font-semibold', atCounter ? 'text-muted-foreground' : cash ? 'text-rb-green' : iban ? 'text-rb-info' : 'text-foreground')}>
                                <PayIcon className="size-3.5" aria-hidden="true" />
                                {atCounter ? 'Restoranda ödeyecek' : iban ? 'IBAN (havale)' : `${isPickup ? 'Kasada' : 'Kapıda'} ${cash ? 'nakit' : 'kart'}`}
                                {iban && !isPickup && <span className="font-normal text-muted-foreground">· kurye para almaz</span>}
                            </p>
                        </div>
                    </div>
                </header>

                <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
                    {/* Müşteri */}
                    <section>
                        <SectionLabel>Müşteri</SectionLabel>
                        <p className="flex flex-wrap items-center gap-2 text-body font-semibold text-foreground">
                            {order.customerName}
                            {order.isPhoneBlocked && <Badge variant="danger">Engelli numara</Badge>}
                        </p>
                        <a href={telUrl(order.customerPhone)}
                            className={cn('-ml-1 mt-0.5 inline-flex min-h-11 items-center gap-2 rounded-lg px-1 text-body font-semibold tabular-nums text-rb-gold hover:underline', FOCUS)}>
                            <RbPhone className="size-4" aria-hidden="true" />{order.customerPhone}
                        </a>
                        {isPickup ? (
                            <p className="flex min-h-11 items-center gap-2 text-body text-foreground">
                                <PickupBadge />Müşteri restorana gelip alacak · kurye yok
                            </p>
                        ) : (
                        <a href={mapsUrl([order.address, order.zoneName].filter(Boolean).join(', '))} target="_blank" rel="noreferrer"
                            className={cn('-ml-1 flex min-h-11 items-start gap-2 rounded-lg px-1 py-1.5 text-body text-foreground hover:underline', FOCUS)}>
                            <RbMapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                            <span className="min-w-0 break-words">
                                {order.address}
                                {order.addressDirections && <span className="mt-0.5 block text-muted-foreground">Tarif: {order.addressDirections}</span>}
                            </span>
                        </a>
                        )}
                        {order.note && (
                            <p className="mt-2 rounded-r-lg border-l-4 border-rb-gold bg-rb-gold-bg px-3 py-2 text-body text-foreground">
                                <span className="font-semibold text-muted-foreground">Not: </span>{order.note}
                            </p>
                        )}
                    </section>

                    {/* Ürünler ve tutar */}
                    <section>
                        <SectionLabel>Ürünler · {itemTotal}</SectionLabel>
                        <ul className="space-y-2.5">
                            {order.lines.map((line, i) => (
                                <li key={i} className="grid grid-cols-[2rem_minmax(0,1fr)_auto] gap-x-2 text-body">
                                    <span className="text-right font-bold tabular-nums text-foreground">{line.quantity}×</span>
                                    <span className="min-w-0 break-words">
                                        <span className="font-semibold text-foreground">{line.name}</span>
                                        {line.selections.length > 0 && <span className="block text-label text-muted-foreground">{line.selections.join(', ')}</span>}
                                        {line.note && <span className="block text-label text-rb-amber">Not: {line.note}</span>}
                                    </span>
                                    <span className="text-right tabular-nums text-foreground">{formatAmount(line.lineTotal)} ₺</span>
                                </li>
                            ))}
                        </ul>
                        <dl className="mt-3 space-y-1 border-t border-border pt-3 pl-10 text-body">
                            <div className="flex justify-between text-muted-foreground"><dt>Ara toplam</dt><dd className="tabular-nums">{formatAmount(order.subtotal)} ₺</dd></div>
                            {isPickup
                                ? <div className="flex justify-between text-muted-foreground"><dt>Gel al</dt><dd>teslimat ücreti yok</dd></div>
                                : <div className="flex justify-between text-muted-foreground"><dt>Teslimat</dt><dd className="tabular-nums">{formatAmount(order.deliveryFee)} ₺</dd></div>}
                            <div className="flex justify-between font-semibold text-foreground"><dt>Toplam</dt><dd className="tabular-nums">{formatAmount(order.total)} ₺</dd></div>
                        </dl>
                    </section>

                    {/* Durum */}
                    {timeline.length > 0 && (
                        <section>
                            <SectionLabel>Durum</SectionLabel>
                            <dl className="grid grid-cols-[6rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-body">
                                {timeline.map(([label, value]) => (
                                    <div key={label} className="contents">
                                        <dt className="text-muted-foreground">{label}</dt>
                                        <dd className="font-medium tabular-nums text-foreground">{value}</dd>
                                    </div>
                                ))}
                            </dl>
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
                </div>

                {/* Tek işlem alanı: gerekçe adımı ya da o adımın ana işi; iptal ve engelleme altta ayrı */}
                {(step !== 'main' || isNew || canHandOver || secondary) && (
                    <footer className="space-y-3 border-t border-border bg-muted/40 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 sm:rounded-b-2xl">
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
                                    <p id="detail-eta" className="mb-1.5 text-label font-semibold tracking-widest text-muted-foreground uppercase">Müşteriye söylenecek süre</p>
                                    <div className="flex gap-1.5" role="radiogroup" aria-labelledby="detail-eta">
                                        {etaChoices.map(m => (
                                            <button
                                                key={m}
                                                type="button"
                                                role="radio"
                                                aria-checked={eta === m}
                                                onClick={() => setEta(m)}
                                                className={option(eta === m)}
                                            >
                                                {m} dk
                                            </button>
                                        ))}
                                    </div>
                                </div>
                                <div className="flex gap-2">
                                    <Button variant="secondary" size="touch" className="w-28 shrink-0 hover:border-rb-red/50 hover:text-rb-red" onClick={() => openStep('reject')} disabled={busy}>
                                        Reddet
                                    </Button>
                                    <Button variant="primary" size="touch" className="flex-1" onClick={accept} loading={busy}>
                                        {busy ? 'Kabul ediliyor…' : `Kabul et · ${eta} dk`}
                                    </Button>
                                </div>
                            </>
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
                                <div className="flex gap-1.5" role="radiogroup" aria-label="Ödeme şekli">
                                    {pickupMethods.map(m => {
                                        const Icon = m === DoorPayment.Nakit ? RbBanknote : m === DoorPayment.Iban ? RbBank : RbCreditCard;
                                        return (
                                            <button key={m} type="button" role="radio" aria-checked={pickupMethod === m} onClick={() => setPickupMethod(m)}
                                                className={option(pickupMethod === m)}>
                                                <Icon className="size-4" aria-hidden="true" />
                                                {m === DoorPayment.Nakit ? 'Nakit' : m === DoorPayment.Iban ? 'IBAN geldi' : 'Kart'}
                                            </button>
                                        );
                                    })}
                                </div>
                                <Button variant="primary" size="touch" className="w-full" onClick={completePickup} disabled={!registerId} loading={busy}>
                                    {busy ? 'Kaydediliyor…' : `Müşteri aldı · ${formatAmount(order.total)} ₺ ${doorPaymentWord(pickupMethod)}`}
                                </Button>
                            </div>
                        )}

                        {secondary}
                    </footer>
                )}
            </div>
        </Modal>
    );
}

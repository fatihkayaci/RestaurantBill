import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, ChevronLeft, Lock, X } from 'lucide-react';
import { RbGift, RbTag, RbUsers } from '@/components/icons';
import { toast } from 'sonner';
import { shiftService } from '@/features/cashier/api/shiftService';
import { paymentSettingsService, type BranchPaymentSettings } from '@/features/branches/api/paymentSettingsService';
import { METHOD_LABEL, toKurus, type PaymentMethod } from '@/features/cashier/paymentMath';
import { usePaymentSession } from '@/features/cashier/usePaymentSession';
import type { OpenRegister } from '@/features/cashier/types';
import type { Order } from '@/features/orders/types';
import type { Table } from '@/features/tables/types';
import { getApiErrorMessage } from '@/lib/apiError';
import { formatPrice } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { PageError } from '@/components/ui/page-state';
import { Skeleton } from '@/components/ui/skeleton';
import PaymentDiscountEditor, { StagedDiscountList } from '@/pages/cashier/components/PaymentDiscountEditor';
import PaymentSplitDialog, { type SplitTab } from '@/pages/cashier/components/PaymentSplitDialog';
import { CardPanel, CashPanel, IbanPanel, MethodCards } from '@/pages/cashier/components/PaymentMethodPanels';
import PaymentSheet from './PaymentSheet';
import { readStoredRegister } from '../waiterUi';

/** Garsonun aldığı yöntemler (QR garson ekranında hiç olmadı). */
const WAITER_METHODS: PaymentMethod[] = ['nakit', 'kart', 'iban'];
/** Garsonda indirim sınırı yok: sunucu sınırı yalnızca kasiyere uygular. */
const WAITER_MAX_DISCOUNT = 100;

interface Props {
    table: Table;
    order: Order;
    /** İndirim/ikram yetkisi (canCancelAndDiscount). */
    canDiscount: boolean;
    /** Masa menüsündeki "İndirim / İkram"dan gelindi: aynı ekran, İndirim / İkram sayfası açık başlar. */
    openDiscount?: boolean;
    onBack: () => void;
    /** fullyPaid: masa kapandı. Kısmi ödemede sipariş yenilenir. */
    onPaid: (fullyPaid: boolean) => void;
    onRequestBill: () => void;
}

// Telefon · Ödeme al. Garson kasa seçmez: ödeme açık kasalardan birinin gününe (vardiyasına) kendiliğinden yazılır;
// ödemeyi alan kişi garsondur. Bölme, indirim ve tutar kuralları kasiyer ekranıyla ortaktır (usePaymentSession).
export default function PaymentView({ table, order, canDiscount, openDiscount = false, onBack, onPaid, onRequestBill }: Props) {
    const [registers, setRegisters] = useState<OpenRegister[] | null>(null);
    const [registerId, setRegisterId] = useState<string | null>(null);
    // Kasa listesi ilk kez alınamadıysa hata (liste yokken "Açık kasa yok" denmez).
    const [registersError, setRegistersError] = useState<unknown>(null);
    const [iban, setIban] = useState<BranchPaymentSettings | null>(null);
    const [ibanFailed, setIbanFailed] = useState(false);
    const registersRef = useRef<OpenRegister[] | null>(null);
    useEffect(() => { registersRef.current = registers; }, [registers]);
    const [sheet, setSheet] = useState<'discount' | SplitTab | null>(openDiscount && canDiscount ? 'discount' : null);

    const pay = usePaymentSession({ order, canDiscount, maxDiscountPercent: WAITER_MAX_DISCOUNT, defaultMethod: 'nakit' });
    const {
        displayOrder, lines, itemsLocked, staged, lineDiscounts, bill, billDiscount, afterItems, remainingNet, hasStagedDiscount,
        split, people, splitPaid, peopleLeft, personShare, lastShare, selectedQuantities, selectedCount, coversAll, customAmount,
        net, restAfter, paymentMethod, setPaymentMethod, receivedInput, setReceivedInput, change, cashShort, paidTotal,
        isFree, submitting,
    } = pay;

    const loadRegisters = useCallback(() => {
        shiftService.getOpenRegisters()
            .then(list => {
                setRegisters(list);
                setRegistersError(null);
                setRegisterId(prev => {
                    // Garson kasa seçmez: ödeme açık kasalardan birinin gününe kendiliğinden yazılır (önce bu cihazda
                    // daha önce kullanılan, yoksa listedeki ilk açık kasa).
                    if (prev && list.some(r => r.cashRegisterId === prev)) return prev;
                    const stored = readStoredRegister();
                    if (stored && list.some(r => r.cashRegisterId === stored)) return stored;
                    return list[0]?.cashRegisterId ?? null;
                });
            })
            .catch(err => {
                console.error(err);
                // Hata "açık kasa yok" değildir: elde liste varsa korunur (toast), yoksa ekranda hata + Tekrar dene.
                setRegistersError(err);
                if (registersRef.current !== null) toast.error(getApiErrorMessage(err, 'Açık kasalar alınamadı.'));
            });
    }, []);

    useEffect(() => {
        loadRegisters();
        paymentSettingsService.get()
            .then(settings => { setIban(settings); setIbanFailed(false); })
            .catch(err => { console.error(err); setIban(null); setIbanFailed(true); });
    }, [loadRegisters]);

    // Açık kasa yokken (ya da liste alınamadıysa) ekran beklemede kalır; gün açılınca / bağlantı gelince kendiliğinden devam eder.
    useEffect(() => {
        const waiting = registers !== null ? registers.length === 0 : registersError != null;
        if (!waiting) return;
        const id = setInterval(loadRegisters, 10000);
        return () => clearInterval(id);
    }, [registers, registersError, loadRegisters]);

    const register = registers?.find(r => r.cashRegisterId === registerId) ?? null;
    const hasIban = !!iban?.iban;

    const header = (
        <header className="flex shrink-0 items-center gap-1 px-4 pt-3 pb-2">
            <Button
                variant="ghost"
                size="icon-touch"
                onClick={onBack}
                aria-label={`${table.name} masasına dön`}
                className="-ml-2 rounded-full"
            >
                <ChevronLeft className="size-6" aria-hidden="true" />
            </Button>
            <h2 className="min-w-0 truncate font-serif text-heading font-bold text-foreground">{table.name} · Ödeme</h2>
        </header>
    );

    if (registers === null) {
        return (
            <div className="flex h-full flex-col bg-background">
                {header}
                {registersError != null ? (
                    <main className="flex flex-1 flex-col justify-center gap-3 px-4">
                        <PageError size="touch"
                            title="Kasalar alınamadı"
                            message={getApiErrorMessage(registersError, 'Bağlantınızı kontrol edip tekrar deneyin.')}
                            onRetry={() => { setRegistersError(null); loadRegisters(); }}
                        />
                        <Button variant="secondary" size="touch" onClick={onBack}>Masaya dön</Button>
                    </main>
                ) : (
                    <div role="status" aria-label="Kasalar yükleniyor" className="mx-auto flex w-full max-w-lg flex-col items-center gap-3 px-4 pt-2">
                        <Skeleton className="h-4 w-20" />
                        <Skeleton className="h-12 w-48" />
                        <Skeleton className="mt-2 h-11 w-full rounded-xl" />
                        <Skeleton className="h-24 w-full rounded-xl" />
                    </div>
                )}
            </div>
        );
    }

    if (registers.length === 0) {
        return (
            <div className="flex h-full flex-col bg-background">
                {header}
                <main className="flex flex-1 flex-col items-center justify-center gap-4 px-8 text-center">
                    <span className="flex size-18 items-center justify-center rounded-full bg-rb-red-bg text-rb-red" aria-hidden="true">
                        <Lock className="size-8" />
                    </span>
                    <h3 className="font-serif text-display font-bold text-foreground">Açık kasa yok</h3>
                    <p className="max-w-80 text-body text-muted-foreground">
                        Ödeme alınamıyor, kasiyere ya da yöneticiye haber verin. Ödeme bir kasanın açık gününe yazılır;
                        gün açılınca bu ekran kendiliğinden açılır.
                    </p>
                    <div className="mt-2 flex w-full max-w-80 flex-col gap-2.5">
                        <Button variant="primary" size="touch-lg" onClick={onRequestBill} className="text-body font-bold">
                            {displayOrder.billRequestedAt ? 'Kasaya yeniden bildir' : 'Hesap iste · kasaya bildir'}
                        </Button>
                        <Button variant="secondary" size="touch-lg" onClick={onBack} className="text-body">
                            Masaya dön
                        </Button>
                    </div>
                </main>
            </div>
        );
    }

    const missing = !register ? 'Kasa hazırlanıyor…' : pay.missing(hasIban);
    const canComplete = !submitting && missing === null;
    const confirm = () => void pay.pay(canComplete, {
        registerName: register?.cashRegisterName,
        resolveRegister: async () => register?.cashRegisterId ?? null,
        onFullyPaid: () => onPaid(true),
        onPartiallyPaid: () => onPaid(false),
        // Kasa bu arada kapanmış olabilir: liste tazelenir (kalmadıysa "Açık kasa yok" ekranı gelir).
        onError: loadRegisters,
    });
    const buttonLabel = submitting ? 'İşleniyor…'
        : missing ?? (isFree ? 'İkramı kaydet · 0 ₺' : `${formatPrice(net)} ₺ ${METHOD_LABEL[paymentMethod ?? 'nakit']} Al`);
    const buttonDetail = submitting || missing ? null : restAfter > 0 ? `Sonra kalan ${formatPrice(restAfter)} ₺ · masa açık kalır` : 'Hesap kapanır';

    // Bölme çipi: hangi bölmenin sürdüğü; dokununca Hesabı böl açılır, ✕ bölmeyi iptal eder.
    const chipText = split === 'people'
        ? `Kişi ${splitPaid + 1}/${people} · ${formatPrice(personShare)} ₺`
        : split === 'items'
            ? (selectedCount > 0 ? `Ürünler · ${selectedCount} adet${coversAll ? ' · tümü' : ''}` : 'Ürünler · seçilmedi')
            : split === 'amount' ? `Tutar · ${formatPrice(customAmount ?? 0)} ₺` : null;
    const openSplit = () => setSheet(split === 'full' ? 'people' : split);

    return (
        <div className="relative flex h-full min-h-0 flex-col bg-background">
            {header}
            <main className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-1 pb-4">
                <div className="mx-auto flex w-full max-w-lg flex-col gap-3 *:shrink-0">
                    {/* Şimdi alınacak tutar */}
                    <section aria-label="Tutar" className="flex flex-col items-center gap-0.5 pt-1 pb-1 text-center">
                        <span className="text-label font-medium text-muted-foreground">{split === 'full' ? 'Alınacak' : 'Bu ödemede'}</span>
                        <p className="font-serif text-hero font-bold tabular-nums text-foreground" aria-live="polite" aria-atomic="true">
                            <span className="sr-only">Alınacak tutar: </span>{formatPrice(net)} ₺
                        </p>
                        <p className="mt-1 text-label tabular-nums text-muted-foreground">
                            Toplam {formatPrice(displayOrder.totalPrice)} · Ödenen {formatPrice(paidTotal)}
                            {split !== 'full' && ` · Kalan ${formatPrice(remainingNet)}`}
                        </p>
                    </section>

                    {hasStagedDiscount && (
                        <div className="flex flex-col gap-1">
                            <StagedDiscountList
                                lines={lines}
                                staged={staged}
                                lineDiscounts={lineDiscounts}
                                bill={bill}
                                billDiscount={billDiscount}
                                onRemoveLine={pay.removeLineDiscount}
                                onRemoveBill={pay.removeBillDiscount}
                            />
                            {split !== 'full' && (
                                <p className="text-xs text-muted-foreground">
                                    {split === 'items'
                                        ? 'Ürün indirimi o ürün ödenirken, hesap indirimi hesabı kapatan ödemede uygulanır.'
                                        : 'İndirimler hesabı kapatan (son) ödemede uygulanır; kalan şimdiden indirimli gösterilir.'}
                                </p>
                            )}
                        </div>
                    )}

                    {chipText && (
                        <div className="flex flex-col items-center gap-1">
                            {/* Süren bölme: seçili görünüm (koyu); mavi kullanılmaz. */}
                            <div className="flex max-w-full items-center rounded-full border border-selected bg-selected text-selected-foreground">
                                <button
                                    type="button"
                                    onClick={openSplit}
                                    aria-label={`Bölme: ${chipText}. Değiştirmek için dokunun`}
                                    className="flex min-h-11 min-w-0 items-center gap-2 rounded-l-full pr-1 pl-4 text-body font-bold tabular-nums outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                                >
                                    <RbUsers className="size-4 shrink-0" aria-hidden="true" />
                                    <span className="truncate" aria-live="polite">{chipText}</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={pay.cancelSplit}
                                    aria-label={split === 'people' ? 'Bölmeyi iptal et' : 'Seçimi iptal et, kalanın tamamını al'}
                                    className="flex size-11 shrink-0 items-center justify-center rounded-r-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                                >
                                    <X className="size-4" aria-hidden="true" />
                                </button>
                            </div>
                            {split === 'people' && peopleLeft > 1 && toKurus(lastShare) !== toKurus(personShare) && (
                                <p className="text-xs tabular-nums text-muted-foreground">Kuruş farkı son kişide ({formatPrice(lastShare)} ₺).</p>
                            )}
                        </div>
                    )}

                    <div className="flex gap-2">
                        <Button variant="secondary" size="touch" onClick={openSplit} disabled={lines.length === 0 || remainingNet <= 0} className="flex-1 px-3">
                            <RbUsers className="text-muted-foreground" aria-hidden="true" />Hesabı böl
                        </Button>
                        {canDiscount && (
                            <Button variant="secondary" size="touch" onClick={() => setSheet('discount')} disabled={lines.length === 0} className="flex-1 px-3">
                                <RbTag className="text-muted-foreground" aria-hidden="true" />İndirim / İkram
                            </Button>
                        )}
                    </div>

                    {isFree ? (
                        <p className="flex items-start gap-2.5 rounded-xl border border-border bg-card px-4 py-3.5 text-body text-foreground">
                            <RbGift className="mt-0.5 size-4.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                            Ödenecek tutar 0 ₺: yöntem gerekmez, ikram olarak kaydedilir ve hesap kapanır.
                        </p>
                    ) : (
                        <>
                            <p id="waiter-pay-method" className="sr-only">Ödeme yöntemi</p>
                            <MethodCards
                                value={paymentMethod}
                                onChange={setPaymentMethod}
                                labelledBy="waiter-pay-method"
                                methods={WAITER_METHODS}
                                tone="waiter"
                                disabled={hasIban ? {} : { iban: ibanFailed ? 'IBAN bilgisi alınamadı' : 'IBAN tanımlı değil' }}
                            />
                            {!hasIban && iban !== null && (
                                <p className="-mt-1 text-label text-muted-foreground">IBAN tanımlı değil; yönetici Ayarlar → Ödeme sekmesinden ekleyebilir.</p>
                            )}
                            {paymentMethod === 'nakit' && (
                                <CashPanel net={net} receivedInput={receivedInput} onReceivedChange={setReceivedInput} change={change} cashShort={cashShort} tone="waiter" />
                            )}
                            {paymentMethod === 'kart' && <CardPanel net={net} tone="waiter" />}
                            {paymentMethod === 'iban' && hasIban && iban && (
                                <IbanPanel
                                    net={net}
                                    settings={iban}
                                    tableName={table.name}
                                    orderId={String(displayOrder.id)}
                                    tone="waiter"
                                />
                            )}
                        </>
                    )}
                </div>
            </main>

            <div className="shrink-0 border-t border-border bg-card px-4 pt-3 pb-[max(14px,env(safe-area-inset-bottom))]">
                {/* Ekranın tek ana eylemi: altın primary. Kilitliyken de yazı okunur: ne eksik olduğunu söyler. */}
                <Button
                    variant="primary"
                    size="touch-lg"
                    onClick={confirm}
                    disabled={!canComplete}
                    aria-busy={submitting}
                    className={cn(
                        'mx-auto flex h-auto min-h-16 w-full max-w-lg gap-2.5 px-4 py-2',
                        'disabled:bg-rb-neutral-bg disabled:text-muted-foreground disabled:opacity-100',
                    )}
                >
                    {canComplete && <Check className="size-5.5 shrink-0" aria-hidden="true" />}
                    <span className="flex flex-col items-center leading-tight">
                        <span className="text-title font-bold tabular-nums">{buttonLabel}</span>
                        {buttonDetail && <span className="text-label font-medium tabular-nums opacity-90">{buttonDetail}</span>}
                    </span>
                </Button>
            </div>

            {sheet === 'discount' && canDiscount && (
                <PaymentSheet title="İndirim / İkram" description="Hesaba ya da bir ürüne; ödeme alınırken uygulanır." onClose={() => setSheet(null)}>
                    <PaymentDiscountEditor
                        lines={lines}
                        billBase={afterItems}
                        maxDiscountPercent={WAITER_MAX_DISCOUNT}
                        onApplyBill={d => { pay.applyBillDiscount(d); setSheet(null); }}
                        onApplyLine={(key, d) => { pay.applyLineDiscount(key, d); setSheet(null); }}
                        onCancel={() => setSheet(null)}
                        tone="waiter"
                    />
                </PaymentSheet>
            )}
            {sheet && sheet !== 'discount' && (
                <PaymentSplitDialog
                    initialTab={sheet}
                    lines={lines}
                    lineDiscounts={lineDiscounts}
                    maxDiscountPercent={WAITER_MAX_DISCOUNT}
                    remainingNet={remainingNet}
                    itemsLocked={itemsLocked}
                    people={people}
                    splitPaid={splitPaid}
                    selectedQuantities={selectedQuantities}
                    customAmount={customAmount}
                    onApplyPeople={count => { pay.applyPeople(count); setSheet(null); }}
                    onApplyItems={selection => { pay.applyItems(selection); setSheet(null); }}
                    onApplyAmount={amount => { pay.applyAmount(amount); setSheet(null); }}
                    onClose={() => setSheet(null)}
                    shell={PaymentSheet}
                    tone="waiter"
                />
            )}
        </div>
    );
}

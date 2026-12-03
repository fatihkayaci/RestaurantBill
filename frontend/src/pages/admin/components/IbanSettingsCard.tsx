import { useCallback, useEffect, useRef, useState } from 'react';
import { Lock } from 'lucide-react';
import { RbBank } from '@/components/icons';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { cardVariants } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { QueryState } from '@/components/ui/query-state';
import { Skeleton } from '@/components/ui/skeleton';
import { SwitchTrack } from '@/components/ui/switch';
import { paymentSettingsService, type BranchPaymentSettings } from '@/features/branches/api/paymentSettingsService';
import { onlineOrderingSettingsService } from '@/features/delivery/api/deliveryService';
import { getApiErrorMessage } from '@/lib/apiError';
import { getSession } from '@/lib/auth';
import {
    formatIban, IBAN_PAYMENT_NOTE_MAX, IBAN_TRANSFER_DESCRIPTION_MAX, isValidTrIban, normalizeIban, resolveTransferDescription, TR_IBAN_LENGTH,
} from '@/lib/iban';
import { useLoader } from '@/lib/useLoader';
import { useSettingsDirty } from '../settings/settingsTabs';

const HOLDER_MAX = 100;
const BANK_MAX = 60;
const IBAN_ERROR = 'Geçerli bir IBAN girin: TR ile başlayan 26 karakter.';

interface Form {
    iban: string;
    holder: string;
    bank: string;
    showOnTable: boolean;
    /** Ödeme ekranlarında IBAN'ın altında görünen not (isteğe bağlı). */
    note: string;
    /** Havale açıklaması şablonu (isteğe bağlı); {masa} ve {siparis} ekranda doldurulur. */
    description: string;
}

const EMPTY_FORM: Form = { iban: '', holder: '', bank: '', showOnTable: false, note: '', description: '' };

const fromSettings = (s: BranchPaymentSettings): Form => ({
    iban: s.iban ? formatIban(s.iban) : '',
    holder: s.accountHolderName,
    bank: s.bankName ?? '',
    showOnTable: !!s.showIbanOnTable,
    note: s.ibanPaymentNote ?? '',
    description: s.ibanTransferDescription ?? '',
});

// Şablonun önizlemesi: örnek masa ve sipariş numarasıyla.
const PREVIEW_CONTEXT = { masa: 'Masa 5', siparis: 'A1B2C3' };
const PREVIEW_FALLBACK = 'Masa 5 · #A1B2C3';

/** Yazarken satır içi uyarı: tamamlanmamışsa yalnız alandan çıkınca, 26 karakterde hemen. */
function ibanProblem(value: string, touched: boolean): string | null {
    const iban = normalizeIban(value);
    if (!iban) return null;
    if (!iban.startsWith('TR') && iban.length >= 2) return 'Yalnız Türkiye IBAN\'ı (TR ile başlar).';
    if (/[^0-9]/.test(iban.slice(2))) return 'TR\'den sonra yalnız rakam olmalı.';
    if (iban.length > TR_IBAN_LENGTH) return IBAN_ERROR;
    if (iban.length === TR_IBAN_LENGTH) return isValidTrIban(iban) ? null : 'IBAN hatalı: kontrol haneleri tutmuyor. Rakamları kontrol edin.';
    return touched ? IBAN_ERROR : null;
}

// Şubenin IBAN'ı. Kasada "IBAN" ile ödeme alınırken QR koda yazılır; restoran isterse masa QR sayfasında "IBAN ile öde"
// olarak da gösterilir (varsayılan kapalı). Boşsa kasiyer IBAN seçeneğini kullanamaz ve QR'da hiçbir şey görünmez.
// Online paket siparişte IBAN ile ödeme de buradan açılır: Online sipariş → Genel'deki anahtarla aynı ayardır
// (OnlineOrderSettings.AcceptIban), formun Kaydet'ine bağlı değildir, hemen kaydedilir; kayıtlı geçerli IBAN ister.
// IBAN, hesap sahibi ve banka adını yalnız restoran sahibi değiştirir (sunucu da reddeder); yönetici bunları okur,
// QR menü anahtarını, ödeme notunu ve havale açıklamasını değiştirebilir.
export default function IbanSettingsCard() {
    const canEditAccount = getSession()?.role === 'Owner';
    const [form, setForm] = useState<Form>(EMPTY_FORM);
    const [saved, setSaved] = useState<Form>(EMPTY_FORM);
    const [ibanTouched, setIbanTouched] = useState(false);
    const [errors, setErrors] = useState<{ iban?: string; holder?: string; show?: string }>({});
    const [saving, setSaving] = useState(false);
    // Paket sipariş anahtarı: null = online sipariş ayarı okunamadı (anahtar gösterilmez).
    const [delivery, setDelivery] = useState<{ acceptIban: boolean; hasIban: boolean } | null>(null);
    const [deliverySaving, setDeliverySaving] = useState(false);
    const ibanInput = useRef<HTMLInputElement>(null);

    const loadDelivery = useCallback(() => {
        onlineOrderingSettingsService.getSettings()
            .then(s => setDelivery({ acceptIban: s.acceptIban, hasIban: s.hasIban }))
            .catch(() => setDelivery(null));
    }, []);

    useEffect(() => { loadDelivery(); }, [loadDelivery]);

    // Okunamazsa boş form gösterilmez (IBAN yokmuş gibi görünür, Kaydet kayıtlı IBAN'ı silebilirdi): hata + Tekrar dene.
    const load = useLoader(async () => {
        const next = fromSettings(await paymentSettingsService.get());
        setForm(next);
        setSaved(next);
    });
    const loaded = load.status === 'ready';

    const normalized = normalizeIban(form.iban);
    const dirty = normalized !== normalizeIban(saved.iban) || form.holder.trim() !== saved.holder
        || form.bank.trim() !== saved.bank || form.showOnTable !== saved.showOnTable
        || form.note.trim() !== saved.note || form.description.trim() !== saved.description;
    useSettingsDirty('odeme', loaded && dirty);

    const accountReady = isValidTrIban(normalized) && form.holder.trim().length > 0;
    const liveIbanProblem = ibanProblem(form.iban, ibanTouched);

    // Yazarken 4'lü gruplar (TR00 0000 …); imleç, önündeki karakter sayısına göre yerinde kalır.
    const onIbanChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const raw = e.target.value;
        const caret = e.target.selectionStart ?? raw.length;
        const charsBefore = normalizeIban(raw.slice(0, caret)).length;
        const formatted = formatIban(raw);
        setForm(f => ({ ...f, iban: formatted, showOnTable: normalizeIban(formatted) ? f.showOnTable : false }));
        setErrors(prev => ({ ...prev, iban: undefined, show: undefined }));
        requestAnimationFrame(() => {
            const input = ibanInput.current;
            if (!input || document.activeElement !== input) return;
            let pos = 0;
            let seen = 0;
            while (pos < formatted.length && seen < charsBefore) {
                if (formatted[pos] !== ' ') seen++;
                pos++;
            }
            input.setSelectionRange(pos, pos);
        });
    };

    const save = async (next: Form) => {
        const accountChanged = normalizeIban(next.iban) !== normalizeIban(saved.iban)
            || next.holder.trim() !== saved.holder || next.bank.trim() !== saved.bank;
        setSaving(true);
        try {
            const result = await paymentSettingsService.update({
                iban: normalizeIban(next.iban),
                accountHolderName: next.holder.trim(),
                bankName: next.bank.trim(),
                showIbanOnTable: next.showOnTable,
                ibanPaymentNote: next.note.trim(),
                ibanTransferDescription: next.description.trim(),
            });
            const fresh = fromSettings(result);
            setForm(fresh);
            setSaved(fresh);
            setIbanTouched(false);
            // IBAN değişince paket siparişte gösterilip gösterilemeyeceği de değişir.
            loadDelivery();
            toast.success(!result.iban ? 'IBAN kaldırıldı.'
                : !accountChanged ? 'Ödeme ayarları kaydedildi.'
                : result.showIbanOnTable ? 'IBAN kaydedildi. Kasada ve masa QR\'ında IBAN ile ödeme açık.'
                    : 'IBAN kaydedildi. Kasada IBAN ile ödeme alınabilir.');
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'IBAN kaydedilemedi.'));
        } finally {
            setSaving(false);
        }
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const next: { iban?: string; holder?: string; show?: string } = {};
        if (normalized || form.holder.trim()) {
            if (!isValidTrIban(normalized)) next.iban = ibanProblem(form.iban, true) ?? IBAN_ERROR;
            if (!form.holder.trim()) next.holder = 'Hesap sahibinin adını girin.';
        }
        if (form.showOnTable && !accountReady) next.show = 'QR menüde göstermek için önce geçerli bir IBAN ve hesap sahibi girin.';
        setErrors(next);
        setIbanTouched(true);
        if (next.iban || next.holder || next.show) return;
        save(form);
    };

    const toggleDelivery = async (acceptIban: boolean) => {
        setDeliverySaving(true);
        try {
            const result = await onlineOrderingSettingsService.setAcceptIban(acceptIban);
            setDelivery({ acceptIban: result.acceptIban, hasIban: result.hasIban });
            toast.success(result.acceptIban ? 'Paket siparişte IBAN ile ödeme açıldı.' : 'Paket siparişte IBAN ile ödeme kapatıldı.');
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Paket sipariş IBAN ayarı kaydedilemedi.'));
        } finally {
            setDeliverySaving(false);
        }
    };

    const ibanError = errors.iban ?? liveIbanProblem;
    // Sunucu IBAN yokken notları boşaltır; alanlar da IBAN girilene kadar kapalı.
    const noIban = !normalized;
    const descriptionPreview = resolveTransferDescription(form.description, PREVIEW_CONTEXT, PREVIEW_FALLBACK);
    const deliveryOn = !!delivery && delivery.acceptIban && delivery.hasIban;

    const subHeading = "text-xs font-semibold tracking-widest uppercase text-muted-foreground";

    return (
        <form onSubmit={handleSubmit} className={cardVariants({ padding: 'lg' })} noValidate>
            <div>
                <div className="mb-1 flex items-center gap-1.5">
                    <RbBank className="size-3.5 text-muted-foreground" aria-hidden="true" />
                    <h2 className={subHeading}>IBAN ile ödeme</h2>
                </div>
                <p className="text-label text-muted-foreground">
                    Kasiyer ödeme ekranında "IBAN"ı seçince bu hesap, tutar ve masa bilgisiyle birlikte QR kod olarak gösterilir. Havale gelince kasiyer onaylar; kasadaki nakde dokunmaz.
                </p>
            </div>
            <QueryState
                state={load}
                errorTitle="IBAN bilgisi yüklenemedi"
                loading={
                    <div role="status" aria-label="Yükleniyor" className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <Skeleton className="h-16 md:col-span-2" />
                        <Skeleton className="h-16" />
                        <Skeleton className="h-16" />
                    </div>
                }
            >
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {!canEditAccount && (
                        <div className="flex items-center gap-2 rounded-xl border border-rb-amber/20 bg-rb-amber-bg px-4 py-3 text-body text-rb-amber md:col-span-2">
                            <Lock className="size-4 shrink-0" aria-hidden="true" />
                            <span>IBAN bilgisini restoran sahibi değiştirir. QR menü, ödeme notu ve havale açıklamasını sen de değiştirebilirsin.</span>
                        </div>
                    )}
                    <Field
                        label="IBAN"
                        className="md:col-span-2"
                        error={ibanError ?? undefined}
                        hint={isValidTrIban(normalized) ? 'IBAN geçerli.' : undefined}
                    >
                        <Input
                            ref={ibanInput}
                            className="font-mono tracking-wide"
                            placeholder="TR00 0000 0000 0000 0000 0000 00"
                            inputMode="text"
                            autoComplete="off"
                            autoCapitalize="characters"
                            spellCheck={false}
                            maxLength={40}
                            disabled={!canEditAccount}
                            value={form.iban}
                            onChange={onIbanChange}
                            onBlur={() => setIbanTouched(true)}
                        />
                    </Field>
                    <Field label="Hesap sahibi" error={errors.holder}>
                        <Input
                            placeholder="Ad Soyad / Şirket unvanı"
                            maxLength={HOLDER_MAX}
                            disabled={!canEditAccount}
                            value={form.holder}
                            onChange={e => { setForm(f => ({ ...f, holder: e.target.value })); setErrors(prev => ({ ...prev, holder: undefined, show: undefined })); }}
                        />
                    </Field>
                    <Field label="Banka (isteğe bağlı)">
                        <Input
                            placeholder="Ör. Ziraat Bankası"
                            maxLength={BANK_MAX}
                            disabled={!canEditAccount}
                            value={form.bank}
                            onChange={e => setForm(f => ({ ...f, bank: e.target.value }))}
                        />
                    </Field>

                    {/* Ödeme notu ve havale açıklaması: kasa/garson ödeme ekranı, masa QR'ı ve paket siparişte kullanılır. */}
                    <Field
                        label="Ödeme notu (isteğe bağlı)"
                        className="md:col-span-2"
                        hint={noIban
                            ? 'Önce IBAN girin; not IBAN ile birlikte gösterilir.'
                            : `IBAN'ın gösterildiği ekranlarda (kasa, garson, QR menü, paket sipariş) ana not olarak görünür. Boşsa ekranın kendi açıklaması kullanılır. ${form.note.trim().length}/${IBAN_PAYMENT_NOTE_MAX}`}
                    >
                        <Textarea
                            rows={2}
                            className="resize-y"
                            placeholder="Ör. Havaleden sonra dekontu garsona gösteriniz."
                            maxLength={IBAN_PAYMENT_NOTE_MAX}
                            disabled={noIban}
                            value={form.note}
                            onChange={e => setForm(f => ({ ...f, note: e.target.value }))}
                        />
                    </Field>
                    <Field
                        label="Havale açıklaması (isteğe bağlı)"
                        className="md:col-span-2"
                        hint={noIban
                            ? 'Önce IBAN girin.'
                            : <>Müşterinin havale açıklamasına yazacağı metin; QR koda da girer. <code>{'{masa}'}</code> masa adıyla, <code>{'{siparis}'}</code> sipariş numarasıyla doldurulur. Boşsa otomatik: "{PREVIEW_FALLBACK}". Önizleme: <b className="text-foreground">{descriptionPreview}</b></>}
                    >
                        <Input
                            placeholder="Ör. Ocak Gıda - {masa}"
                            maxLength={IBAN_TRANSFER_DESCRIPTION_MAX}
                            disabled={noIban}
                            value={form.description}
                            onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                        />
                    </Field>

                    {/* Masa QR sayfası: misafire IBAN'ı gösterme anahtarı (varsayılan kapalı). */}
                    <div className="rounded-lg border border-border p-4 md:col-span-2">
                        <h3 className={subHeading}>IBAN ile ödeme (QR menü)</h3>
                        <button
                            type="button"
                            role="switch"
                            aria-checked={form.showOnTable}
                            aria-describedby="iban-qr-help"
                            disabled={!form.showOnTable && !accountReady}
                            onClick={() => { setForm(f => ({ ...f, showOnTable: !f.showOnTable })); setErrors(prev => ({ ...prev, show: undefined })); }}
                            className="mt-2 flex min-h-11 w-full items-center justify-between gap-4 rounded-md text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60"
                        >
                            <span className="block text-body font-semibold text-foreground">QR menüde "IBAN ile öde" göster</span>
                            <SwitchTrack checked={form.showOnTable} />
                        </button>
                        <p id="iban-qr-help" className="mt-1 text-label text-muted-foreground">
                            Misafir masadaki QR'dan IBAN'ı kopyalar, ödemeyi yapar ve dekontu WhatsApp'tan size gönderir. Ödemeyi hesabınızda görünce kasadan kapatın.
                        </p>
                        {!accountReady && !form.showOnTable && (
                            <p className="mt-1 text-label text-muted-foreground">Açmak için önce geçerli bir IBAN ve hesap sahibi girin.</p>
                        )}
                        {errors.show && <p role="alert" className="mt-1 text-label text-rb-red">{errors.show}</p>}
                    </div>

                    {/* Online paket sipariş: Online sipariş → Genel'deki "IBAN ile ödeme" ile aynı ayar; hemen kaydedilir. */}
                    {delivery && (
                        <div className="rounded-lg border border-border p-4 md:col-span-2">
                            <h3 className={subHeading}>IBAN ile ödeme (paket sipariş)</h3>
                            <button
                                type="button"
                                role="switch"
                                aria-checked={deliveryOn}
                                aria-describedby="iban-delivery-help"
                                disabled={deliverySaving || (!deliveryOn && !delivery.hasIban)}
                                onClick={() => toggleDelivery(!deliveryOn)}
                                className="mt-2 flex min-h-11 w-full items-center justify-between gap-4 rounded-md text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60"
                            >
                                <span className="block text-body font-semibold text-foreground">Paket siparişte IBAN ile ödeme</span>
                                <SwitchTrack checked={deliveryOn} />
                            </button>
                            <p id="iban-delivery-help" className="mt-1 text-label text-muted-foreground">
                                Online paket siparişin ödeme adımında IBAN gösterilir; müşteri havale/EFT ile öder, açıklamaya sipariş numarasını yazar. Kurye para almaz. Hemen uygulanır; Online sipariş → Genel'deki anahtarla aynıdır.
                            </p>
                            {!delivery.hasIban && (
                                <p className="mt-1 text-label text-muted-foreground">Açmak için önce geçerli bir IBAN ve hesap sahibi girip kaydedin.</p>
                            )}
                        </div>
                    )}

                    <div className="flex flex-wrap items-center justify-end gap-2 md:col-span-2">
                        {saved.iban && canEditAccount && (
                            <Button
                                variant="destructive"
                                onClick={() => { setErrors({}); save(EMPTY_FORM); }}
                                disabled={saving}
                            >
                                IBAN'ı kaldır
                            </Button>
                        )}
                        <Button type="submit" variant="primary" disabled={!dirty} loading={saving}>
                            {saving ? 'Kaydediliyor...' : 'Kaydet'}
                        </Button>
                    </div>
                </div>
            </QueryState>
        </form>
    );
}

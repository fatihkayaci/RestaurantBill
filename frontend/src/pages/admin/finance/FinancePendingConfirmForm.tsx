import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { SegmentedControl } from '@/components/ui/chip';
import { DateInput } from '@/components/ui/date-input';
import { Field } from '@/components/ui/field';
import { Input, NativeSelect } from '@/components/ui/input';
import { ModalHeader } from '@/components/ui/modal';
import { financeService } from '@/features/finance/api/financeService';
import {
    FINANCE_MAX_AMOUNT, FINANCE_PAYMENT_METHODS, financeTypeLabel, recurrenceText, recurringLabel,
    type FinanceCategory, type FinanceEntry, type FinancePaymentMethod, type FinancePending, type FinanceRecurring,
} from '@/features/finance/types';
import { getApiErrorMessage } from '@/lib/apiError';
import { formatAmount, formatDate, formatMonth, formatPrice, parseAmount } from '@/lib/format';
import { useLoader } from '@/lib/useLoader';
import { FinanceSheetFooter, sheetBodyClass } from './FinanceSheet';

const FORM_ID = 'finance-pending-confirm-form';
const subHeading = 'text-xs font-semibold tracking-widest uppercase text-muted-foreground';
const money = (value: number) => `${formatPrice(value)} ₺`;

/** "YYYY-MM-DD" tarihinden `months` ay öncesi (gün taşarsa ayın son günü). */
function monthsBefore(iso: string, months: number): string {
    const [y, m, d] = iso.split('-').map(Number);
    const first = new Date(y, m - 1 - months, 1);
    const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    return `${first.getFullYear()}-${String(first.getMonth() + 1).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}

interface Props {
    pending: FinancePending;
    /** Vadenin tanımı (kural metni için); listede yoksa (silinmiş tanım) kural satırı çıkmaz. */
    recurring: FinanceRecurring | null;
    categories: FinanceCategory[];
    onClose: () => void;
    onSaved: () => void;
    /** "Bu dönemi atla": panel kapanır, atlama onayı sorulur. */
    onSkip: () => void;
    onDirtyChange: (dirty: boolean) => void;
}

// Onay bekleyen vadeyi kayda çevirir (sağ panel içeriği). Tahmini tutar dolu gelir; tutar, tarih ve ödeme şekli düzeltilebilir.
// Üstteki bilgi kutusu: kategori, kural ve geçen dönemin tutarı (aynı tanımdan en son yazılmış kayıt).
export default function FinancePendingConfirmForm({ pending, recurring, categories, onClose, onSaved, onSkip, onDirtyChange }: Props) {
    const [amount, setAmount] = useState(() => formatAmount(pending.estimatedAmount));
    const [date, setDate] = useState(pending.dueDate);
    const [method, setMethod] = useState<FinancePaymentMethod>(pending.paymentMethod);
    const [categoryId, setCategoryId] = useState('');
    const [errors, setErrors] = useState<{ amount?: string; date?: string; categoryId?: string }>({});
    const [saving, setSaving] = useState(false);
    const [lastEntry, setLastEntry] = useState<FinanceEntry | null>(null);
    const options = categories.filter(c => c.type === pending.type);
    const dirty = amount !== formatAmount(pending.estimatedAmount) || date !== pending.dueDate || method !== pending.paymentMethod || categoryId !== '';

    useEffect(() => { onDirtyChange(dirty); }, [dirty, onDirtyChange]);

    // Geçen dönem: sunucuda tanıma göre süzgeç yok; aynı kategori ve türdeki son 13 ayın kayıtlarından (en yeni önce)
    // bu tanımdan yazılmış ilki alınır. Bulunamazsa (ilk vade ya da hata) satır gösterilmez.
    useLoader(async () => {
        try {
            const page = await financeService.getEntries({
                from: monthsBefore(pending.dueDate, 13),
                to: pending.dueDate,
                type: pending.type,
                categoryId: pending.categoryId,
                pageNumber: 1,
                pageSize: 100,
            });
            setLastEntry(page.items.find(e => e.recurringId === pending.recurringId) ?? null);
        } catch {
            setLastEntry(null);
        }
    }, pending.id);

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        const value = parseAmount(amount);
        const next: typeof errors = {};
        if (value === null || value <= 0) next.amount = 'Sıfırdan büyük bir tutar girin.';
        else if (value > FINANCE_MAX_AMOUNT) next.amount = 'Tutar çok büyük.';
        if (!date) next.date = 'Tarihi girin.';
        if (pending.categoryDeleted && !categoryId) next.categoryId = 'Kategori seçin.';
        setErrors(next);
        if (Object.values(next).some(Boolean) || value === null) return;

        setSaving(true);
        try {
            await financeService.confirmPending(pending.id, { amount: value, date, paymentMethod: method, categoryId: categoryId || undefined });
            toast.success(`${financeTypeLabel(pending.type)} kaydı yazıldı.`);
            onSaved();
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Vade onaylanamadı.'));
        } finally {
            setSaving(false);
        }
    };

    const typeWord = financeTypeLabel(pending.type).toLowerCase();
    const lastDate = lastEntry ? new Date(`${lastEntry.date}T00:00:00`) : null;

    return (
        <>
            <ModalHeader
                title={`${recurringLabel(pending)} · ${formatDate(pending.dueDate)}`}
                description={`Tahmini ${money(pending.estimatedAmount)}. Onaylayınca ${typeWord} kaydı olarak rapora girer.`}
                onClose={onClose}
                closeDisabled={saving}
            />
            <form id={FORM_ID} onSubmit={submit} noValidate className={sheetBodyClass}>
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-lg border border-border bg-muted/50 px-4 py-3 text-label">
                    <dt className="text-muted-foreground">Kategori</dt>
                    <dd className="text-foreground">
                        {financeTypeLabel(pending.type)} · {pending.categoryName}{pending.categoryDeleted && ' (silinmiş)'}
                    </dd>
                    {recurring && (
                        <>
                            <dt className="text-muted-foreground">Kural</dt>
                            <dd className="text-foreground">{recurrenceText(recurring)} · {recurring.isFixedAmount ? 'sabit' : 'değişken'}</dd>
                        </>
                    )}
                    {lastEntry && lastDate && (
                        <>
                            <dt className="text-muted-foreground">Geçen dönem</dt>
                            <dd className="tabular-nums text-foreground">
                                {money(lastEntry.amount)}{' '}
                                <span className="text-muted-foreground">({formatMonth(lastDate)} {lastDate.getFullYear()})</span>
                            </dd>
                        </>
                    )}
                    {pending.branchName && (
                        <>
                            <dt className="text-muted-foreground">Şube</dt>
                            <dd className="text-foreground">{pending.branchName}</dd>
                        </>
                    )}
                </dl>

                {pending.categoryDeleted && (
                    <Field label="Kategori" error={errors.categoryId} hint={`"${pending.categoryName}" kategorisi silinmiş; yeni bir kategori seçin.`}>
                        <NativeSelect value={categoryId} onChange={e => { setCategoryId(e.target.value); setErrors(x => ({ ...x, categoryId: undefined })); }}>
                            <option value="" disabled>Kategori seçin</option>
                            {options.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </NativeSelect>
                    </Field>
                )}

                <Field label="Gerçek tutar (₺)" error={errors.amount} hint="Tahmini tutar dolduruldu; faturadaki tutarı yazın.">
                    <Input
                        type="text"
                        inputMode="decimal"
                        className="tabular-nums"
                        autoFocus
                        value={amount}
                        onChange={e => { setAmount(e.target.value); setErrors(x => ({ ...x, amount: undefined })); }}
                    />
                </Field>
                <Field label="Tarih" error={errors.date}>
                    <DateInput value={date} onChange={v => { setDate(v); setErrors(x => ({ ...x, date: undefined })); }} className="w-full" />
                </Field>
                <div className="flex flex-col gap-1.5">
                    <span className={subHeading}>Ödeme şekli</span>
                    <SegmentedControl
                        label="Ödeme şekli"
                        value={method}
                        onChange={setMethod}
                        options={FINANCE_PAYMENT_METHODS.map(m => ({ value: m.value, label: m.label }))}
                    />
                </div>
                <p className="text-label text-muted-foreground">
                    Bu dönem fatura gelmediyse "Bu dönemi atla" deyin: kayıt yazılmaz, sonraki vadeler etkilenmez.
                </p>
            </form>
            <FinanceSheetFooter
                formId={FORM_ID}
                saving={saving}
                submitLabel="Onayla"
                secondary={{ label: 'Bu dönemi atla', onClick: onSkip }}
            />
        </>
    );
}

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { SegmentedControl } from '@/components/ui/chip';
import { DateInput } from '@/components/ui/date-input';
import { Field } from '@/components/ui/field';
import { Input, NativeSelect, Textarea } from '@/components/ui/input';
import { ModalHeader } from '@/components/ui/modal';
import { financeService } from '@/features/finance/api/financeService';
import {
    FINANCE_DESCRIPTION_MAX, FINANCE_MAX_AMOUNT, FINANCE_PAYMENT_METHODS, FinanceEntryType, FinancePaymentMethod, financeTypeLabel,
    type FinanceCategory, type FinanceEntry,
} from '@/features/finance/types';
import { getApiErrorMessage } from '@/lib/apiError';
import { formatAmount, parseAmount } from '@/lib/format';
import { FinanceSheetFooter, sheetBodyClass } from './FinanceSheet';
import type { RecurringDraft } from './FinanceRecurringForm';

const FORM_ID = 'finance-entry-form';
const subHeading = 'text-xs font-semibold tracking-widest uppercase text-muted-foreground';

interface Props {
    /** Eklemede başlangıç türü (panelde değiştirilebilir); düzenlemede kaydın türü (değişmez). */
    type: FinanceEntryType;
    /** null: yeni kayıt. */
    entry: FinanceEntry | null;
    /** Şubenin canlı kategorileri (her iki tür). */
    categories: FinanceCategory[];
    /** Yeni kayıtta önerilen tarih (YYYY-MM-DD). */
    defaultDate: string;
    onClose: () => void;
    onSaved: () => void;
    onDirtyChange: (dirty: boolean) => void;
    /** "Tekrarlayan kalem olarak ekleyin": panel tekrarlayan kalem formuna geçer, girilenler taşınır. */
    onSwitchToRecurring: (draft: RecurringDraft) => void;
}

interface FormState {
    type: FinanceEntryType;
    categoryId: string;
    amount: string;
    date: string;
    method: FinancePaymentMethod;
    description: string;
}

// Gider / gelir ekle-düzenle (sağ panel içeriği). Tür kategoriden gelir; düzenlemede tür değişmez ve yalnız aynı türün
// kategorileri seçilebilir. Kategorisi sonradan silinmiş kayıt düzenlenirken yeni bir kategori seçilmesi istenir.
export default function FinanceEntryForm({ type, entry, categories, defaultDate, onClose, onSaved, onDirtyChange, onSwitchToRecurring }: Props) {
    const categoryAlive = entry ? categories.some(c => c.type === entry.type && c.id === entry.categoryId) : false;
    const [initial] = useState<FormState>(() => entry
        ? {
            type: entry.type,
            categoryId: categoryAlive ? entry.categoryId : '',
            amount: formatAmount(entry.amount),
            date: entry.date,
            method: entry.paymentMethod,
            description: entry.description,
        }
        : { type, categoryId: '', amount: '', date: defaultDate, method: FinancePaymentMethod.Nakit, description: '' });

    const [form, setForm] = useState<FormState>(initial);
    const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({});
    const [saving, setSaving] = useState(false);
    const dirty = JSON.stringify(form) !== JSON.stringify(initial);
    const options = categories.filter(c => c.type === form.type);
    const typeLabel = financeTypeLabel(form.type);

    useEffect(() => { onDirtyChange(dirty); }, [dirty, onDirtyChange]);

    const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
        setForm(f => ({ ...f, [key]: value }));
        setErrors(e => ({ ...e, [key]: undefined }));
    };

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        const amount = parseAmount(form.amount);
        const next: Partial<Record<keyof FormState, string>> = {};
        if (!form.categoryId) next.categoryId = 'Kategori seçin.';
        if (amount === null || amount <= 0) next.amount = 'Sıfırdan büyük bir tutar girin.';
        else if (amount > FINANCE_MAX_AMOUNT) next.amount = 'Tutar çok büyük.';
        if (!form.date) next.date = 'Tarihi girin.';
        if (form.description.trim().length > FINANCE_DESCRIPTION_MAX) next.description = `En fazla ${FINANCE_DESCRIPTION_MAX} karakter.`;
        setErrors(next);
        if (Object.values(next).some(Boolean) || amount === null) return;

        setSaving(true);
        try {
            const input = { categoryId: form.categoryId, amount, date: form.date, paymentMethod: form.method, description: form.description.trim() };
            if (entry) {
                await financeService.updateEntry(entry.id, input);
                toast.success('Kayıt güncellendi.');
            } else {
                await financeService.createEntry(input);
                toast.success(`${typeLabel} eklendi.`);
            }
            onSaved();
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Kayıt kaydedilemedi.'));
        } finally {
            setSaving(false);
        }
    };

    const switchToRecurring = () => onSwitchToRecurring({
        type: form.type,
        categoryId: form.categoryId,
        amount: form.amount,
        method: form.method,
        description: form.description,
        date: form.date,
    });

    return (
        <>
            <ModalHeader
                title={entry ? `${typeLabel} kaydını düzenle` : `${typeLabel} ekle`}
                description={form.type === FinanceEntryType.Gelir
                    ? 'Satış dışı gelir (etkinlik, kira geliri…). Satışlar ödemelerden otomatik hesaplanır, buraya yazılmaz.'
                    : 'Kasaya hareket yazılmaz; yalnız Gelir & Gider raporunda görünür.'}
                onClose={onClose}
                closeDisabled={saving}
            />
            <form id={FORM_ID} onSubmit={submit} noValidate className={sheetBodyClass}>
                {!entry && (
                    <div className="flex flex-col gap-1.5">
                        <span className={subHeading}>Tür</span>
                        <SegmentedControl
                            label="Tür"
                            value={form.type}
                            onChange={t => { if (t !== form.type) setForm(f => ({ ...f, type: t, categoryId: '' })); }}
                            options={[
                                { value: FinanceEntryType.Gider, label: financeTypeLabel(FinanceEntryType.Gider) },
                                { value: FinanceEntryType.Gelir, label: financeTypeLabel(FinanceEntryType.Gelir) },
                            ]}
                        />
                    </div>
                )}

                <Field
                    label="Kategori"
                    error={errors.categoryId}
                    hint={entry && !categoryAlive ? `"${entry.categoryName}" kategorisi silinmiş; kaydetmek için yeni bir kategori seçin.` : undefined}
                >
                    <NativeSelect value={form.categoryId} onChange={e => update('categoryId', e.target.value)} autoFocus={!entry}>
                        <option value="" disabled>Kategori seçin</option>
                        {options.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </NativeSelect>
                </Field>

                <div className="grid grid-cols-2 gap-3">
                    <Field label="Tutar (₺)" error={errors.amount}>
                        <Input
                            type="text"
                            inputMode="decimal"
                            className="tabular-nums"
                            placeholder="0,00"
                            value={form.amount}
                            onChange={e => update('amount', e.target.value)}
                        />
                    </Field>
                    <Field label="Tarih" error={errors.date}>
                        <DateInput value={form.date} onChange={v => update('date', v)} className="w-full" />
                    </Field>
                </div>

                <div className="flex flex-col gap-1.5">
                    <span className={subHeading}>Ödeme şekli</span>
                    <SegmentedControl
                        label="Ödeme şekli"
                        value={form.method}
                        onChange={v => update('method', v)}
                        options={FINANCE_PAYMENT_METHODS.map(m => ({ value: m.value, label: m.label }))}
                    />
                </div>

                <Field
                    label="Açıklama (isteğe bağlı)"
                    error={errors.description}
                    hint={`${form.description.trim().length}/${FINANCE_DESCRIPTION_MAX}`}
                >
                    <Textarea
                        rows={3}
                        className="resize-y"
                        maxLength={FINANCE_DESCRIPTION_MAX}
                        placeholder={form.type === FinanceEntryType.Gelir ? 'Ör. Doğum günü organizasyonu' : 'Ör. Aralık kirası, fatura no…'}
                        value={form.description}
                        onChange={e => update('description', e.target.value)}
                    />
                </Field>

                {!entry && (
                    <p className="border-t border-border pt-4 text-label text-muted-foreground">
                        Her dönem tekrar eden bir {typeLabel.toLowerCase()} mi?{' '}
                        <Button variant="link" type="button" onClick={switchToRecurring} disabled={saving}>Tekrarlayan kalem olarak ekleyin</Button>
                        ; vadesinde kendiliğinden yazılır.
                    </p>
                )}
            </form>
            <FinanceSheetFooter
                onCancel={onClose}
                formId={FORM_ID}
                saving={saving}
                submitLabel={entry ? 'Kaydet' : `${typeLabel} ekle`}
            />
        </>
    );
}

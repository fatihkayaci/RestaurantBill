import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { SegmentedControl } from '@/components/ui/chip';
import { DateInput } from '@/components/ui/date-input';
import { Field } from '@/components/ui/field';
import { Input, NativeSelect } from '@/components/ui/input';
import { ModalHeader } from '@/components/ui/modal';
import { Switch } from '@/components/ui/switch';
import { financeService } from '@/features/finance/api/financeService';
import {
    FINANCE_DESCRIPTION_MAX, FINANCE_FREQUENCIES, FINANCE_MAX_AMOUNT, FINANCE_PAYMENT_METHODS, FinanceEntryType, FinancePaymentMethod,
    FinanceRecurrenceFrequency, MONTHS, WEEK_DAYS, financeTypeLabel, maxDayOfMonth, recurrenceText,
    type FinanceCategory, type FinanceRecurring,
} from '@/features/finance/types';
import { getApiErrorMessage } from '@/lib/apiError';
import { formatAmount, parseAmount } from '@/lib/format';
import { FinanceSheetFooter, sheetBodyClass } from './FinanceSheet';

const FORM_ID = 'finance-recurring-form';
const subHeading = 'text-xs font-semibold tracking-widest uppercase text-muted-foreground';

/** Gider/gelir formundan "Tekrarlayan kalem olarak ekleyin" ile taşınan değerler. */
export interface RecurringDraft {
    type: FinanceEntryType;
    categoryId: string;
    amount: string;
    method: FinancePaymentMethod;
    description: string;
    /** Kaydın tarihi (YYYY-MM-DD): başlangıç ve ayın günü buradan önerilir. */
    date: string;
}

interface Props {
    /** Eklemede başlangıç türü; düzenlemede kalemin türü (değişmez). */
    type: FinanceEntryType;
    /** null: yeni kalem. */
    recurring: FinanceRecurring | null;
    /** Yeni kalemde gider/gelir formundan taşınan değerler. */
    draft?: RecurringDraft | null;
    categories: FinanceCategory[];
    /** Bugün (YYYY-MM-DD): yeni kalemde başlangıç ve gün önerisi. */
    today: string;
    onClose: () => void;
    onSaved: () => void;
    onDirtyChange: (dirty: boolean) => void;
}

interface FormState {
    type: FinanceEntryType;
    categoryId: string;
    amount: string;
    isFixedAmount: boolean;
    method: FinancePaymentMethod;
    description: string;
    frequency: FinanceRecurrenceFrequency;
    weekDay: number;
    monthDay: number;
    month: number;
    startDate: string;
    endDate: string;
}

const MONTH_DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

function initialState(type: FinanceEntryType, recurring: FinanceRecurring | null, draft: RecurringDraft | null | undefined, today: string): FormState {
    if (recurring) {
        const [y, m, d] = recurring.startDate.split('-').map(Number);
        return {
            type: recurring.type,
            categoryId: recurring.categoryDeleted ? '' : recurring.categoryId,
            amount: formatAmount(recurring.amount),
            isFixedAmount: recurring.isFixedAmount,
            method: recurring.paymentMethod,
            description: recurring.description,
            frequency: recurring.frequency,
            weekDay: recurring.weekDay ?? new Date(y, m - 1, d).getDay(),
            monthDay: recurring.monthDay ?? d,
            month: recurring.month ?? m,
            startDate: recurring.startDate,
            endDate: recurring.endDate ?? '',
        };
    }
    // Yeni kalem: başlangıç ve gün, taşınan kaydın tarihinden (yoksa bugünden) önerilir.
    const start = draft?.date || today;
    const [y, m, d] = start.split('-').map(Number);
    return {
        type: draft?.type ?? type,
        categoryId: draft?.categoryId ?? '',
        amount: draft?.amount ?? '',
        isFixedAmount: true,
        method: draft?.method ?? FinancePaymentMethod.Havale,
        description: draft?.description.trim() ?? '',
        frequency: FinanceRecurrenceFrequency.Aylik,
        weekDay: new Date(y, m - 1, d).getDay(),
        monthDay: d,
        month: m,
        startDate: start,
        endDate: '',
    };
}

// Tekrarlayan gelir/gider ekle-düzenle (sağ panel içeriği). Sıklığa göre gün seçici değişir (haftalık: gün adı; aylık:
// ayın günü; yıllık: ay + gün). Düzenleme yalnız sonraki vadeleri etkiler; yazılmış kayıtlar değişmez.
export default function FinanceRecurringForm({ type, recurring, draft, categories, today, onClose, onSaved, onDirtyChange }: Props) {
    const [initial] = useState<FormState>(() => initialState(type, recurring, draft, today));
    const [form, setForm] = useState<FormState>(initial);
    const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({});
    const [saving, setSaving] = useState(false);
    // Taşınan değerler de kaybolmasın: taslakla açılan form baştan "değişmiş" sayılır.
    const dirty = !!draft || JSON.stringify(form) !== JSON.stringify(initial);
    const options = categories.filter(c => c.type === form.type);
    const yearlyMax = maxDayOfMonth(form.month);

    useEffect(() => { onDirtyChange(dirty); }, [dirty, onDirtyChange]);

    const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
        setForm(f => ({ ...f, [key]: value }));
        setErrors(e => ({ ...e, [key]: undefined }));
    };

    const rule = {
        frequency: form.frequency,
        weekDay: form.frequency === FinanceRecurrenceFrequency.Haftalik ? form.weekDay : null,
        monthDay: form.frequency === FinanceRecurrenceFrequency.Haftalik ? null : Math.min(form.monthDay, form.frequency === FinanceRecurrenceFrequency.Yillik ? yearlyMax : 31),
        month: form.frequency === FinanceRecurrenceFrequency.Yillik ? form.month : null,
    };

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        const amount = parseAmount(form.amount);
        const next: Partial<Record<keyof FormState, string>> = {};
        if (!form.categoryId) next.categoryId = 'Kategori seçin.';
        if (amount === null || amount <= 0) next.amount = 'Sıfırdan büyük bir tutar girin.';
        else if (amount > FINANCE_MAX_AMOUNT) next.amount = 'Tutar çok büyük.';
        if (!form.startDate) next.startDate = 'Başlangıç tarihini girin.';
        if (form.endDate && form.startDate && form.endDate < form.startDate) next.endDate = 'Bitiş başlangıçtan önce olamaz.';
        if (form.description.trim().length > FINANCE_DESCRIPTION_MAX) next.description = `En fazla ${FINANCE_DESCRIPTION_MAX} karakter.`;
        setErrors(next);
        if (Object.values(next).some(Boolean) || amount === null) return;

        setSaving(true);
        try {
            const input = {
                ...rule,
                categoryId: form.categoryId,
                amount,
                isFixedAmount: form.isFixedAmount,
                paymentMethod: form.method,
                description: form.description.trim(),
                startDate: form.startDate,
                endDate: form.endDate || null,
            };
            if (recurring) await financeService.updateRecurring(recurring.id, input);
            else await financeService.createRecurring(input);
            toast.success(recurring ? 'Tekrarlayan kalem güncellendi.' : 'Tekrarlayan kalem eklendi.');
            onSaved();
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Tekrarlayan kalem kaydedilemedi.'));
        } finally {
            setSaving(false);
        }
    };

    const backdated = !recurring && form.startDate && form.startDate < today;

    return (
        <>
            <ModalHeader
                title={recurring ? 'Tekrarlayan kalemi düzenle' : 'Tekrarlayan kalem ekle'}
                description={recurring
                    ? 'Değişiklik yalnız sonraki vadeleri etkiler; daha önce yazılmış kayıtlar değişmez.'
                    : 'Bir kez tanımlayın; her vadede kendiliğinden yazılsın ya da onayınıza düşsün.'}
                onClose={onClose}
                closeDisabled={saving}
            />
            <form id={FORM_ID} onSubmit={submit} noValidate className={sheetBodyClass}>
                {!recurring && (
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
                    hint={recurring?.categoryDeleted ? `"${recurring.categoryName}" kategorisi silinmiş; yeni bir kategori seçin.` : undefined}
                >
                    <NativeSelect value={form.categoryId} onChange={e => update('categoryId', e.target.value)} autoFocus={!recurring && !draft?.categoryId}>
                        <option value="" disabled>Kategori seçin</option>
                        {options.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </NativeSelect>
                </Field>

                <Field label="Ad / açıklama (isteğe bağlı)" error={errors.description}>
                    <Input
                        maxLength={FINANCE_DESCRIPTION_MAX}
                        placeholder={form.type === FinanceEntryType.Gelir ? 'Ör. Teras kira geliri' : 'Ör. Dükkan kirası, Elektrik'}
                        value={form.description}
                        onChange={e => update('description', e.target.value)}
                    />
                </Field>

                <Field
                    label={form.isFixedAmount ? 'Tutar (₺)' : 'Tahmini tutar (₺)'}
                    error={errors.amount}
                    hint={form.isFixedAmount ? undefined : 'Onay ekranına varsayılan olarak gelir.'}
                >
                    <Input
                        type="text"
                        inputMode="decimal"
                        className="tabular-nums"
                        placeholder="0,00"
                        value={form.amount}
                        onChange={e => update('amount', e.target.value)}
                    />
                </Field>

                <div className="flex flex-col gap-1.5">
                    <span className={subHeading}>Tutar sabit</span>
                    <Switch
                        checked={form.isFixedAmount}
                        onCheckedChange={v => update('isFixedAmount', v)}
                        buttonClassName="min-h-10 items-start text-left"
                        className="mt-0.5"
                        label={
                            <span className="text-body text-foreground">
                                {form.isFixedAmount ? 'Sabit' : 'Değişken'}
                                <span className="block text-label text-muted-foreground">
                                    {form.isFixedAmount
                                        ? 'Kira, maaş gibi: vadesinde bu tutarla kendiliğinden yazılır.'
                                        : 'Fatura gibi: vadesinde onayınıza düşer, gerçek tutarı siz yazarsınız.'}
                                </span>
                            </span>
                        }
                    />
                </div>

                <div className="flex flex-col gap-1.5">
                    <span className={subHeading}>Sıklık</span>
                    <SegmentedControl
                        label="Sıklık"
                        value={form.frequency}
                        onChange={v => update('frequency', v)}
                        options={FINANCE_FREQUENCIES}
                    />
                </div>

                {form.frequency === FinanceRecurrenceFrequency.Haftalik && (
                    <Field label="Haftanın günü">
                        <NativeSelect value={form.weekDay} onChange={e => update('weekDay', Number(e.target.value))}>
                            {WEEK_DAYS.map(wd => <option key={wd.value} value={wd.value}>{wd.label}</option>)}
                        </NativeSelect>
                    </Field>
                )}
                {form.frequency === FinanceRecurrenceFrequency.Aylik && (
                    <Field label="Ayın günü" hint={form.monthDay >= 29 ? 'Bu günü olmayan aylarda ayın son günü yazılır.' : undefined}>
                        <NativeSelect value={form.monthDay} onChange={e => update('monthDay', Number(e.target.value))}>
                            {MONTH_DAYS.map(n => <option key={n} value={n}>{n}</option>)}
                        </NativeSelect>
                    </Field>
                )}
                {form.frequency === FinanceRecurrenceFrequency.Yillik && (
                    <div className="grid grid-cols-2 gap-3">
                        <Field label="Ay">
                            <NativeSelect value={form.month} onChange={e => update('month', Number(e.target.value))}>
                                {MONTHS.map((name, i) => <option key={name} value={i + 1}>{name}</option>)}
                            </NativeSelect>
                        </Field>
                        <Field label="Gün" hint={form.month === 2 && Math.min(form.monthDay, yearlyMax) === 29 ? 'Artık olmayan yıllarda 28 Şubat.' : undefined}>
                            <NativeSelect value={Math.min(form.monthDay, yearlyMax)} onChange={e => update('monthDay', Number(e.target.value))}>
                                {MONTH_DAYS.filter(n => n <= yearlyMax).map(n => <option key={n} value={n}>{n}</option>)}
                            </NativeSelect>
                        </Field>
                    </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                    <Field label="Başlangıç" error={errors.startDate}>
                        <DateInput value={form.startDate} onChange={v => update('startDate', v)} className="w-full" />
                    </Field>
                    <Field
                        label="Bitiş (isteğe bağlı)"
                        error={errors.endDate}
                        hint={form.endDate ? undefined : 'Boş: süresiz.'}
                    >
                        <DateInput value={form.endDate} min={form.startDate || undefined} placeholder="Süresiz" onChange={v => update('endDate', v)} className="w-full" />
                    </Field>
                </div>
                {form.endDate && (
                    <Button variant="link" type="button" onClick={() => update('endDate', '')}>Bitiş tarihini kaldır</Button>
                )}

                <div className="flex flex-col gap-1.5">
                    <span className={subHeading}>Ödeme şekli</span>
                    <SegmentedControl
                        label="Ödeme şekli"
                        value={form.method}
                        onChange={v => update('method', v)}
                        options={FINANCE_PAYMENT_METHODS.map(pm => ({ value: pm.value, label: pm.label }))}
                    />
                </div>

                <p className="rounded-lg bg-muted px-3 py-2.5 text-label text-foreground" aria-live="polite">
                    <span className="font-semibold">Özet:</span> {recurrenceText(rule)}
                    {' · '}{form.isFixedAmount ? 'otomatik yazılır' : 'onayınıza düşer'}
                    {backdated && (
                        <span className="block text-muted-foreground">Başlangıç geçmişte: bugüne kadarki vadeler de üretilir (en fazla 12 ay geriye).</span>
                    )}
                </p>
            </form>
            <FinanceSheetFooter onCancel={onClose} formId={FORM_ID} saving={saving} submitLabel={recurring ? 'Kaydet' : 'Ekle'} />
        </>
    );
}

// Admin "Gelir & Gider": kategorili gider/gelir kayıtları ve dönem raporu. Satış geliri elle girilmez; sunucu dönemdeki
// ödemelerden hesaplar (Raporlar → Satış ile aynı kaynak). Kasaya hareket yazılmaz.

// Backend FinanceEntryType: Gider = 1, Gelir = 2.
export const FinanceEntryType = {
    Gider: 1,
    Gelir: 2,
} as const;
export type FinanceEntryType = typeof FinanceEntryType[keyof typeof FinanceEntryType];

// Backend FinancePaymentMethod: Nakit = 1, Kart = 2, Havale = 3, Diger = 4.
export const FinancePaymentMethod = {
    Nakit: 1,
    Kart: 2,
    Havale: 3,
    Diger: 4,
} as const;
export type FinancePaymentMethod = typeof FinancePaymentMethod[keyof typeof FinancePaymentMethod];

export const FINANCE_PAYMENT_METHODS: { value: FinancePaymentMethod; label: string }[] = [
    { value: FinancePaymentMethod.Nakit, label: 'Nakit' },
    { value: FinancePaymentMethod.Kart, label: 'Kart' },
    { value: FinancePaymentMethod.Havale, label: 'Havale / IBAN' },
    { value: FinancePaymentMethod.Diger, label: 'Diğer' },
];

export function financePaymentMethodLabel(method: FinancePaymentMethod): string {
    return FINANCE_PAYMENT_METHODS.find(m => m.value === method)?.label ?? 'Diğer';
}

export function financeTypeLabel(type: FinanceEntryType): string {
    return type === FinanceEntryType.Gelir ? 'Gelir' : 'Gider';
}

// Domain FinanceEntry / FinanceCategory sabitleriyle aynı.
export const FINANCE_DESCRIPTION_MAX = 500;
export const FINANCE_CATEGORY_NAME_MAX = 60;
export const FINANCE_MAX_AMOUNT = 100_000_000;

export interface FinanceCategory {
    id: string;
    type: FinanceEntryType;
    name: string;
    /** Bu kategorideki (silinmemiş) kayıt sayısı. */
    entryCount: number;
}

export interface FinanceEntry {
    id: string;
    branchId: string;
    branchName: string;
    type: FinanceEntryType;
    categoryId: string;
    categoryName: string;
    /** Kategori sonradan silindi; kayıt eski adıyla görünür. */
    categoryDeleted: boolean;
    amount: number;
    /** "YYYY-MM-DD": işlemin tarihi. */
    date: string;
    paymentMethod: FinancePaymentMethod;
    description: string;
    createdAt: string;
    createdByName: string;
    /** Tekrarlayan bir kalemden yazıldıysa o kalem ("Tekrarlayan" rozeti). */
    recurringId: string | null;
}

export interface FinanceEntryInput {
    categoryId: string;
    amount: number;
    date: string;
    paymentMethod: FinancePaymentMethod;
    description: string;
}

export interface FinanceEntryPage {
    items: FinanceEntry[];
    totalCount: number;
    pageNumber: number;
    pageSize: number;
    totalPages: number;
}

export interface FinanceEntryFilter {
    from: string;
    to: string;
    type?: FinanceEntryType;
    categoryId?: string;
    pageNumber: number;
    pageSize: number;
}

export interface FinanceCategoryTotal {
    categoryName: string;
    amount: number;
    count: number;
    percent: number;
}

export interface FinanceMethodTotal {
    method: FinancePaymentMethod;
    amount: number;
    count: number;
    percent: number;
}

export interface FinanceReport {
    from: string;
    to: string;
    /** Dönemdeki ödemelerin toplamı (Raporlar → Satış'taki ciro). */
    salesRevenue: number;
    otherIncome: number;
    totalIncome: number;
    totalExpense: number;
    net: number;
    expenseCount: number;
    incomeCount: number;
    expenseByCategory: FinanceCategoryTotal[];
    incomeByCategory: FinanceCategoryTotal[];
    expenseByPaymentMethod: FinanceMethodTotal[];
}

// ── Tekrarlayan kalemler ───────────────────────────────────────────────────────────────────────
// Sabit tutarlı (kira, maaş) kalem vadesinde otomatik kayda yazılır. Değişken tutarlı (elektrik, su) kalem vadesinde
// "bekleyen" olur; yönetici tutarı onaylayınca kayda dönüşür ya da "bu dönem yok" der. Bekleyen rapora girmez.

// Backend FinanceRecurrenceFrequency: Haftalik = 1, Aylik = 2, Yillik = 3.
export const FinanceRecurrenceFrequency = {
    Haftalik: 1,
    Aylik: 2,
    Yillik: 3,
} as const;
export type FinanceRecurrenceFrequency = typeof FinanceRecurrenceFrequency[keyof typeof FinanceRecurrenceFrequency];

export const FINANCE_FREQUENCIES: { value: FinanceRecurrenceFrequency; label: string }[] = [
    { value: FinanceRecurrenceFrequency.Haftalik, label: 'Haftalık' },
    { value: FinanceRecurrenceFrequency.Aylik, label: 'Aylık' },
    { value: FinanceRecurrenceFrequency.Yillik, label: 'Yıllık' },
];

/** .NET DayOfWeek: 0 = Pazar … 6 = Cumartesi. Liste Pazartesi'den başlar. */
export const WEEK_DAYS: { value: number; label: string }[] = [
    { value: 1, label: 'Pazartesi' },
    { value: 2, label: 'Salı' },
    { value: 3, label: 'Çarşamba' },
    { value: 4, label: 'Perşembe' },
    { value: 5, label: 'Cuma' },
    { value: 6, label: 'Cumartesi' },
    { value: 0, label: 'Pazar' },
];

export const MONTHS: string[] = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

/** Ayın en fazla gün sayısı (Şubat 29: artık olmayan yılda 28'ine düşer). */
export function maxDayOfMonth(month: number): number {
    return new Date(2024, month, 0).getDate();
}

// Sayıdan sonra gelen belirtme hâli eki, son okunan kelimeye göre: 1'i, 2'si, 3'ü, 6'sı, 9'u, 10'u, 20'si, 30'u…
const ONES_SUFFIX = ['', 'i', 'si', 'ü', 'ü', 'i', 'sı', 'si', 'i', 'u'];
const TENS_SUFFIX = ['', 'u', 'si', 'u'];
function accusative(n: number): string {
    const ones = n % 10;
    return `${n}'${ones !== 0 ? ONES_SUFFIX[ones] : TENS_SUFFIX[Math.floor(n / 10)] ?? 'ı'}`;
}

export interface FinanceRecurrenceRule {
    frequency: FinanceRecurrenceFrequency;
    weekDay: number | null;
    monthDay: number | null;
    month: number | null;
}

/** "Her Pazartesi", "Her ayın 5'i", "Her yıl 12 Mart". */
export function recurrenceText(rule: FinanceRecurrenceRule): string {
    switch (rule.frequency) {
        case FinanceRecurrenceFrequency.Haftalik:
            return `Her ${WEEK_DAYS.find(d => d.value === rule.weekDay)?.label ?? ''}`;
        case FinanceRecurrenceFrequency.Aylik:
            return rule.monthDay && rule.monthDay >= 29
                ? `Her ayın ${accusative(rule.monthDay)} (yoksa son günü)`
                : `Her ayın ${accusative(rule.monthDay ?? 1)}`;
        case FinanceRecurrenceFrequency.Yillik:
            return `Her yıl ${rule.monthDay} ${MONTHS[(rule.month ?? 1) - 1]}`;
        default:
            return '';
    }
}

export interface FinanceRecurring extends FinanceRecurrenceRule {
    id: string;
    branchId: string;
    branchName: string;
    type: FinanceEntryType;
    categoryId: string;
    categoryName: string;
    /** Kategori silindiyse üretim durur; kalem düzenlenip yeni kategori seçilmeli. */
    categoryDeleted: boolean;
    /** Sabitte yazılacak tutar; değişkende tahmini tutar. */
    amount: number;
    isFixedAmount: boolean;
    paymentMethod: FinancePaymentMethod;
    description: string;
    /** "YYYY-MM-DD" */
    startDate: string;
    endDate: string | null;
    isActive: boolean;
    /** Henüz işlenmemiş ilk vade; pasif ya da bitmişse null. */
    nextDueDate: string | null;
    pendingCount: number;
}

export interface FinanceRecurringInput extends FinanceRecurrenceRule {
    categoryId: string;
    amount: number;
    isFixedAmount: boolean;
    paymentMethod: FinancePaymentMethod;
    description: string;
    startDate: string;
    endDate: string | null;
}

export interface FinancePending {
    /** Vade kimliği: onay/atla bununla. */
    id: string;
    recurringId: string;
    branchId: string;
    branchName: string;
    type: FinanceEntryType;
    categoryId: string;
    categoryName: string;
    /** Kalemin kategorisi silindiyse onayda yeni kategori seçilmeli. */
    categoryDeleted: boolean;
    description: string;
    /** "YYYY-MM-DD" */
    dueDate: string;
    estimatedAmount: number;
    paymentMethod: FinancePaymentMethod;
}

export interface FinancePendingConfirm {
    amount: number;
    date: string;
    paymentMethod: FinancePaymentMethod;
    categoryId?: string;
}

/** Listede ve bekleyen şeridinde kalemin adı: açıklama varsa o, yoksa kategori adı. */
export function recurringLabel(item: { description: string; categoryName: string }): string {
    return item.description.trim() || item.categoryName;
}

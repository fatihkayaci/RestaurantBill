import { api } from '@/lib/axiosInstance';
import type {
    FinanceCategory, FinanceEntry, FinanceEntryFilter, FinanceEntryInput, FinanceEntryPage, FinanceEntryType, FinancePending,
    FinancePendingConfirm, FinanceRecurring, FinanceRecurringInput, FinanceReport,
} from '../types';

// "Gelir & Gider" (yalnız yönetim; şube kapsamında). Kayıtlar kasaya hareket yazmaz.
export const financeService = {
    getReport: async (from: string, to: string) => {
        const response = await api.get<FinanceReport>('/finance/report', { params: { from, to } });
        return response.data;
    },
    getEntries: async (filter: FinanceEntryFilter) => {
        const params: Record<string, string | number> = {
            from: filter.from,
            to: filter.to,
            pageNumber: filter.pageNumber,
            pageSize: filter.pageSize,
        };
        if (filter.type) params.type = filter.type;
        if (filter.categoryId) params.categoryId = filter.categoryId;
        const response = await api.get<FinanceEntryPage>('/finance/entries', { params });
        return response.data;
    },
    createEntry: async (input: FinanceEntryInput) => {
        const response = await api.post<FinanceEntry>('/finance/entries', input);
        return response.data;
    },
    updateEntry: async (id: string, input: FinanceEntryInput) => {
        const response = await api.put<FinanceEntry>(`/finance/entries/${id}`, input);
        return response.data;
    },
    removeEntry: async (id: string) => {
        await api.delete(`/finance/entries/${id}`);
    },
    /** İlk açılışta sunucu hazır kategorileri ekler. */
    getCategories: async () => {
        const response = await api.get<FinanceCategory[]>('/finance/categories');
        return response.data;
    },
    createCategory: async (type: FinanceEntryType, name: string) => {
        const response = await api.post<FinanceCategory>('/finance/categories', { type, name });
        return response.data;
    },
    renameCategory: async (id: string, name: string) => {
        const response = await api.put<FinanceCategory>(`/finance/categories/${id}`, { name });
        return response.data;
    },
    removeCategory: async (id: string) => {
        await api.delete(`/finance/categories/${id}`);
    },
    // ── Tekrarlayan kalemler ──
    getRecurring: async () => {
        const response = await api.get<FinanceRecurring[]>('/finance/recurring');
        return response.data;
    },
    /** Başlangıç bugün ya da geçmişteyse vadeler hemen üretilir (en fazla 12 ay geriye). */
    createRecurring: async (input: FinanceRecurringInput) => {
        const response = await api.post<FinanceRecurring>('/finance/recurring', input);
        return response.data;
    },
    /** Yalnız gelecek vadeleri etkiler. */
    updateRecurring: async (id: string, input: FinanceRecurringInput) => {
        const response = await api.put<FinanceRecurring>(`/finance/recurring/${id}`, input);
        return response.data;
    },
    setRecurringActive: async (id: string, isActive: boolean) => {
        const response = await api.put<FinanceRecurring>(`/finance/recurring/${id}/active`, { isActive });
        return response.data;
    },
    removeRecurring: async (id: string) => {
        await api.delete(`/finance/recurring/${id}`);
    },
    /** Sunucu önce bugüne kadarki vadeleri üretir (catch-up), sonra onay bekleyenleri döner. */
    getPending: async () => {
        const response = await api.get<FinancePending[]>('/finance/pending');
        return response.data;
    },
    confirmPending: async (id: string, input: FinancePendingConfirm) => {
        const response = await api.post<FinanceEntry>(`/finance/pending/${id}/confirm`, input);
        return response.data;
    },
    skipPending: async (id: string) => {
        await api.post(`/finance/pending/${id}/skip`);
    },
};

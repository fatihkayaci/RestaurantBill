import { ChevronLeft, ChevronRight, Repeat } from 'lucide-react';
import { RbPencil, RbReceipt, RbTrash } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { SegmentedControl } from '@/components/ui/chip';
import { EmptyState } from '@/components/ui/empty-state';
import { NativeSelect } from '@/components/ui/input';
import { QueryState } from '@/components/ui/query-state';
import { SkeletonCards } from '@/components/ui/skeleton';
import {
    FinanceEntryType, financePaymentMethodLabel, financeTypeLabel,
    type FinanceCategory, type FinanceEntry, type FinanceEntryPage, type FinanceReport,
} from '@/features/finance/types';
import { formatDate, formatPrice } from '@/lib/format';
import type { LoaderState } from '@/lib/useLoader';
import { cn } from '@/lib/utils';

const money = (value: number) => `${formatPrice(value)} ₺`;

export type TypeFilter = 'all' | 'expense' | 'income';

interface Props {
    entries: FinanceEntryPage | null;
    load: LoaderState;
    /** Dönem toplamı için (süzgece göre gider / diğer gelir). */
    report: FinanceReport | null;
    categories: FinanceCategory[];
    typeFilter: TypeFilter;
    categoryFilter: string;
    page: number;
    onTypeFilterChange: (value: TypeFilter) => void;
    onCategoryFilterChange: (value: string) => void;
    onPageChange: (page: number) => void;
    onAdd: () => void;
    onEdit: (entry: FinanceEntry) => void;
    onDelete: (entry: FinanceEntry) => void;
}

// "Kayıtlar" sekmesi: dönemin gider/gelir kayıtları; tür ve kategori süzgeci, düzenle/sil, "Tekrarlayan" rozeti, dönem toplamı.
export default function FinanceEntriesTab({
    entries, load, report, categories, typeFilter, categoryFilter, page,
    onTypeFilterChange, onCategoryFilterChange, onPageChange, onAdd, onEdit, onDelete,
}: Props) {
    const filterCategories = categories.filter(c =>
        typeFilter === 'all' || (typeFilter === 'expense' ? c.type === FinanceEntryType.Gider : c.type === FinanceEntryType.Gelir));

    // Dönem toplamı rapordan: kategori süzgecinde o kategorinin satırı (rapor kategorileri adla gruplar).
    const selected = categories.find(c => c.id === categoryFilter);
    const totals = report && (selected
        ? [{
            label: financeTypeLabel(selected.type),
            income: selected.type === FinanceEntryType.Gelir,
            amount: (selected.type === FinanceEntryType.Gelir ? report.incomeByCategory : report.expenseByCategory)
                .find(r => r.categoryName === selected.name)?.amount ?? 0,
        }]
        : [
            ...(typeFilter !== 'income' ? [{ label: 'Gider', income: false, amount: report.totalExpense }] : []),
            ...(typeFilter !== 'expense' ? [{ label: 'Diğer gelir', income: true, amount: report.otherIncome }] : []),
        ]);

    return (
        <Card padding="lg">
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                <SegmentedControl
                    label="Kayıt türü"
                    value={typeFilter}
                    onChange={onTypeFilterChange}
                    options={[{ value: 'all', label: 'Tümü' }, { value: 'expense', label: 'Gider' }, { value: 'income', label: 'Gelir' }]}
                />
                <NativeSelect
                    aria-label="Kategori"
                    size="sm"
                    wrapperClassName="w-full sm:w-auto sm:min-w-52"
                    value={categoryFilter}
                    onChange={e => onCategoryFilterChange(e.target.value)}
                >
                    <option value="">Tüm kategoriler</option>
                    {filterCategories.map(c => (
                        <option key={c.id} value={c.id}>{typeFilter === 'all' ? `${financeTypeLabel(c.type)} · ${c.name}` : c.name}</option>
                    ))}
                </NativeSelect>
            </div>

            <QueryState
                state={load}
                errorTitle="Kayıtlar yüklenemedi"
                isEmpty={!!entries && entries.items.length === 0}
                empty={
                    <EmptyState
                        bare
                        icon={RbReceipt}
                        title={typeFilter === 'all' && !categoryFilter ? 'Bu dönemde kayıt yok' : 'Süzgece uyan kayıt yok'}
                        description="Kira, maaş, fatura gibi giderleri ve satış dışı gelirleri buradan ekleyin."
                        action={{ label: 'Gider ekle', onClick: onAdd }}
                    />
                }
                loading={<SkeletonCards count={3} className="flex flex-col gap-2" cardClassName="h-16" />}
            >
                {() => entries && (
                    <div className="space-y-3">
                        <p className="flex flex-wrap items-baseline gap-x-4 gap-y-1 rounded-lg bg-muted/60 px-3 py-2 text-label text-muted-foreground" aria-live="polite">
                            <span>{entries.totalCount} kayıt</span>
                            {totals?.map(t => (
                                <span key={t.label}>
                                    {t.label}{' '}
                                    <span className={cn('font-semibold tabular-nums', t.income ? 'text-rb-green' : 'text-foreground')}>
                                        {t.income ? '+' : '−'}{money(t.amount)}
                                    </span>
                                </span>
                            ))}
                        </p>
                        <ul className="divide-y divide-border">
                            {entries.items.map(item => {
                                const income = item.type === FinanceEntryType.Gelir;
                                return (
                                    <li key={item.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3 sm:flex-nowrap">
                                        <time dateTime={item.date} className="w-24 shrink-0 text-label tabular-nums text-muted-foreground">{formatDate(item.date)}</time>
                                        <div className="min-w-0 flex-1 basis-48">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <Badge variant={income ? 'success' : 'neutral'}>{financeTypeLabel(item.type)}</Badge>
                                                <span className="text-body font-semibold text-foreground">{item.categoryName}</span>
                                                {item.categoryDeleted && <span className="text-label text-muted-foreground">(silinmiş kategori)</span>}
                                                {item.recurringId && (
                                                    <Badge variant="info"><Repeat aria-hidden="true" />Tekrarlayan</Badge>
                                                )}
                                            </div>
                                            <p className="truncate text-label text-muted-foreground">
                                                {financePaymentMethodLabel(item.paymentMethod)}
                                                {item.description && <> · {item.description}</>}
                                                {item.createdByName && <> · {item.createdByName}</>}
                                            </p>
                                        </div>
                                        <span className={cn('ml-auto shrink-0 text-body font-semibold tabular-nums', income ? 'text-rb-green' : 'text-foreground')}>
                                            {income ? '+' : '−'}{money(item.amount)}
                                        </span>
                                        <div className="flex shrink-0 items-center">
                                            <Button variant="ghost" size="icon" className="text-muted-foreground"
                                                aria-label={`${item.categoryName} kaydını düzenle`}
                                                onClick={() => onEdit(item)}>
                                                <RbPencil aria-hidden="true" />
                                            </Button>
                                            <Button variant="ghost" size="icon" className="text-muted-foreground hover:bg-rb-red-bg hover:text-rb-red"
                                                aria-label={`${item.categoryName} kaydını sil`}
                                                onClick={() => onDelete(item)}>
                                                <RbTrash aria-hidden="true" />
                                            </Button>
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                        {entries.totalPages > 1 && (
                            <nav aria-label="Sayfalar" className="flex items-center justify-between gap-2 border-t border-border pt-3">
                                <Button variant="secondary" onClick={() => onPageChange(page - 1)} disabled={page <= 1}>
                                    <ChevronLeft aria-hidden="true" />Önceki
                                </Button>
                                <span className="text-label tabular-nums text-muted-foreground">Sayfa {entries.pageNumber} / {entries.totalPages} · {entries.totalCount} kayıt</span>
                                <Button variant="secondary" onClick={() => onPageChange(page + 1)} disabled={page >= entries.totalPages}>
                                    Sonraki<ChevronRight aria-hidden="true" />
                                </Button>
                            </nav>
                        )}
                    </div>
                )}
            </QueryState>
        </Card>
    );
}

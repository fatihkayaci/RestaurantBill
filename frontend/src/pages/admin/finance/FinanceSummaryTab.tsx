import { Scale } from 'lucide-react';
import { RbExpense, RbIncome } from '@/components/icons';
import { Card, StatCard } from '@/components/ui/card';
import { QueryState } from '@/components/ui/query-state';
import { Skeleton, SkeletonCards } from '@/components/ui/skeleton';
import { financePaymentMethodLabel, type FinanceCategoryTotal, type FinanceReport } from '@/features/finance/types';
import { formatPrice } from '@/lib/format';
import type { LoaderState } from '@/lib/useLoader';
import { cn } from '@/lib/utils';

const money = (value: number) => `${formatPrice(value)} ₺`;

/** Basit yatay çubuklar: ad, tutar, pay. Grafik kütüphanesi gerekmez. */
function BarList({ rows, emptyText, tone }: { rows: { key: string; label: string; amount: number; percent: number; hint?: string }[]; emptyText: string; tone: 'expense' | 'income' }) {
    if (rows.length === 0) return <p className="text-label text-muted-foreground">{emptyText}</p>;
    const max = Math.max(...rows.map(r => r.amount));
    return (
        <ul className="space-y-3">
            {rows.map(r => (
                <li key={r.key} className="space-y-1">
                    <div className="flex items-baseline justify-between gap-3 text-body">
                        <span className="min-w-0 truncate text-foreground">{r.label}{r.hint && <span className="text-label text-muted-foreground"> · {r.hint}</span>}</span>
                        <span className="shrink-0 tabular-nums text-foreground">
                            {money(r.amount)}<span className="ml-1.5 text-label text-muted-foreground">%{r.percent.toLocaleString('tr-TR')}</span>
                        </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                        <div
                            className={cn('h-full rounded-full', tone === 'expense' ? 'bg-rb-red/70' : 'bg-rb-green/70')}
                            style={{ width: `${max > 0 ? Math.max(2, (r.amount / max) * 100) : 0}%` }}
                        />
                    </div>
                </li>
            ))}
        </ul>
    );
}

const categoryRows = (rows: FinanceCategoryTotal[]) =>
    rows.map(r => ({ key: r.categoryName, label: r.categoryName, amount: r.amount, percent: r.percent, hint: `${r.count} kayıt` }));

interface Props {
    report: FinanceReport | null;
    load: LoaderState;
}

// "Özet" sekmesi: toplam gelir / gider / net kartları, kategoriye ve ödeme şekline göre gider, diğer gelirler.
export default function FinanceSummaryTab({ report, load }: Props) {
    return (
        <QueryState
            state={load}
            errorTitle="Rapor yüklenemedi"
            loading={
                <div role="status" aria-label="Yükleniyor" className="space-y-5">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        {[0, 1, 2].map(i => <Skeleton key={i} className="h-28 rounded-xl" />)}
                    </div>
                    <SkeletonCards count={2} className="grid grid-cols-1 gap-4 lg:grid-cols-2" cardClassName="h-56" />
                </div>
            }
        >
            {() => report && (
                <div className="space-y-5">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <StatCard
                            label="Toplam gelir"
                            value={money(report.totalIncome)}
                            hint={`Satış ${money(report.salesRevenue)} + diğer ${money(report.otherIncome)}`}
                            icon={RbIncome}
                            tone="success"
                        />
                        <StatCard label="Toplam gider" value={money(report.totalExpense)} hint={`${report.expenseCount} kayıt`} icon={RbExpense} tone="danger" />
                        <StatCard
                            label="Net"
                            value={<span className={report.net < 0 ? 'text-rb-red' : undefined}>{report.net < 0 ? '−' : ''}{money(Math.abs(report.net))}</span>}
                            hint={report.net < 0 ? 'gider gelirden fazla · ürün maliyeti hariç' : 'gelir − gider · ürün maliyeti hariç'}
                            icon={Scale}
                            tone={report.net < 0 ? 'danger' : 'success'}
                        />
                    </div>

                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                        <Card padding="lg">
                            <h2 className="text-title font-semibold text-foreground">Kategoriye göre gider</h2>
                            <BarList rows={categoryRows(report.expenseByCategory)} emptyText="Bu dönemde gider kaydı yok." tone="expense" />
                        </Card>
                        <Card padding="lg">
                            <h2 className="text-title font-semibold text-foreground">Ödeme şekline göre gider</h2>
                            <BarList
                                rows={report.expenseByPaymentMethod.map(m => ({
                                    key: String(m.method), label: financePaymentMethodLabel(m.method), amount: m.amount, percent: m.percent, hint: `${m.count} kayıt`,
                                }))}
                                emptyText="Bu dönemde gider kaydı yok."
                                tone="expense"
                            />
                            <div className="space-y-3 border-t border-border pt-4">
                                <h3 className="text-body font-semibold text-foreground">Diğer gelirler</h3>
                                <BarList rows={categoryRows(report.incomeByCategory)} emptyText="Bu dönemde satış dışı gelir kaydı yok." tone="income" />
                            </div>
                        </Card>
                    </div>
                    <p className="text-label text-muted-foreground">
                        Satış geliri, Raporlar → Satış'taki ciroyla aynıdır (indirim ve ikram düşülmüş ödemeler). Ürün maliyeti bu rapora dahil değildir.
                    </p>
                </div>
            )}
        </QueryState>
    );
}

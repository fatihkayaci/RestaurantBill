import { useMemo, useState } from 'react';
import { chartTooltipProps } from '@/lib/chartTheme';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts';
import type { ProductReport } from '@/features/reports/types';
import { formatCurrency } from '@/lib/format';
import { cn } from '@/lib/utils';
import { SegmentedControl } from '@/components/ui/chip';
import { EmptyNote, EmptyRow, ReportSection, tdClass, thClass, trClass } from '../components/ReportSection';

interface Props {
    data: ProductReport;
}

type SortBy = 'sold' | 'revenue';

const SORT_OPTIONS: { value: SortBy; label: string }[] = [
    { value: 'revenue', label: 'Ciro' },
    { value: 'sold', label: 'Adet' },
];

const CATEGORY_COLORS = ['var(--rb-gold)', 'var(--rb-green)', 'var(--color-rb-info)', 'var(--rb-orange)', 'var(--rb-purple)', 'var(--rb-red)'];

export default function ProductsTab({ data }: Props) {
    const [sortBy, setSortBy] = useState<SortBy>('revenue');

    const sortedProducts = useMemo(
        () => [...data.products].sort((a, b) => sortBy === 'sold' ? b.sold - a.sold : b.revenue - a.revenue),
        [data, sortBy],
    );

    return (
        <div className="space-y-4">
            <div className="grid gap-4 lg:grid-cols-3">
                <ReportSection
                    className="lg:col-span-2"
                    title="En çok satan ürünler"
                    flush
                    actions={<SegmentedControl label="Sıralama" size="sm" value={sortBy} onChange={setSortBy} options={SORT_OPTIONS} />}
                >
                    <div className="overflow-x-auto">
                        <table className="w-full text-body tabular-nums">
                            <thead>
                                <tr className="border-b border-border">
                                    <th className={thClass}>Ürün</th>
                                    <th className={thClass}>Kategori</th>
                                    <th className={cn(thClass, 'text-right')}>Adet</th>
                                    <th className={cn(thClass, 'text-right')}>Ciro</th>
                                    <th className={cn(thClass, 'text-right')}>Ort. birim</th>
                                </tr>
                            </thead>
                            <tbody>
                                {sortedProducts.length === 0 ? (
                                    <EmptyRow colSpan={5}>Bu aralıkta satış yok.</EmptyRow>
                                ) : sortedProducts.map(p => (
                                    <tr key={p.productId} className={trClass}>
                                        <td className={cn(tdClass, 'font-medium whitespace-nowrap text-foreground')}>{p.productName}</td>
                                        <td className={cn(tdClass, 'whitespace-nowrap text-muted-foreground')}>{p.categoryName}</td>
                                        <td className={cn(tdClass, 'text-right text-foreground')}>{p.sold}</td>
                                        <td className={cn(tdClass, 'text-right whitespace-nowrap text-foreground')}>{formatCurrency(p.revenue)}</td>
                                        <td className={cn(tdClass, 'text-right whitespace-nowrap text-muted-foreground')}>{formatCurrency(p.avgUnitPrice, 2)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </ReportSection>

                <ReportSection title="Kategori kırılımı">
                    {data.categoryBreakdown.length === 0 ? (
                        <EmptyNote className="h-56">Bu aralıkta satış yok.</EmptyNote>
                    ) : (
                        <>
                            <ResponsiveContainer width="100%" height={180}>
                                <PieChart>
                                    <Pie data={data.categoryBreakdown} dataKey="revenue" nameKey="categoryName" innerRadius={50} outerRadius={72} paddingAngle={2}>
                                        {data.categoryBreakdown.map((c, i) => <Cell key={c.categoryId} fill={CATEGORY_COLORS[i % CATEGORY_COLORS.length]} />)}
                                    </Pie>
                                    <Tooltip {...chartTooltipProps} formatter={(value) => formatCurrency(Number(value))} />
                                </PieChart>
                            </ResponsiveContainer>
                            <div className="mt-2 space-y-2.5">
                                {data.categoryBreakdown.map((c, i) => (
                                    <div key={c.categoryId} className="flex items-center justify-between text-body">
                                        <div className="flex min-w-0 items-center gap-2">
                                            <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: CATEGORY_COLORS[i % CATEGORY_COLORS.length] }} aria-hidden="true" />
                                            <span className="truncate text-foreground">{c.categoryName}</span>
                                        </div>
                                        <div className="shrink-0 text-right tabular-nums">
                                            <p className="font-medium text-foreground">{formatCurrency(c.revenue)}</p>
                                            <p className="text-xs text-muted-foreground">%{c.percent}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </>
                    )}
                </ReportSection>
            </div>

            <ReportSection title={`Hiç satmayan aktif ürünler (${data.neverSoldProducts.length})`} flush>
                {data.neverSoldProducts.length === 0 ? (
                    <p className="px-5 py-8 text-center text-body text-muted-foreground">Bu aralıkta satmayan aktif ürün yok.</p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-body tabular-nums">
                            <thead>
                                <tr className="border-b border-border">
                                    <th className={thClass}>Ürün</th>
                                    <th className={thClass}>Kategori</th>
                                    <th className={cn(thClass, 'text-right')}>Fiyat</th>
                                </tr>
                            </thead>
                            <tbody>
                                {data.neverSoldProducts.map(p => (
                                    <tr key={p.productId} className={trClass}>
                                        <td className={cn(tdClass, 'font-medium whitespace-nowrap text-foreground')}>{p.productName}</td>
                                        <td className={cn(tdClass, 'whitespace-nowrap text-muted-foreground')}>{p.categoryName}</td>
                                        <td className={cn(tdClass, 'text-right whitespace-nowrap text-foreground')}>{formatCurrency(p.price, 2)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </ReportSection>
        </div>
    );
}

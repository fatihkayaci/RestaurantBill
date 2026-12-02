import { useMemo, useState } from 'react';
import { chartTooltipProps } from '@/lib/chartTheme';
import { TrendingUp, ShoppingCart, ShoppingBag, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { cn } from '@/lib/utils';
import type { SalesReport } from '@/features/reports/types';
import { formatPercentChange, formatCurrency } from '@/lib/format';
import { StatCard } from '@/components/ui/card';
import { EmptyNote, ReportSection, tdClass, thClass, trClass } from '../components/ReportSection';

interface Props {
    data: SalesReport;
    isSingleDay: boolean;
    role: 'admin' | 'owner';
    showBranchComparison: boolean;
}

// Grafik renkleri: tek seri altın (marka); çok seri/kategori için ayırt edilebilir rol renkleri.
const PRIMARY_SERIES = 'var(--rb-gold)';
const BRANCH_LINE_COLORS = ['var(--rb-orange)', 'var(--color-rb-info)', 'var(--rb-green)', 'var(--rb-purple)', 'var(--rb-gold)', 'var(--rb-red)'];

const PAYMENT_COLOR: Record<number, string> = { 1: 'var(--color-rb-info)', 2: 'var(--rb-green)', 3: 'var(--rb-gold)', 4: 'var(--rb-purple)' };
const PAYMENT_LABEL: Record<number, string> = { 1: 'Kart', 2: 'Nakit', 3: 'QR / Mobil', 4: 'IBAN / Havale' };

const DOW_LABELS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];

function ChangeCaption({ value, caption }: { value: number | null; caption?: string }) {
    if (value === null) {
        return <p className="mt-1 text-xs text-muted-foreground">Önceki dönemde veri yok</p>;
    }
    const positive = value >= 0;
    return (
        <p className={cn('mt-1 flex items-center gap-1 text-xs tabular-nums', positive ? 'text-rb-green' : 'text-rb-red')}>
            {positive ? <ArrowUpRight className="size-3" aria-hidden="true" /> : <ArrowDownRight className="size-3" aria-hidden="true" />}
            {formatPercentChange(value)}
            {caption && <span className="text-muted-foreground">{caption}</span>}
        </p>
    );
}

const TREND_DAY = new Intl.DateTimeFormat('tr-TR', { day: '2-digit', month: 'short' });

function formatTrendLabel(label: string, isSingleDay: boolean): string {
    if (isSingleDay) return `${label}:00`;
    const date = new Date(`${label}T00:00:00`);
    if (Number.isNaN(date.getTime())) return label;
    // Grafik ekseni için kısa biçim ("02 Ara"); lib/format'ta karşılığı yok.
    return TREND_DAY.format(date);
}

export default function SalesTab({ data, isSingleDay, showBranchComparison }: Props) {
    const [hiddenSeries, setHiddenSeries] = useState<Set<string>>(new Set());

    const branchSeries = useMemo(() => {
        if (!showBranchComparison) return [];
        return [
            { key: 'total', label: 'Tümü', color: 'var(--foreground)' },
            ...data.branchComparison.map((b, i) => ({ key: b.branchId, label: b.branchName, color: BRANCH_LINE_COLORS[i % BRANCH_LINE_COLORS.length] })),
        ];
    }, [data, showBranchComparison]);

    const chartData = useMemo(() => data.trend.map(point => ({
        label: formatTrendLabel(point.label, isSingleDay),
        total: point.total,
        ...point.byBranch,
    })), [data, isSingleDay]);

    // Veri yoksa boş eksen yerine açık bir mesaj; Ödeme Yöntemleri kartıyla aynı dil.
    const chartHasData = chartData.some(d => Object.entries(d).some(([k, v]) => k !== 'label' && typeof v === 'number' && v > 0));
    const heatmapHasData = data.heatmap.some(p => p.amount > 0);
    const heatmapMax = useMemo(() => Math.max(1, ...data.heatmap.map(p => p.amount)), [data]);
    const heatmapByCell = useMemo(() => {
        const map = new Map<string, { amount: number; count: number }>();
        for (const p of data.heatmap) map.set(`${p.dayOfWeek}-${p.hour}`, { amount: p.amount, count: p.count });
        return map;
    }, [data]);

    const toggleSeries = (key: string) => {
        setHiddenSeries(prev => {
            const next = new Set(prev);
            if (next.has(key)) next.delete(key); else next.add(key);
            return next;
        });
    };

    const paymentTotal = data.paymentMethods.reduce((sum, p) => sum + p.amount, 0);
    const deliveryOrderRevenue = data.deliveryOrderRevenue ?? 0;
    const pickupOrderRevenue = data.pickupOrderRevenue ?? 0;

    return (
        <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard
                    className="sm:col-span-2"
                    label="Ciro (KDV dahil)"
                    value={formatCurrency(data.totalRevenue, 2)}
                    icon={TrendingUp}
                    tone="success"
                    hint={
                        <span className="mt-1 flex flex-col gap-1 border-t border-dashed border-border pt-3 text-body">
                            <span className="flex flex-wrap gap-x-4">
                                <span>Matrah <span className="font-medium text-foreground tabular-nums">{formatCurrency(data.totalMatrah, 2)}</span></span>
                                <span>KDV <span className="font-medium text-foreground tabular-nums">{formatCurrency(data.totalTax, 2)}</span></span>
                            </span>
                            {data.deliveryFeeRevenue > 0 && (
                                <span>Teslimat ücreti dahil <span className="font-medium text-foreground tabular-nums">{formatCurrency(data.deliveryFeeRevenue, 2)}</span></span>
                            )}
                            {(deliveryOrderRevenue > 0 || pickupOrderRevenue > 0) && (
                                <span className="flex flex-wrap gap-x-4">
                                    <span>Paket (adrese teslim) <span className="font-medium text-foreground tabular-nums">{formatCurrency(deliveryOrderRevenue, 2)}</span></span>
                                    <span>Gel al <span className="font-medium text-foreground tabular-nums">{formatCurrency(pickupOrderRevenue, 2)}</span></span>
                                </span>
                            )}
                        </span>
                    }
                />
                <StatCard label="İşlem sayısı" value={data.transactionCount.toLocaleString('tr-TR')} icon={ShoppingCart} />
                <StatCard label="Ort. sepet" value={formatCurrency(data.avgBasket, 2)} icon={ShoppingBag} tone="brand" />
            </div>

            <div className="grid gap-4 lg:grid-cols-3">
                <ReportSection className="lg:col-span-2" title={isSingleDay ? 'Saatlik ciro' : 'Günlük ciro'}>
                    {!chartHasData ? (
                        <EmptyNote className="h-64">Bu aralıkta satış yok.</EmptyNote>
                    ) : (
                        <ResponsiveContainer width="100%" height={260}>
                            {isSingleDay ? (
                                <BarChart data={chartData} margin={{ top: 4, right: 8, left: 0, bottom: 4 }}>
                                    <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                                    <XAxis dataKey="label" tick={{ fontSize: 12 }} interval={1} />
                                    <YAxis tick={{ fontSize: 12 }} tickFormatter={v => `${(v / 1000).toFixed(0)}k ₺`} />
                                    <Tooltip {...chartTooltipProps} formatter={(value) => formatCurrency(Number(value))} />
                                    <Bar dataKey="total" fill={PRIMARY_SERIES} radius={[3, 3, 0, 0]} />
                                </BarChart>
                            ) : (
                                <LineChart data={chartData} margin={{ top: 4, right: 8, left: 0, bottom: 4 }}>
                                    <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                                    <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                                    <YAxis tick={{ fontSize: 12 }} tickFormatter={v => `${(v / 1000).toFixed(0)}k ₺`} />
                                    <Tooltip {...chartTooltipProps} formatter={(value) => formatCurrency(Number(value))} />
                                    {(showBranchComparison ? branchSeries : [{ key: 'total', label: 'Toplam', color: PRIMARY_SERIES }])
                                        .filter(s => !hiddenSeries.has(s.key))
                                        .map(s => (
                                            <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={s.key === 'total' ? 2.5 : 2} dot={false} />
                                        ))}
                                </LineChart>
                            )}
                        </ResponsiveContainer>
                    )}
                    {showBranchComparison && !isSingleDay && (
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                            {branchSeries.map(series => (
                                <button
                                    key={series.key}
                                    type="button"
                                    aria-pressed={!hiddenSeries.has(series.key)}
                                    onClick={() => toggleSeries(series.key)}
                                    className={cn(
                                        'flex h-8 items-center gap-1.5 rounded-lg px-2 text-label font-medium transition-opacity outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50',
                                        hiddenSeries.has(series.key) ? 'opacity-40' : 'opacity-100',
                                    )}
                                >
                                    <span className="size-2 rounded-full" style={{ backgroundColor: series.color }} aria-hidden="true" />
                                    {series.label}
                                </button>
                            ))}
                        </div>
                    )}
                </ReportSection>

                <ReportSection title="Ödeme yöntemleri">
                    {data.paymentMethods.length === 0 ? (
                        <EmptyNote className="h-56">Bu aralıkta ödeme verisi yok.</EmptyNote>
                    ) : (
                        <>
                            <div className="relative">
                                <ResponsiveContainer width="100%" height={180}>
                                    <PieChart>
                                        <Pie data={data.paymentMethods} dataKey="amount" nameKey="method" innerRadius={50} outerRadius={72} paddingAngle={2}>
                                            {data.paymentMethods.map(p => <Cell key={p.method} fill={PAYMENT_COLOR[p.method]} />)}
                                        </Pie>
                                        <Tooltip {...chartTooltipProps} formatter={(value) => formatCurrency(Number(value))} />
                                    </PieChart>
                                </ResponsiveContainer>
                                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                                    <p className="text-body font-bold text-foreground tabular-nums">{formatCurrency(paymentTotal)}</p>
                                    <p className="text-xs text-muted-foreground">Toplam</p>
                                </div>
                            </div>
                            <div className="mt-4 space-y-2.5">
                                {data.paymentMethods.map(p => (
                                    <div key={p.method} className="flex items-center justify-between text-body">
                                        <div className="flex items-center gap-2">
                                            <span className="size-2.5 rounded-full" style={{ backgroundColor: PAYMENT_COLOR[p.method] }} aria-hidden="true" />
                                            <span className="text-foreground">{PAYMENT_LABEL[p.method]}</span>
                                        </div>
                                        <div className="text-right tabular-nums">
                                            <p className="font-medium text-foreground">{formatCurrency(p.amount)}</p>
                                            <p className="text-xs text-muted-foreground">%{p.percent}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </>
                    )}
                </ReportSection>
            </div>

            <ReportSection title="Saatlik yoğunluk">
                {!heatmapHasData && <p className="-mt-1 mb-3 text-body text-muted-foreground">Bu aralıkta işlem yok.</p>}
                <div className={cn('overflow-x-auto', !heatmapHasData && 'opacity-50')}>
                    <div className="min-w-[640px]">
                        <div className="grid grid-cols-[32px_repeat(24,1fr)] gap-0.5">
                            <div />
                            {Array.from({ length: 24 }, (_, h) => (
                                <div key={h} className="text-center text-xs text-muted-foreground tabular-nums">{h % 3 === 0 ? h : ''}</div>
                            ))}
                            {DOW_LABELS.map((label, dow) => (
                                <div key={dow} className="contents">
                                    <div className="flex items-center text-xs text-muted-foreground">{label}</div>
                                    {Array.from({ length: 24 }, (_, hour) => {
                                        const cell = heatmapByCell.get(`${dow}-${hour}`);
                                        const intensity = cell ? Math.max(0.08, cell.amount / heatmapMax) : 0;
                                        return (
                                            <div
                                                key={hour}
                                                title={cell ? `${label} ${hour}:00 · ${formatCurrency(cell.amount)} · ${cell.count} işlem` : `${label} ${hour}:00 · veri yok`}
                                                className="aspect-square rounded-sm"
                                                style={{ backgroundColor: cell ? `color-mix(in srgb, ${PRIMARY_SERIES} ${Math.round(intensity * 100)}%, transparent)` : 'var(--muted)' }}
                                            />
                                        );
                                    })}
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </ReportSection>

            {showBranchComparison && (
                <ReportSection title="Şube karşılaştırması" flush>
                    <div className="overflow-x-auto">
                        <table className="w-full text-body">
                            <thead>
                                <tr className="border-b border-border">
                                    <th className={thClass}>Şube</th>
                                    <th className={thClass}>Ciro</th>
                                    <th className={thClass}>İşlem</th>
                                    <th className={thClass}>Ort. sepet</th>
                                </tr>
                            </thead>
                            <tbody>
                                {data.branchComparison.map(row => (
                                    <tr key={row.branchId} className={trClass}>
                                        <td className={cn(tdClass, 'font-medium whitespace-nowrap text-foreground')}>{row.branchName}</td>
                                        <td className={tdClass}>
                                            <p className="font-medium whitespace-nowrap text-foreground tabular-nums">{formatCurrency(row.revenue)}</p>
                                            <ChangeCaption value={row.revenueChangePercent} />
                                        </td>
                                        <td className={cn(tdClass, 'text-foreground tabular-nums')}>{row.transactionCount}</td>
                                        <td className={cn(tdClass, 'whitespace-nowrap text-foreground tabular-nums')}>{formatCurrency(row.avgBasket, 2)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </ReportSection>
            )}
        </div>
    );
}

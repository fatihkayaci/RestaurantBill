import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import {
    TrendingUp, ShoppingCart, ShoppingBag, Building2, RefreshCw,
    ArrowUpRight, ArrowDownRight, ArrowRight, Table2,
} from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { cn } from '@/lib/utils';
import { chartTooltipProps } from '@/lib/chartTheme';
import { statsService } from '@/features/stats/api/statsService';
import type { BranchOperationalStatus, OwnerDashboardStats } from '@/features/stats/types';
import { auditLogService } from '@/features/auditLogs/api/auditLogService';
import type { AuditLog } from '@/features/auditLogs/types';
import { SEVERITY_LABELS, SEVERITY_STYLE } from '@/features/auditLogs/constants';
import { formatPercentChange, formatCurrency, formatDateLong, formatTime } from '@/lib/format';
import { InlineError, PageError } from '@/components/ui/page-state';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, StatCard } from '@/components/ui/card';
import { SegmentedControl } from '@/components/ui/chip';
import { Field } from '@/components/ui/field';
import { Skeleton, SkeletonCards } from '@/components/ui/skeleton';
import { DateInput } from '@/pages/reports/components/DateInput';
import { EmptyNote, EmptyRow, ReportSection, tdClass, thClass, trClass } from '@/pages/reports/components/ReportSection';
import { SiteBeautifyCard } from '@/pages/admin/site/SiteBeautifyPanel';
import SortableGrid from '@/components/dashboard/SortableGrid';
import DashboardEditBar from '@/components/dashboard/DashboardEditBar';
import { mergeOrder, sameOrder } from '@/components/dashboard/layoutOrder';

// Şirket Genel Bakış kart kataloğu. Kimlikler backend'deki OwnerDashboardWidgets.All ile aynı olmalı; sıra varsayılandır.
// span: mobilde 2, masaüstünde (lg) 12 sütunlu ızgarada kartın kapladığı alan.
const OWNER_WIDGETS = {
    revenue: { title: 'Bugünkü Ciro', span: 'col-span-1 lg:col-span-3' },
    orders: { title: 'Bugünkü Sipariş', span: 'col-span-1 lg:col-span-3' },
    avgBasket: { title: 'Ortalama Sepet', span: 'col-span-1 lg:col-span-3' },
    branches: { title: 'Aktif Şube Sayısı', span: 'col-span-1 lg:col-span-3' },
    trend: { title: 'Ciro Trendi', span: 'col-span-2 lg:col-span-8' },
    payments: { title: 'Ödeme Yöntemleri', span: 'col-span-2 lg:col-span-4' },
    branchPerformance: { title: 'Şube Performansı', span: 'col-span-2 lg:col-span-8 lg:row-span-2' },
    liveStatus: { title: 'Şube Canlı Durumu', span: 'col-span-2 lg:col-span-4' },
    auditLogs: { title: 'Son Denetim Kayıtları', span: 'col-span-2 lg:col-span-4' },
} as const satisfies Record<string, { title: string; span: string }>;
type OwnerWidgetId = keyof typeof OWNER_WIDGETS;
const DEFAULT_ORDER = Object.keys(OWNER_WIDGETS) as OwnerWidgetId[];

const minutesAgoLabel = (iso: string) => {
    const minutes = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
    return minutes < 60 ? `${minutes} dakika önce` : `${Math.round(minutes / 60)} saat önce`;
};

const STATUS_LABEL: Record<BranchOperationalStatus, string> = {
    open: 'Açık', closed: 'Kapalı', expired: 'Süresi Doldu',
};
const STATUS_BADGE: Record<BranchOperationalStatus, 'success' | 'neutral' | 'danger'> = {
    open: 'success',
    closed: 'neutral',
    expired: 'danger',
};

const BRANCH_LINE_COLORS = ['var(--rb-orange)', 'var(--color-rb-info)', 'var(--rb-green)', 'var(--rb-purple)', 'var(--rb-gold)', 'var(--rb-red)'];

const PAYMENT_METHOD = { Kart: 1, Nakit: 2, Qr: 3, Iban: 4 } as const;
const PAYMENT_COLOR: Record<number, string> = {
    [PAYMENT_METHOD.Kart]: 'var(--color-rb-info)',
    [PAYMENT_METHOD.Nakit]: 'var(--rb-green)',
    [PAYMENT_METHOD.Qr]: 'var(--rb-gold)',
    [PAYMENT_METHOD.Iban]: 'var(--rb-purple)',
};
const PAYMENT_LABEL: Record<number, string> = {
    [PAYMENT_METHOD.Kart]: 'Kart',
    [PAYMENT_METHOD.Nakit]: 'Nakit',
    [PAYMENT_METHOD.Qr]: 'QR / Mobil',
    [PAYMENT_METHOD.Iban]: 'IBAN / Havale',
};

const getTodayIso = () => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

const TREND_DAY = new Intl.DateTimeFormat('tr-TR', { day: '2-digit', month: 'short' });

// Değişim satırı: span (StatCard'ın alt notunun ve tablo hücresinin içinde).
function ChangeCaption({ value, caption }: { value: number | null; caption?: string }) {
    if (value === null) {
        return <span className="mt-1 block text-xs text-muted-foreground">Önceki dönemde veri yok</span>;
    }
    const positive = value >= 0;
    return (
        <span className={cn('mt-1 flex items-center gap-1 text-xs tabular-nums', positive ? 'text-rb-green' : 'text-rb-red')}>
            {positive ? <ArrowUpRight className="size-3" aria-hidden="true" /> : <ArrowDownRight className="size-3" aria-hidden="true" />}
            {formatPercentChange(value)}
            {caption && <span className="text-muted-foreground">{caption}</span>}
        </span>
    );
}

const footerLink = 'flex h-11 w-full items-center justify-center gap-1.5 border-t border-border text-body font-medium text-rb-gold transition-colors outline-none hover:bg-muted/40 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset';

export default function DashboardPage() {
    const navigate = useNavigate();
    const [range, setRange] = useState<7 | 30 | 90>(7);
    const [hiddenSeries, setHiddenSeries] = useState<Set<string>>(new Set());
    const [loading, setLoading] = useState(true);
    const [loadFailed, setLoadFailed] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [selectedDate, setSelectedDate] = useState(getTodayIso);
    const [dashboard, setDashboard] = useState<OwnerDashboardStats | null>(null);
    const [recentAuditLogs, setRecentAuditLogs] = useState<AuditLog[]>([]);
    const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);
    // Kart sırası kullanıcının hesabında saklanır; "Düzenle" açıkken sürükle-bırak ile değişir.
    const [order, setOrder] = useState<OwnerWidgetId[]>(DEFAULT_ORDER);
    const [editing, setEditing] = useState(false);
    const [resetting, setResetting] = useState(false);

    useEffect(() => {
        let cancelled = false;
        statsService.getOwnerDashboardLayout()
            .then(saved => { if (!cancelled) setOrder(mergeOrder(saved, DEFAULT_ORDER)); })
            .catch(() => { /* Kayıtlı sıra okunamazsa varsayılan sıra kalır. */ });
        return () => { cancelled = true; };
    }, []);

    // Her bırakışta kaydedilir (iyimser); kayıt başarısızsa önceki sıraya dönülür.
    const saveOrder = (next: OwnerWidgetId[]) => {
        const previous = order;
        setOrder(next);
        // Varsayılanla aynıysa null: katalog ileride değişince kullanıcı yeni varsayılanı alır.
        statsService.saveOwnerDashboardLayout(sameOrder(next, DEFAULT_ORDER) ? null : next)
            .catch(() => { setOrder(previous); toast.error('Kart sırası kaydedilemedi.'); });
    };

    const resetLayout = async () => {
        setResetting(true);
        try {
            setOrder(mergeOrder(await statsService.saveOwnerDashboardLayout(null), DEFAULT_ORDER));
            toast.success('Panel varsayılan düzene döndü.');
        } catch {
            toast.error('Panel sıfırlanamadı.');
        } finally {
            setResetting(false);
        }
    };

    const loadData = useCallback((showRefreshSpinner: boolean) => {
        if (showRefreshSpinner) setRefreshing(true);
        const startedAt = Date.now();
        return Promise.all([
            statsService.getOwnerDashboard({ date: selectedDate, trendDays: 90 }),
            auditLogService.getAll({ pageNumber: 1, pageSize: 5 }),
        ])
            .then(([dashboardData, auditLogPage]) => {
                setLoadFailed(false);
                setDashboard(dashboardData);
                setRecentAuditLogs(auditLogPage.items);
                setLastUpdatedAt(new Date());
            })
            .catch(err => { console.error(err); setLoadFailed(true); })
            .finally(async () => {
                setLoading(false);
                if (showRefreshSpinner) {
                    // Let the spin icon complete at least one full 1s rotation instead of snapping to a stop mid-turn.
                    const remaining = 1000 - (Date.now() - startedAt);
                    if (remaining > 0) await new Promise(resolve => setTimeout(resolve, remaining));
                    setRefreshing(false);
                }
            });
    }, [selectedDate]);

    const isFirstLoad = useRef(true);
    useEffect(() => {
        loadData(!isFirstLoad.current);
        isFirstLoad.current = false;
    }, [loadData]);

    const branchSeries = useMemo(() => {
        const branches = dashboard?.branchPerformance ?? [];
        return [
            { key: 'total', label: 'Tümü', color: 'var(--foreground)' },
            ...branches.map((b, i) => ({ key: b.branchId, label: b.branchName, color: BRANCH_LINE_COLORS[i % BRANCH_LINE_COLORS.length] })),
        ];
    }, [dashboard]);

    const chartData = useMemo(() => {
        const trend = dashboard?.trend ?? [];
        return trend.slice(-range).map(point => ({
            date: TREND_DAY.format(new Date(point.date)),
            total: point.total,
            ...point.byBranch,
        }));
    }, [dashboard, range]);

    const toggleSeries = (key: string) => {
        setHiddenSeries(prev => {
            const next = new Set(prev);
            if (next.has(key)) next.delete(key); else next.add(key);
            return next;
        });
    };

    const handleRefresh = () => {
        loadData(true);
    };

    const selectedDayLabel = selectedDate === getTodayIso()
        ? 'Bugün'
        : formatDateLong(`${selectedDate}T00:00:00`);

    const stats = dashboard;
    const paymentMethods = dashboard?.paymentMethods ?? [];
    const branchPerformance = dashboard?.branchPerformance ?? [];
    const paymentTotal = paymentMethods.reduce((sum, p) => sum + p.amount, 0);
    const activeRatio = stats && stats.totalBranchCount > 0 ? (stats.activeBranchCount / stats.totalBranchCount) * 100 : 0;

    const trendHasData = chartData.some(d => d.total > 0);

    if (loading) {
        return (
            <div role="status" aria-label="Yükleniyor" className="space-y-5">
                <Skeleton className="h-14 w-72 rounded-xl" />
                <SkeletonCards count={4} className="grid grid-cols-2 gap-4 lg:grid-cols-4" cardClassName="h-32" />
                <Skeleton className="h-80 rounded-xl" />
            </div>
        );
    }
    if (loadFailed && !dashboard) {
        return <PageError title="Genel Bakış yüklenemedi" onRetry={() => { setLoading(true); void loadData(false); }} />;
    }

    // Kartların içeriği; sıra ve ızgara genişliği OWNER_WIDGETS ile kullanıcının kayıtlı sırasından gelir.
    const widgets: Record<OwnerWidgetId, ReactNode> = {
        revenue: (
            <StatCard
                icon={TrendingUp} tone="success"
                label="Bugünkü ciro" value={formatCurrency(stats?.totalRevenue ?? 0, 2)}
                hint={<ChangeCaption value={stats ? stats.totalRevenueChangePercent : 0} caption="düne göre" />}
            />
        ),
        orders: (
            <StatCard
                icon={ShoppingCart}
                label="Bugünkü sipariş" value={(stats?.totalOrders ?? 0).toLocaleString('tr-TR')}
                hint={<ChangeCaption value={stats ? stats.totalOrdersChangePercent : 0} caption="geçen haftaya göre" />}
            />
        ),
        avgBasket: (
            <StatCard
                icon={ShoppingBag} tone="brand"
                label="Ortalama sepet" value={formatCurrency(stats?.avgOrderValue ?? 0, 2)}
                hint={<ChangeCaption value={stats ? stats.avgOrderValueChangePercent : 0} caption="geçen haftaya göre" />}
            />
        ),
        branches: (
            <StatCard
                icon={Building2} tone="warning"
                label="Aktif şube sayısı" value={`${stats?.activeBranchCount ?? 0} / ${stats?.totalBranchCount ?? 0}`}
                hint={`%${activeRatio.toLocaleString('tr-TR', { maximumFractionDigits: 1 })} aktiflik oranı`}
            />
        ),
        trend: (
            <ReportSection
                title="Ciro trendi"
                actions={
                    <SegmentedControl
                        label="Trend aralığı"
                        size="sm"
                        value={range}
                        onChange={setRange}
                        options={([7, 30, 90] as const).map(d => ({ value: d, label: `${d} gün` }))}
                    />
                }
            >
                {!trendHasData ? (
                    <EmptyNote className="h-64">Son {range} günde satış yok. İlk ödemeler alındıkça ciro burada çizilir.</EmptyNote>
                ) : (
                    <ResponsiveContainer width="100%" height={260}>
                        <LineChart data={chartData} margin={{ top: 4, right: 8, left: 0, bottom: 4 }}>
                            <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                            <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                            <YAxis tick={{ fontSize: 12 }} tickFormatter={v => `${(v / 1000).toFixed(0)}k ₺`} />
                            <Tooltip {...chartTooltipProps} formatter={(value) => formatCurrency(Number(value))} />
                            {branchSeries.filter(series => !hiddenSeries.has(series.key)).map(series => (
                                <Line
                                    key={series.key}
                                    type="monotone"
                                    dataKey={series.key}
                                    name={series.label}
                                    stroke={series.color}
                                    strokeWidth={series.key === 'total' ? 2.5 : 2}
                                    dot={false}
                                />
                            ))}
                        </LineChart>
                    </ResponsiveContainer>
                )}

                {trendHasData && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                        {branchSeries.map(series => (
                            <button
                                key={series.key}
                                type="button"
                                aria-pressed={!hiddenSeries.has(series.key)}
                                onClick={() => toggleSeries(series.key)}
                                className={cn(
                                    'flex h-8 items-center gap-1.5 rounded-lg px-2 text-label font-medium transition-opacity outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50',
                                    hiddenSeries.has(series.key) ? 'opacity-40' : 'opacity-100'
                                )}
                            >
                                <span className="size-2 rounded-full" style={{ backgroundColor: series.color }} aria-hidden="true" />
                                {series.label}
                            </button>
                        ))}
                    </div>
                )}
            </ReportSection>
        ),
        payments: (
            <ReportSection title="Ödeme yöntemleri">
                {paymentMethods.length === 0 ? (
                    <EmptyNote className="h-56">{selectedDayLabel === 'Bugün' ? 'Bugün henüz ödeme alınmadı.' : 'Bu gün için ödeme verisi yok.'}</EmptyNote>
                ) : (
                    <>
                        <div className="relative">
                            <ResponsiveContainer width="100%" height={200}>
                                <PieChart>
                                    <Pie
                                        data={paymentMethods}
                                        dataKey="amount"
                                        nameKey="method"
                                        innerRadius={55}
                                        outerRadius={80}
                                        paddingAngle={2}
                                    >
                                        {paymentMethods.map(p => <Cell key={p.method} fill={PAYMENT_COLOR[p.method]} />)}
                                    </Pie>
                                    <Tooltip {...chartTooltipProps} formatter={(value) => formatCurrency(Number(value))} />
                                </PieChart>
                            </ResponsiveContainer>
                            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                                <p className="text-title font-bold text-foreground tabular-nums">{formatCurrency(paymentTotal)}</p>
                                <p className="text-xs text-muted-foreground">Toplam ciro</p>
                            </div>
                        </div>
                        <div className="mt-4 space-y-2.5">
                            {paymentMethods.map(p => (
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
        ),
        branchPerformance: (
            <ReportSection title={`Şube performansı (${selectedDayLabel})`} flush className="h-full">
                <div className="overflow-x-auto">
                    <table className="w-full text-body tabular-nums">
                        <thead>
                            <tr className="border-b border-border">
                                <th className={thClass}>Şube</th>
                                <th className={thClass}>Durum</th>
                                <th className={thClass}>Ciro</th>
                                <th className={thClass}>Sipariş</th>
                                <th className={thClass}>Ort. sepet</th>
                                <th className={thClass}>Çalışan</th>
                                <th className={thClass}>Masa</th>
                            </tr>
                        </thead>
                        <tbody>
                            {branchPerformance.length === 0 ? (
                                <EmptyRow colSpan={7}>Henüz şube bulunmuyor.</EmptyRow>
                            ) : branchPerformance.map(row => (
                                <tr key={row.branchId} className={trClass}>
                                    <td className={tdClass}>
                                        <p className="font-medium whitespace-nowrap text-foreground">{row.branchName}</p>
                                        <p className="text-xs text-muted-foreground">{[row.district, row.city].filter(Boolean).join(', ') || '—'}</p>
                                    </td>
                                    <td className={tdClass}>
                                        <Badge variant={STATUS_BADGE[row.status]}>{STATUS_LABEL[row.status]}</Badge>
                                    </td>
                                    <td className={tdClass}>
                                        {row.status === 'expired' ? (
                                            <span className="text-muted-foreground">—</span>
                                        ) : (
                                            <>
                                                <p className="font-medium whitespace-nowrap text-foreground">{formatCurrency(row.todayRevenue)}</p>
                                                <ChangeCaption value={row.todayRevenueChangePercent} />
                                            </>
                                        )}
                                    </td>
                                    <td className={tdClass}>
                                        {row.status === 'expired' ? (
                                            <span className="text-muted-foreground">—</span>
                                        ) : (
                                            <>
                                                <p className="font-medium text-foreground">{row.todayOrders}</p>
                                                <ChangeCaption value={row.todayOrdersChangePercent} />
                                            </>
                                        )}
                                    </td>
                                    <td className={cn(tdClass, 'whitespace-nowrap text-foreground')}>
                                        {row.status === 'expired' ? '—' : formatCurrency(row.avgBasket, 2)}
                                    </td>
                                    <td className={cn(tdClass, 'text-foreground')}>{row.status === 'expired' ? '—' : row.staffCount}</td>
                                    <td className={tdClass}>
                                        <p className="whitespace-nowrap text-foreground">{row.openTables} / {row.totalTables}</p>
                                        <div className="mt-1 h-1 w-16 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                                            <div
                                                className="h-full bg-rb-green"
                                                style={{ width: `${row.totalTables > 0 ? (row.openTables / row.totalTables) * 100 : 0}%` }}
                                            />
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <button type="button" onClick={() => navigate('/owner/branches')} className={footerLink}>
                    Tüm şubeleri görüntüle <ArrowRight className="size-4" aria-hidden="true" />
                </button>
            </ReportSection>
        ),
        liveStatus: (
            <Card padding="lg">
                <div className="flex items-center justify-between">
                    <h3 className="text-body font-semibold text-foreground">Şube canlı durumu</h3>
                    <Badge variant="success">
                        <span className="size-1.5 rounded-full bg-rb-green motion-safe:animate-pulse" aria-hidden="true" /> Canlı
                    </Badge>
                </div>
                <div className="space-y-3">
                    {branchPerformance.filter(b => b.status !== 'expired').length === 0 ? (
                        <p className="text-body text-muted-foreground">Aktif şube yok.</p>
                    ) : branchPerformance.filter(b => b.status !== 'expired').map(row => (
                        <div key={row.branchId} className="flex items-center justify-between text-body">
                            <div className="flex min-w-0 items-center gap-2">
                                <Table2 className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                                <span className="truncate text-foreground">{row.branchName}</span>
                                <span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">{row.openTables}/{row.totalTables} masa</span>
                            </div>
                            <Badge
                                variant={row.pendingOrders === 0 ? 'neutral' : row.pendingOrders >= 4 ? 'danger' : 'warning'}
                                className="tabular-nums"
                                aria-label={`${row.pendingOrders} bekleyen sipariş`}
                            >
                                {row.pendingOrders}
                            </Badge>
                        </div>
                    ))}
                </div>
            </Card>
        ),
        auditLogs: (
            <Card padding="none" className="gap-0 overflow-hidden">
                <div className="flex flex-col gap-3 p-5">
                    <h3 className="text-body font-semibold text-foreground">Son denetim kayıtları</h3>
                    {recentAuditLogs.length === 0 ? (
                        <p className="text-body text-muted-foreground">Henüz kayıt yok. Giriş, ödeme ve iptal gibi işlemler burada listelenir.</p>
                    ) : recentAuditLogs.map(log => (
                        <div key={log.id} className="flex items-start justify-between gap-2 text-body">
                            <div className="min-w-0">
                                <p className="truncate text-foreground">{log.message}</p>
                                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                    <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', SEVERITY_STYLE[log.severity])}>
                                        {SEVERITY_LABELS[log.severity]}
                                    </span>
                                    <span className="text-xs text-muted-foreground">{log.branchName}</span>
                                </div>
                            </div>
                            <span className="shrink-0 text-xs whitespace-nowrap text-muted-foreground">{minutesAgoLabel(log.createdAt)}</span>
                        </div>
                    ))}
                </div>
                <button type="button" onClick={() => navigate('/owner/audit-log')} className={footerLink}>
                    Tümünü gör <ArrowRight className="size-4" aria-hidden="true" />
                </button>
            </Card>
        ),
    };

    return (
        <div className="space-y-5">
            <PageHeader
                title="Genel Bakış"
                description="Şirket genelinizin özet performansı"
                actions={
                    <DashboardEditBar
                        size="sm"
                        editing={editing}
                        onEditingChange={setEditing}
                        onReset={resetLayout}
                        resetting={resetting}
                    />
                }
            />

            <div className="flex flex-wrap items-end gap-3">
                <Field label="Gün">
                    <DateInput value={selectedDate} max={getTodayIso()} onChange={value => setSelectedDate(value || getTodayIso())} />
                </Field>
                <Button variant="secondary" size="icon" onClick={handleRefresh} disabled={refreshing} aria-label="Yenile">
                    <RefreshCw className={refreshing ? 'animate-spin' : undefined} aria-hidden="true" />
                </Button>
                {lastUpdatedAt && (
                    <span className="pb-2 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                        Son güncelleme: {formatTime(lastUpdatedAt)}
                    </span>
                )}
            </div>

            {loadFailed && (
                <InlineError
                    message="Son veriler alınamadı; gördüğünüz bilgi önceki yüklemeye ait olabilir."
                    onRetry={handleRefresh}
                    retrying={refreshing}
                />
            )}

            {/* Restoran sitesinin doluluğu (site şirket genelidir): eksik varsa küçük kart, tamamsa çizilmez. */}
            <SiteBeautifyCard />

            <SortableGrid
                items={order}
                editing={editing}
                onReorder={saveOrder}
                // 12 sütun: istatistikler 3, grafik/tablo 8, yan kartlar 4. Şube performansı iki satır kaplar;
                // canlı durum ve denetim kayıtları varsayılanda yanında alt alta durur. dense: boşluklar doldurulur.
                className="grid grid-flow-row-dense grid-cols-2 gap-4 lg:grid-cols-12"
                itemClassName={id => OWNER_WIDGETS[id].span}
                itemLabel={id => OWNER_WIDGETS[id].title}
                renderItem={id => widgets[id]}
            />
        </div>
    );
}

import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Bug, CalendarClock, Database, Gauge, GitBranch, Store, StoreIcon, Timer } from 'lucide-react';
import { PageError, PageLoading } from '@/components/ui/page-state';
import { platformService } from '@/features/platform/api/platformService';
import CountBarChart from '@/features/platform/components/CountBarChart';
import ErrorGroupList from '@/features/platform/components/ErrorGroupList';
import { Card, PageHeader, Pill, StatCard } from '@/features/platform/components/PlatformUi';
import { useAsync, useNow } from '@/features/platform/lib/hooks';
import { daysUntil, fmtDate, fmtDateTime, fmtHour, fmtNumber, fmtUptime } from '@/features/platform/lib/format';
import { cn } from '@/lib/utils';

export default function PlatformOverviewPage() {
    const { data, error, loading, reload, refresh } = useAsync('overview', platformService.getOverview);
    const now = useNow();

    // Sağlık kartı (ve sayılar) dakikada bir sessizce yenilenir.
    useEffect(() => {
        const id = setInterval(() => { void refresh(); }, 60000);
        return () => clearInterval(id);
    }, [refresh]);

    if (!data) {
        return (
            <div className="space-y-5">
                <PageHeader title="Genel bakış" />
                {error && !loading ? <PageError onRetry={reload} /> : <PageLoading />}
            </div>
        );
    }

    const { companies, branches, memberships, errors, slowRequests, health } = data;
    const dbOk = health.database === 'ok';
    const trend = data.errorTrend.map(p => ({
        label: fmtHour(p.hour).slice(0, 2),
        tooltipLabel: `${fmtDateTime(p.hour)}`,
        count: p.count,
    }));
    const trendTotal = data.errorTrend.reduce((s, p) => s + p.count, 0);

    return (
        <div className="space-y-5">
            <PageHeader title="Genel bakış" subtitle={`Son güncelleme ${fmtDateTime(health.serverTimeUtc)}`} />

            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
                <StatCard
                    label="Müşteriler"
                    icon={Store}
                    value={fmtNumber(companies.active)}
                    hint={`${fmtNumber(companies.closed)} kapalı · toplam ${fmtNumber(companies.total)}`}
                    to="/platform/customers"
                />
                <StatCard label="Şubeler" icon={GitBranch} value={fmtNumber(branches)} hint={`${fmtNumber(memberships.active)} aktif üyelik`} />
                <StatCard
                    label="7 günde biten"
                    icon={CalendarClock}
                    tone={memberships.expiringIn7Days > 0 ? 'amber' : 'neutral'}
                    value={fmtNumber(memberships.expiringIn7Days)}
                    hint={`${fmtNumber(memberships.expired)} üyeliğin süresi doldu`}
                />
                <StatCard
                    label="Son 24 saat hata"
                    icon={AlertTriangle}
                    tone={errors.last24h > 0 ? 'red' : 'green'}
                    value={fmtNumber(errors.last24h)}
                    hint="Tekrarlar dahil"
                    to="/platform/errors"
                />
                <StatCard
                    label="Açık hata grubu"
                    icon={Bug}
                    tone={errors.openGroups > 0 ? 'red' : 'green'}
                    value={fmtNumber(errors.openGroups)}
                    hint="Çözülmemiş"
                    to="/platform/errors"
                />
                <StatCard
                    label="Yavaş istek"
                    icon={Gauge}
                    tone={slowRequests.last24h > 0 ? 'amber' : 'green'}
                    value={fmtNumber(slowRequests.last24h)}
                    hint="Son 24 saat"
                    to="/platform/slow-requests"
                />
            </div>

            <div className="grid gap-4 lg:grid-cols-3">
                <Card title="Sistem sağlığı" bodyClassName="space-y-3">
                    <div className="flex items-center gap-3">
                        <span className={cn('flex h-10 w-10 items-center justify-center rounded-xl', dbOk ? 'bg-rb-green-bg text-rb-green' : 'bg-rb-red-bg text-rb-red')}>
                            <Database className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <div>
                            <p className="text-sm text-muted-foreground">Veritabanı</p>
                            <p className={cn('text-base font-semibold', dbOk ? 'text-rb-green' : 'text-rb-red')}>
                                {dbOk ? 'Çalışıyor' : 'Erişilemiyor'}
                            </p>
                        </div>
                    </div>
                    <dl className="divide-y divide-border text-sm">
                        <div className="flex justify-between gap-3 py-2">
                            <dt className="flex items-center gap-1.5 text-muted-foreground"><Timer className="h-4 w-4" aria-hidden="true" />Çalışma süresi</dt>
                            <dd className="font-medium tabular-nums text-foreground">{fmtUptime(health.uptimeSeconds)}</dd>
                        </div>
                        <div className="flex justify-between gap-3 py-2">
                            <dt className="text-muted-foreground">Sürüm</dt>
                            <dd className="truncate font-mono text-xs text-foreground">{health.version ?? '—'}</dd>
                        </div>
                        <div className="flex justify-between gap-3 py-2">
                            <dt className="text-muted-foreground">Sunucu saati</dt>
                            <dd className="tabular-nums text-foreground">{fmtDateTime(health.serverTimeUtc)}</dd>
                        </div>
                    </dl>
                    <p className="text-xs text-muted-foreground">Dakikada bir yenilenir.</p>
                </Card>

                <Card
                    title="Son 24 saat hata"
                    className="lg:col-span-2"
                    actions={<span className="text-xs tabular-nums text-muted-foreground">Toplam {fmtNumber(trendTotal)}</span>}
                >
                    <CountBarChart
                        data={trend}
                        seriesLabel="Hata"
                        height={220}
                        ariaLabel={`Son 24 saatte saatlik hata sayısı, toplam ${trendTotal}`}
                    />
                </Card>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
                <Card title="Yakında biten üyelikler" bodyClassName="p-0">
                    {data.expiringMemberships.length === 0 ? (
                        <p className="px-5 py-6 text-sm text-muted-foreground">Önümüzdeki 7 günde biten üyelik yok.</p>
                    ) : (
                        <ul className="divide-y divide-border">
                            {data.expiringMemberships.map(m => {
                                const days = daysUntil(m.endDate);
                                return (
                                    <li key={`${m.branchId}-${m.endDate}`}>
                                        <Link
                                            to={`/platform/customers/${m.companyId}`}
                                            className="flex items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none"
                                        >
                                            <div className="min-w-0">
                                                <p className="truncate text-sm font-medium text-foreground">{m.companyName}</p>
                                                <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                                                    <StoreIcon className="h-3.5 w-3.5" aria-hidden="true" />{m.branchName}
                                                </p>
                                            </div>
                                            <div className="shrink-0 text-right">
                                                <p className="text-sm tabular-nums text-foreground">{fmtDate(m.endDate)}</p>
                                                <Pill className={days <= 2 ? 'bg-rb-red-bg text-rb-red' : 'bg-rb-amber-bg text-rb-amber'}>
                                                    {days <= 0 ? 'Bugün' : `${days} gün`}
                                                </Pill>
                                            </div>
                                        </Link>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </Card>

                <Card
                    title="Son hatalar"
                    bodyClassName="p-0"
                    actions={<Link to="/platform/errors" className="text-xs font-medium text-rb-accent hover:underline">Tümü</Link>}
                >
                    <ErrorGroupList errors={data.recentErrors} now={now} emptyText="Açık hata yok." />
                </Card>
            </div>
        </div>
    );
}

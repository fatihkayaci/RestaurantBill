import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Bug, GitBranch, HeartPulse, ShieldAlert, TriangleAlert } from 'lucide-react';
import { RbCalendarCheck, RbCalendarClock, RbGauge, RbStore } from '@/components/icons';
import { PageError, PageLoading } from '@/components/ui/page-state';
import { platformService } from '@/features/platform/api/platformService';
import CountBarChart from '@/features/platform/components/CountBarChart';
import ErrorGroupList from '@/features/platform/components/ErrorGroupList';
import { Card, CardLink, InlineEmpty, PageHeader, Pill, Stat, StatGroup } from '@/features/platform/components/PlatformUi';
import { useAsync, useNow } from '@/features/platform/lib/hooks';
import { daysUntil, fmtDate, fmtDateTime, fmtHour, fmtNumber, fmtUptime } from '@/features/platform/lib/format';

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
            <div className="space-y-6">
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
        <div className="space-y-6">
            <PageHeader title="Genel bakış" subtitle={`Son güncelleme ${fmtDateTime(health.serverTimeUtc)}`} />

            <StatGroup>
                <Stat
                    icon={RbStore}
                    color="teal"
                    label="Müşteriler"
                    value={fmtNumber(companies.active)}
                    hint={`${fmtNumber(companies.closed)} kapalı · toplam ${fmtNumber(companies.total)}`}
                    to="/platform/customers"
                />
                <Stat icon={GitBranch} color="indigo" label="Şubeler" value={fmtNumber(branches)} hint={`${fmtNumber(memberships.active)} aktif üyelik`} />
                <Stat
                    icon={RbCalendarClock}
                    color="amber"
                    label="7 günde biten"
                    tone={memberships.expiringIn7Days > 0 ? 'amber' : 'neutral'}
                    value={fmtNumber(memberships.expiringIn7Days)}
                    hint={`${fmtNumber(memberships.expired)} üyeliğin süresi doldu`}
                />
                <Stat
                    icon={Bug}
                    color="rose"
                    label="Son 24 saat hata"
                    tone={errors.last24h > 0 ? 'red' : 'green'}
                    value={fmtNumber(errors.last24h)}
                    hint="Tekrarlar dahil"
                    to="/platform/errors"
                />
                <Stat
                    icon={ShieldAlert}
                    color="rose"
                    label="Açık hata grubu"
                    tone={errors.openGroups > 0 ? 'red' : 'green'}
                    value={fmtNumber(errors.openGroups)}
                    hint="Çözülmemiş"
                    to="/platform/errors"
                />
                <Stat
                    icon={RbGauge}
                    color="amber"
                    label="Yavaş istek"
                    tone={slowRequests.last24h > 0 ? 'amber' : 'green'}
                    value={fmtNumber(slowRequests.last24h)}
                    hint="Son 24 saat"
                    to="/platform/slow-requests"
                />
            </StatGroup>

            <div className="grid gap-4 lg:grid-cols-3">
                <Card
                    title="Son 24 saat hata"
                    icon={Bug}
                    tone="rose"
                    className="lg:col-span-2"
                    actions={<span className="text-[13px] tabular-nums text-muted-foreground">Toplam <span className="font-semibold text-foreground">{fmtNumber(trendTotal)}</span></span>}
                >
                    <CountBarChart
                        data={trend}
                        seriesLabel="Hata"
                        height={220}
                        ariaLabel={`Son 24 saatte saatlik hata sayısı, toplam ${trendTotal}`}
                    />
                </Card>

                <Card title="Sistem sağlığı" icon={HeartPulse} tone={dbOk ? 'green' : 'rose'} bodyClassName="py-2">
                    <div className="flex items-center justify-between gap-3 border-b border-border py-3">
                        <p className="text-sm text-muted-foreground">Veritabanı</p>
                        <Pill dot className={dbOk ? 'bg-rb-green-bg text-rb-green' : 'bg-rb-red-bg text-rb-red'}>
                            {dbOk ? 'Çalışıyor' : 'Erişilemiyor'}
                        </Pill>
                    </div>
                    <dl className="divide-y divide-border text-sm">
                        <div className="flex justify-between gap-3 py-2.5">
                            <dt className="text-muted-foreground">Çalışma süresi</dt>
                            <dd className="font-medium tabular-nums text-foreground">{fmtUptime(health.uptimeSeconds)}</dd>
                        </div>
                        <div className="flex justify-between gap-3 py-2.5">
                            <dt className="shrink-0 text-muted-foreground">Sürüm</dt>
                            <dd className="min-w-0 truncate font-mono text-xs leading-5 text-foreground" title={health.version ?? undefined}>{health.version ?? '—'}</dd>
                        </div>
                        <div className="flex justify-between gap-3 py-2.5">
                            <dt className="text-muted-foreground">Sunucu saati</dt>
                            <dd className="tabular-nums text-foreground">{fmtDateTime(health.serverTimeUtc)}</dd>
                        </div>
                    </dl>
                    <p className="pb-2 pt-1 text-xs text-muted-foreground">Dakikada bir yenilenir.</p>
                </Card>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
                <Card title="Yakında biten üyelikler" icon={RbCalendarClock} tone="amber" bodyClassName="p-0">
                    {data.expiringMemberships.length === 0 ? (
                        <InlineEmpty icon={RbCalendarCheck}>Önümüzdeki 7 günde biten üyelik yok.</InlineEmpty>
                    ) : (
                        <ul className="divide-y divide-border">
                            {data.expiringMemberships.map(m => {
                                const days = daysUntil(m.endDate);
                                return (
                                    <li key={`${m.branchId}-${m.endDate}`}>
                                        <Link
                                            to={`/platform/customers/${m.companyId}`}
                                            className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-[var(--pf-row-hover)] focus-visible:bg-[var(--pf-row-hover)] focus-visible:outline-none sm:px-5"
                                        >
                                            <div className="min-w-0">
                                                <p className="truncate text-sm font-medium text-foreground">{m.companyName}</p>
                                                <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                                                    <RbStore className="h-3.5 w-3.5" aria-hidden="true" />{m.branchName}
                                                </p>
                                            </div>
                                            <div className="flex shrink-0 items-center gap-3">
                                                <p className="text-[13px] tabular-nums text-muted-foreground">{fmtDate(m.endDate)}</p>
                                                <Pill dot className={days <= 2 ? 'bg-rb-red-bg text-rb-red' : 'bg-rb-amber-bg text-rb-amber'}>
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
                    icon={TriangleAlert}
                    tone="rose"
                    bodyClassName="p-0"
                    actions={<CardLink to="/platform/errors">Tümü</CardLink>}
                >
                    <ErrorGroupList errors={data.recentErrors} now={now} emptyText="Açık hata yok." />
                </Card>
            </div>
        </div>
    );
}

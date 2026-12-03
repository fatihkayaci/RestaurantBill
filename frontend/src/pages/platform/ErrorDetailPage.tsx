import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { isAxiosError } from 'axios';
import { toast } from 'sonner';
import { CheckCircle2, Code2, Info, MessageSquareWarning, RotateCcw } from 'lucide-react';
import { RbBarChart } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { PageError, PageLoading } from '@/components/ui/page-state';
import { getApiErrorMessage } from '@/lib/apiError';
import { platformService } from '@/features/platform/api/platformService';
import CountBarChart from '@/features/platform/components/CountBarChart';
import { Card, CopyButton, InfoRow, PageHeader, Pill } from '@/features/platform/components/PlatformUi';
import { notifyErrorsChanged, useAsync, useNow } from '@/features/platform/lib/hooks';
import { describeUserAgent, fmtDateTime, fmtDayKey, fmtNumber, fmtRelative, truncate } from '@/features/platform/lib/format';
import { SOURCE_LABELS, SOURCE_STYLE } from '@/features/platform/lib/labels';

export default function PlatformErrorDetailPage() {
    const { id = '' } = useParams();
    const now = useNow();
    const { data, error, loading, reload, refresh } = useAsync(`error:${id}`, () => platformService.getError(id));
    const [busy, setBusy] = useState(false);
    const back = { to: '/platform/errors', label: 'Hatalar' };

    if (!data || data.id !== id) {
        const notFound = isAxiosError(error) && error.response?.status === 404;
        return (
            <div className="space-y-6">
                <PageHeader title="Hata" back={back} />
                {error && !loading
                    ? <PageError title={notFound ? 'Hata kaydı bulunamadı' : undefined} message={notFound ? '30 günden eski kayıtlar silinir.' : undefined} onRetry={notFound ? undefined : reload} />
                    : <PageLoading />}
            </div>
        );
    }

    const toggleResolved = async () => {
        setBusy(true);
        try {
            if (data.isResolved) {
                await platformService.reopenError(data.id);
                toast.success('Hata yeniden açıldı');
            } else {
                await platformService.resolveError(data.id);
                toast.success('Hata çözüldü olarak işaretlendi');
            }
            notifyErrorsChanged();
            await refresh();
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'İşlem yapılamadı.'));
        } finally {
            setBusy(false);
        }
    };

    const daily = data.dailyCounts.map(d => ({ label: fmtDayKey(d.date), tooltipLabel: fmtDayKey(d.date), count: d.count }));
    const dailyTotal = data.dailyCounts.reduce((s, d) => s + d.count, 0);

    return (
        <div className="space-y-6">
            <PageHeader
                back={back}
                title={<span className="break-words">{truncate(data.exceptionType ?? data.message, 90)}</span>}
                subtitle={
                    <span className="flex flex-wrap items-center gap-2">
                        <Pill className={SOURCE_STYLE[data.source]}>{SOURCE_LABELS[data.source]}</Pill>
                        {data.level === 'fatal' && <Pill className="bg-rb-red text-rb-red-foreground">Ölümcül</Pill>}
                        {data.isResolved
                            ? <Pill dot className="bg-rb-green-bg text-rb-green">Çözüldü {data.resolvedAt ? `· ${fmtDateTime(data.resolvedAt)}` : ''}</Pill>
                            : <Pill dot className="bg-rb-red-bg text-rb-red">Açık</Pill>}
                        <span className="tabular-nums"><span className="font-semibold text-foreground">{fmtNumber(data.count)} kez</span> · son {fmtRelative(data.lastSeenAt, now)}</span>
                    </span>
                }
                actions={data.isResolved ? (
                    <Button variant="outline" onClick={toggleResolved} disabled={busy}><RotateCcw aria-hidden="true" />Yeniden aç</Button>
                ) : (
                    <Button variant="success" onClick={toggleResolved} disabled={busy}><CheckCircle2 aria-hidden="true" />Çözüldü</Button>
                )}
            />

            <Card title="Mesaj" icon={MessageSquareWarning} tone="rose" actions={<CopyButton text={data.message} />}>
                <p className="max-w-[90ch] whitespace-pre-wrap break-words text-sm leading-6 text-foreground">{data.message}</p>
            </Card>

            <div className="grid gap-4 lg:grid-cols-3">
                <Card title="Son bağlam" icon={Info} tone="sky" className="lg:col-span-2" bodyClassName="py-2">
                    <dl className="divide-y divide-border">
                        <InfoRow label="Yol">
                            {data.path ? <span className="font-mono text-xs">{data.method} {data.path}{data.statusCode ? ` → ${data.statusCode}` : ''}</span> : '—'}
                        </InfoRow>
                        <InfoRow label="Adres">{data.lastUrl ? <span className="break-all font-mono text-xs">{data.lastUrl}</span> : '—'}</InfoRow>
                        <InfoRow label="Müşteri">
                            {data.companyId
                                ? <Link to={`/platform/customers/${data.companyId}`} className="font-medium text-rb-accent underline-offset-4 hover:underline">{data.companyName ?? 'Müşteri'}</Link>
                                : '—'}
                        </InfoRow>
                        <InfoRow label="Kullanıcı">{data.lastUserName ?? '—'}</InfoRow>
                        <InfoRow label="Tarayıcı">
                            {data.lastUserAgent ? <span title={data.lastUserAgent}>{describeUserAgent(data.lastUserAgent)}</span> : '—'}
                        </InfoRow>
                        <InfoRow label="IP">{data.lastIp ? <span className="font-mono text-xs">{data.lastIp}</span> : '—'}</InfoRow>
                        <InfoRow label="Trace id">
                            {data.lastTraceId
                                ? <span className="inline-flex flex-wrap items-center gap-2"><span className="break-all font-mono text-xs">{data.lastTraceId}</span><CopyButton text={data.lastTraceId} /></span>
                                : '—'}
                        </InfoRow>
                        <InfoRow label="İlk görülme"><span className="tabular-nums">{fmtDateTime(data.firstSeenAt)}</span></InfoRow>
                        <InfoRow label="Son görülme"><span className="tabular-nums">{fmtDateTime(data.lastSeenAt)}</span></InfoRow>
                    </dl>
                </Card>

                <Card title="Son 14 gün" icon={RbBarChart} tone="rose" actions={<span className="text-[13px] tabular-nums text-muted-foreground">Toplam <span className="font-semibold text-foreground">{fmtNumber(dailyTotal)}</span></span>}>
                    <CountBarChart data={daily} seriesLabel="Hata" height={180} ariaLabel={`Son 14 günde günlük görülme, toplam ${dailyTotal}`} />
                </Card>
            </div>

            <Card
                title="Stack trace"
                icon={Code2}
                tone="slate"
                bodyClassName="p-0"
                actions={data.stackTrace ? <CopyButton text={data.stackTrace} /> : undefined}
            >
                {data.stackTrace ? (
                    <pre className="max-h-[480px] overflow-auto whitespace-pre bg-[var(--pf-head)] p-4 font-mono text-xs leading-5 text-foreground sm:p-5">{data.stackTrace}</pre>
                ) : (
                    <p className="px-4 py-8 text-sm text-muted-foreground sm:px-5">Stack trace kaydedilmemiş.</p>
                )}
            </Card>
        </div>
    );
}

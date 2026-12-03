import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { RbGauge } from '@/components/icons';
import { platformService } from '@/features/platform/api/platformService';
import type { SlowRequest, SlowRequestSummary } from '@/features/platform/api/types';
import { DataTable, PageHeader, Pagination, Segmented, smallButtonClass, type Column } from '@/features/platform/components/PlatformUi';
import { useAsync, useNow, useUrlParams } from '@/features/platform/lib/hooks';
import { fmtDateTime, fmtMs, fmtNumber, fmtRelative } from '@/features/platform/lib/format';
import { cn } from '@/lib/utils';

type Range = '24' | '168';
const RANGES: { value: Range; label: string }[] = [
    { value: '24', label: 'Son 24 saat' },
    { value: '168', label: 'Son 7 gün' },
];
const DETAIL_PAGE_SIZE = 25;

// Süreye göre renk: eşik (varsayılan 2 sn) üstü zaten yavaş; 5 sn üstü kırmızı.
const msTone = (ms: number) => (ms >= 5000 ? 'text-rb-red font-semibold' : ms >= 3000 ? 'text-rb-orange' : 'text-foreground');

export default function PlatformSlowRequestsPage() {
    const now = useNow();
    const { get, set } = useUrlParams();
    const range: Range = get('hours') === '168' ? '168' : '24';
    const selectedPath = get('path');
    const detailPage = Math.max(1, Number(get('detailPage', '1')) || 1);

    const summary = useAsync(`slow-summary:${range}`, () => platformService.getSlowSummary(Number(range)));
    const detailQuery = { path: selectedPath, page: detailPage, pageSize: DETAIL_PAGE_SIZE };
    const detail = useAsync(
        selectedPath ? JSON.stringify(detailQuery) : 'none',
        () => (selectedPath ? platformService.getSlowRequests(detailQuery) : Promise.resolve(null)),
    );

    const detailRef = useRef<HTMLElement>(null);
    useEffect(() => {
        if (selectedPath) detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, [selectedPath]);

    const summaryColumns: Column<SlowRequestSummary>[] = [
        {
            key: 'path',
            header: 'Yol',
            cell: r => (
                <span className={cn('font-mono text-xs', r.path === selectedPath && 'font-semibold')}>
                    <span className="font-semibold text-foreground">{r.method}</span>{' '}
                    <span className="break-all text-muted-foreground">{r.path}</span>
                </span>
            ),
        },
        { key: 'count', header: 'Kez', align: 'right', className: 'font-semibold text-foreground', cell: r => fmtNumber(r.count) },
        { key: 'avg', header: 'Ort.', align: 'right', className: 'whitespace-nowrap', cell: r => <span className={msTone(r.avgMs)}>{fmtMs(r.avgMs)}</span> },
        { key: 'p95', header: 'p95', align: 'right', className: 'whitespace-nowrap', cell: r => <span className={msTone(r.p95Ms)}>{fmtMs(r.p95Ms)}</span> },
        { key: 'max', header: 'Maks.', align: 'right', className: 'whitespace-nowrap', cell: r => <span className={msTone(r.maxMs)}>{fmtMs(r.maxMs)}</span> },
        {
            key: 'last',
            header: 'Son görülme',
            cell: r => <span className="whitespace-nowrap text-muted-foreground" title={fmtDateTime(r.lastSeenAt)}>{fmtRelative(r.lastSeenAt, now)}</span>,
        },
    ];

    const detailColumns: Column<SlowRequest>[] = [
        { key: 'time', header: 'Zaman', cell: r => <span className="whitespace-nowrap tabular-nums text-muted-foreground">{fmtDateTime(r.createdAt)}</span> },
        {
            key: 'raw',
            header: 'Adres',
            cell: r => (
                <span className="font-mono text-xs">
                    <span className="font-semibold text-foreground">{r.method}</span>{' '}
                    <span className="break-all text-muted-foreground">{r.rawPath ?? r.path}</span>
                </span>
            ),
        },
        { key: 'duration', header: 'Süre', align: 'right', className: 'whitespace-nowrap', cell: r => <span className={msTone(r.durationMs)}>{fmtMs(r.durationMs)}</span> },
        {
            key: 'status',
            header: 'Durum',
            align: 'right',
            cell: r => <span className={r.statusCode && r.statusCode >= 500 ? 'font-semibold text-rb-red' : 'text-foreground'}>{r.statusCode ?? '—'}</span>,
        },
        { key: 'company', header: 'Müşteri', cell: r => r.companyName ?? '—' },
    ];

    return (
        <div className="space-y-6">
            <PageHeader
                title="Yavaş istekler"
                subtitle="Eşiği (varsayılan 2 sn) aşan istekler, yol şablonuna göre gruplu. 30 günden eski kayıtlar silinir."
            />

            <div className="space-y-3">
                <Segmented label="Zaman aralığı" value={range} options={RANGES} onChange={v => set({ hours: v === '24' ? null : v })} />

                <DataTable
                    columns={summaryColumns}
                    rows={summary.data}
                    rowKey={r => `${r.method} ${r.path}`}
                    loading={summary.loading}
                    error={summary.error}
                    onRetry={summary.reload}
                    onRowClick={r => set({ path: r.path, detailPage: null })}
                    isRowSelected={r => r.path === selectedPath}
                    empty={{ icon: RbGauge, title: 'Yavaş istek yok', description: 'Bu aralıkta eşiği aşan istek görülmedi.' }}
                    minWidth={760}
                />
            </div>

            {selectedPath && (
                <section ref={detailRef} className="scroll-mt-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className="min-w-0 text-base font-semibold text-foreground">
                            Tekil kayıtlar: <span className="break-all font-mono text-sm font-medium text-muted-foreground">{selectedPath}</span>
                        </h2>
                        <button
                            type="button"
                            onClick={() => set({ path: null, detailPage: null })}
                            className={smallButtonClass}
                        >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />Kapat
                        </button>
                    </div>
                    <DataTable
                        columns={detailColumns}
                        rows={detail.data?.items}
                        rowKey={r => r.id}
                        loading={detail.loading}
                        error={detail.error}
                        onRetry={detail.reload}
                        empty={{ icon: RbGauge, title: 'Kayıt yok' }}
                        minWidth={720}
                        footer={detail.data && detail.data.total > 0 && (
                            <Pagination
                                page={detailPage}
                                pageSize={DETAIL_PAGE_SIZE}
                                total={detail.data.total}
                                onPage={p => set({ detailPage: p === 1 ? null : p })}
                            />
                        )}
                    />
                </section>
            )}
        </div>
    );
}

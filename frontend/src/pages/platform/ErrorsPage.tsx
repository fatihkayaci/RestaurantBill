import { useNavigate } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { platformService } from '@/features/platform/api/platformService';
import type { ErrorGroup, ErrorListQuery, ErrorSource, ErrorStatusFilter } from '@/features/platform/api/types';
import CompanyFilter from '@/features/platform/components/CompanyFilter';
import {
    DataTable, FilterSelect, PageHeader, Pagination, Pill, SearchInput, Segmented, Toolbar, type Column,
} from '@/features/platform/components/PlatformUi';
import { readPaging, useAsync, useDebouncedValue, useNow, useUrlParams } from '@/features/platform/lib/hooks';
import { fmtDateTime, fmtRelative, truncate } from '@/features/platform/lib/format';
import { SOURCE_LABELS, SOURCE_STYLE } from '@/features/platform/lib/labels';

const STATUS_TABS: { value: ErrorStatusFilter; label: string }[] = [
    { value: 'open', label: 'Açık' },
    { value: 'resolved', label: 'Çözülen' },
    { value: 'all', label: 'Tümü' },
];

const SOURCE_OPTIONS = [
    { value: '', label: 'Tüm kaynaklar' },
    ...(Object.keys(SOURCE_LABELS) as ErrorSource[]).map(s => ({ value: s, label: SOURCE_LABELS[s] })),
];

export default function PlatformErrorsPage() {
    const navigate = useNavigate();
    const now = useNow();
    const { get, set } = useUrlParams();
    const { page, pageSize } = readPaging(get);
    const status = (STATUS_TABS.some(t => t.value === get('status')) ? get('status') : 'open') as ErrorStatusFilter;
    const source = (SOURCE_OPTIONS.some(o => o.value === get('source')) ? get('source') : '') as ErrorSource | '';
    const companyId = get('customer');
    const search = get('q');
    const debouncedSearch = useDebouncedValue(search.trim());

    const query: ErrorListQuery = { status, source: source || undefined, companyId: companyId || undefined, search: debouncedSearch, page, pageSize };
    const { data, error, loading, reload } = useAsync(JSON.stringify(query), () => platformService.getErrors(query));

    const filtered = debouncedSearch !== '' || source !== '' || companyId !== '';

    const columns: Column<ErrorGroup>[] = [
        {
            key: 'message',
            header: 'Hata',
            className: 'max-w-[420px]',
            cell: e => (
                <div className="min-w-0 space-y-1">
                    <p className="break-words font-medium leading-5 text-foreground" title={e.message}>{truncate(e.message, 140)}</p>
                    <div className="flex flex-wrap items-center gap-1.5">
                        <Pill className={SOURCE_STYLE[e.source]}>{SOURCE_LABELS[e.source]}</Pill>
                        {e.level === 'fatal' && <Pill className="bg-rb-red text-rb-red-foreground">Ölümcül</Pill>}
                        {e.isResolved && <Pill dot className="bg-rb-green-bg text-rb-green">Çözüldü</Pill>}
                        {e.exceptionType && <span className="truncate font-mono text-xs text-muted-foreground">{e.exceptionType}</span>}
                    </div>
                </div>
            ),
        },
        {
            key: 'path',
            header: 'Yol',
            cell: e => e.path
                ? (
                    <div className="font-mono text-xs">
                        <span className="font-semibold text-foreground">{e.method}</span>{' '}
                        <span className="break-all text-muted-foreground">{e.path}</span>
                        {e.statusCode && <span className="ml-1 font-semibold text-rb-red">{e.statusCode}</span>}
                    </div>
                )
                : <span className="text-muted-foreground">—</span>,
        },
        { key: 'company', header: 'Müşteri', cell: e => <span className="text-foreground">{e.companyName ?? '—'}</span> },
        { key: 'count', header: 'Kez', align: 'right', className: 'font-semibold text-foreground', cell: e => e.count.toLocaleString('tr-TR') },
        {
            key: 'last',
            header: 'Son görülme',
            cell: e => <span className="whitespace-nowrap text-foreground" title={fmtDateTime(e.lastSeenAt)}>{fmtRelative(e.lastSeenAt, now)}</span>,
        },
        {
            key: 'first',
            header: 'İlk görülme',
            cell: e => <span className="whitespace-nowrap tabular-nums text-muted-foreground">{fmtDateTime(e.firstSeenAt)}</span>,
        },
    ];

    return (
        <div className="space-y-6">
            <PageHeader title="Hatalar" subtitle={data ? `${data.total.toLocaleString('tr-TR')} hata grubu` : undefined} />

            <div className="space-y-3">
                <Toolbar>
                    <Segmented label="Durum" value={status} options={STATUS_TABS} onChange={v => set({ status: v === 'open' ? null : v, page: null })} />
                    <SearchInput value={search} onChange={v => set({ q: v, page: null })} placeholder="Mesaj, tip veya yol ara" />
                    <FilterSelect label="Kaynak" value={source} onChange={v => set({ source: v, page: null })} options={SOURCE_OPTIONS} />
                    <CompanyFilter value={companyId} onChange={v => set({ customer: v, page: null })} />
                </Toolbar>

                <DataTable
                    columns={columns}
                    rows={data?.items}
                    rowKey={e => e.id}
                    loading={loading}
                    error={error}
                    onRetry={reload}
                    onRowClick={e => navigate(`/platform/errors/${e.id}`)}
                    filtered={filtered}
                    onClearFilters={() => set({ q: null, source: null, customer: null, page: null })}
                    empty={status === 'resolved'
                        ? { icon: CheckCircle2, title: 'Çözülmüş hata yok' }
                        : { icon: CheckCircle2, title: 'Açık hata yok', description: 'Yeni bir hata görüldüğünde burada gruplanır.' }}
                    minWidth={1000}
                    footer={data && data.total > 0 && (
                        <Pagination
                            page={page}
                            pageSize={pageSize}
                            total={data.total}
                            onPage={p => set({ page: p === 1 ? null : p })}
                            onPageSize={s => set({ size: s === 25 ? null : s, page: null })}
                        />
                    )}
                />
            </div>
        </div>
    );
}

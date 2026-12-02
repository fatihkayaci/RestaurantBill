import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ScrollText } from 'lucide-react';
import { platformService } from '@/features/platform/api/platformService';
import type { ActivityEntry, ActivityFilters, ActivityQuery } from '@/features/platform/api/types';
import CompanyFilter from '@/features/platform/components/CompanyFilter';
import {
    DataTable, FilterSelect, PageHeader, Pagination, Pill, SearchInput, Toolbar, type Column,
} from '@/features/platform/components/PlatformUi';
import { readPaging, useAsync, useDebouncedValue, useUrlParams } from '@/features/platform/lib/hooks';
import { fmtDateTime } from '@/features/platform/lib/format';
import { activityCategory, activitySeverity } from '@/features/platform/lib/labels';

export default function PlatformActivityPage() {
    const { get, set } = useUrlParams();
    const { page, pageSize } = readPaging(get);
    const companyId = get('customer');
    const severity = get('severity');
    const category = get('category');
    const search = get('q');
    const debouncedSearch = useDebouncedValue(search.trim());

    const [filters, setFilters] = useState<ActivityFilters>({ categories: [], severities: [] });
    useEffect(() => {
        let ignore = false;
        platformService.getActivityFilters().then(f => { if (!ignore) setFilters(f); }).catch(() => {});
        return () => { ignore = true; };
    }, []);

    const query: ActivityQuery = {
        companyId: companyId || undefined,
        severity: severity || undefined,
        category: category || undefined,
        search: debouncedSearch,
        page,
        pageSize,
    };
    const { data, error, loading, reload } = useAsync(JSON.stringify(query), () => platformService.getActivity(query));
    const filtered = !!(companyId || severity || category || debouncedSearch);

    const columns: Column<ActivityEntry>[] = [
        { key: 'time', header: 'Zaman', cell: a => <span className="whitespace-nowrap tabular-nums text-muted-foreground">{fmtDateTime(a.createdAt)}</span> },
        {
            key: 'company',
            header: 'Müşteri / şube',
            cell: a => (
                <div className="min-w-0">
                    {a.companyId
                        ? <Link to={`/platform/customers/${a.companyId}`} onClick={e => e.stopPropagation()} className="font-medium text-foreground hover:text-rb-accent hover:underline">{a.companyName ?? 'Müşteri'}</Link>
                        : <span className="text-muted-foreground">—</span>}
                    {a.branchName && <p className="mt-0.5 text-xs text-muted-foreground">{a.branchName}</p>}
                </div>
            ),
        },
        {
            key: 'category',
            header: 'Kategori',
            cell: a => { const c = activityCategory(a.category); return <Pill className={c.style}>{c.label}</Pill>; },
        },
        {
            key: 'severity',
            header: 'Önem',
            cell: a => { const s = activitySeverity(a.severity); return <Pill dot className={s.style}>{s.label}</Pill>; },
        },
        { key: 'actor', header: 'Kullanıcı', cell: a => <span className="whitespace-nowrap text-foreground">{a.actorName ?? '—'}</span> },
        {
            key: 'message',
            header: 'Detay',
            className: 'min-w-[280px]',
            cell: a => (
                <div>
                    <p className="text-foreground">{a.message}</p>
                    <p className="mt-0.5 font-mono text-xs text-muted-foreground">{a.action}</p>
                </div>
            ),
        },
    ];

    return (
        <div className="space-y-6">
            <PageHeader title="Hareketler" subtitle="Restoranların kendi işlem kayıtları (tüm müşteriler)." />

            <div className="space-y-3">
                <Toolbar>
                    <SearchInput value={search} onChange={v => set({ q: v, page: null })} placeholder="Kullanıcı veya mesaj ara" />
                    <CompanyFilter value={companyId} onChange={v => set({ customer: v, page: null })} />
                    <FilterSelect
                        label="Önem"
                        value={severity}
                        onChange={v => set({ severity: v, page: null })}
                        options={[{ value: '', label: 'Tüm önem dereceleri' }, ...filters.severities.map(s => ({ value: s, label: activitySeverity(s).label }))]}
                    />
                    <FilterSelect
                        label="Kategori"
                        value={category}
                        onChange={v => set({ category: v, page: null })}
                        options={[{ value: '', label: 'Tüm kategoriler' }, ...filters.categories.map(c => ({ value: c, label: activityCategory(c).label }))]}
                    />
                </Toolbar>

                <DataTable
                    columns={columns}
                    rows={data?.items}
                    rowKey={a => a.id}
                    loading={loading}
                    error={error}
                    onRetry={reload}
                    filtered={filtered}
                    onClearFilters={() => set({ q: null, customer: null, severity: null, category: null, page: null })}
                    empty={{ icon: ScrollText, title: 'Kayıt yok', description: 'Restoranlarda işlem yapıldıkça burada listelenir.' }}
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

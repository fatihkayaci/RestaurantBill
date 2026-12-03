import { useNavigate } from 'react-router-dom';
import { RbStore } from '@/components/icons';
import { platformService } from '@/features/platform/api/platformService';
import type { CompanyListItem, CompanyStatusFilter } from '@/features/platform/api/types';
import {
    DataTable, FilterSelect, PageHeader, Pagination, Pill, SearchInput, Toolbar, type Column,
} from '@/features/platform/components/PlatformUi';
import { readPaging, useAsync, useDebouncedValue, useNow, useUrlParams } from '@/features/platform/lib/hooks';
import { fmtDate, fmtRelative } from '@/features/platform/lib/format';
import { MEMBERSHIP_STATE_LABELS, MEMBERSHIP_STATE_STYLE } from '@/features/platform/lib/labels';

const STATUS_OPTIONS: { value: CompanyStatusFilter; label: string }[] = [
    { value: 'all', label: 'Tüm durumlar' },
    { value: 'active', label: 'Açık hesaplar' },
    { value: 'closed', label: 'Kapalı hesaplar' },
];

export default function PlatformCompaniesPage() {
    const navigate = useNavigate();
    const now = useNow();
    const { get, set } = useUrlParams();
    const { page, pageSize } = readPaging(get);
    const search = get('q');
    const debouncedSearch = useDebouncedValue(search.trim());
    const status = (STATUS_OPTIONS.some(o => o.value === get('status')) ? get('status') : 'all') as CompanyStatusFilter;

    const query = { search: debouncedSearch, status, page, pageSize };
    const { data, error, loading, reload } = useAsync(JSON.stringify(query), () => platformService.getCompanies(query));

    const filtered = debouncedSearch !== '' || status !== 'all';

    const columns: Column<CompanyListItem>[] = [
        {
            key: 'name',
            header: 'Müşteri',
            cell: c => (
                <div className="min-w-0">
                    <p className="font-medium text-foreground">{c.name}</p>
                    <p className="mt-0.5 font-mono text-xs text-muted-foreground">{c.slug ?? 'adres yok'}</p>
                </div>
            ),
        },
        {
            key: 'owner',
            header: 'Sahip',
            cell: c => (
                <div className="min-w-0">
                    <p className="text-foreground">{c.ownerName ?? '—'}</p>
                    {c.ownerEmail && <p className="mt-0.5 truncate text-xs text-muted-foreground">{c.ownerEmail}</p>}
                </div>
            ),
        },
        { key: 'phone', header: 'Telefon', cell: c => <span className="whitespace-nowrap tabular-nums text-foreground">{c.ownerPhone ?? '—'}</span> },
        { key: 'branches', header: 'Şube', align: 'right', className: 'font-medium text-foreground', cell: c => c.branchCount },
        {
            key: 'membership',
            header: 'Üyelik',
            cell: c => (
                <div className="space-y-1">
                    {c.closedAt
                        ? <Pill dot className="bg-rb-red-bg text-rb-red" title={c.deletionScheduledAt ? `${fmtDate(c.deletionScheduledAt)} tarihinde silinecek` : undefined}>Hesap kapalı</Pill>
                        : <Pill dot className={MEMBERSHIP_STATE_STYLE[c.membershipState]}>{MEMBERSHIP_STATE_LABELS[c.membershipState]}</Pill>}
                    {c.membershipEndsAt && <p className="text-xs tabular-nums text-muted-foreground">Bitiş {fmtDate(c.membershipEndsAt)}</p>}
                    {c.closedAt && c.deletionScheduledAt && <p className="text-xs text-rb-red">Silinme {fmtDate(c.deletionScheduledAt)}</p>}
                </div>
            ),
        },
        {
            key: 'lastOrder',
            header: 'Son sipariş',
            cell: c => <span className="whitespace-nowrap text-muted-foreground" title={c.lastOrderAt ? fmtDate(c.lastOrderAt) : undefined}>{fmtRelative(c.lastOrderAt, now, 'Hiç')}</span>,
        },
        { key: 'created', header: 'Kayıt', cell: c => <span className="whitespace-nowrap tabular-nums text-muted-foreground">{fmtDate(c.createdAt)}</span> },
    ];

    return (
        <div className="space-y-6">
            <PageHeader title="Müşteriler" subtitle={data ? `${data.total.toLocaleString('tr-TR')} müşteri` : undefined} />

            <div className="space-y-3">
                <Toolbar>
                    <SearchInput
                        value={search}
                        onChange={v => set({ q: v, page: null })}
                        placeholder="Ad, adres, sahip, e-posta veya telefon"
                        className="sm:w-80"
                    />
                    <FilterSelect
                        label="Hesap durumu"
                        value={status}
                        onChange={v => set({ status: v === 'all' ? null : v, page: null })}
                        options={STATUS_OPTIONS}
                    />
                </Toolbar>

                <DataTable
                    columns={columns}
                    rows={data?.items}
                    rowKey={c => c.id}
                    loading={loading}
                    error={error}
                    onRetry={reload}
                    onRowClick={c => navigate(`/platform/customers/${c.id}`)}
                    filtered={filtered}
                    onClearFilters={() => set({ q: null, status: null, page: null })}
                    empty={{ icon: RbStore, title: 'Henüz müşteri yok', description: 'Restoranlar kayıt oldukça burada listelenir.' }}
                    minWidth={980}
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

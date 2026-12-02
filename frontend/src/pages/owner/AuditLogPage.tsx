import { useEffect, useState } from 'react';
import { Search, SlidersHorizontal, ChevronsLeft, ChevronLeft, ChevronRight, ChevronsRight, ScrollText } from 'lucide-react';
import { EmptyState, EmptyStateRow, SearchEmptyState } from '@/components/ui/empty-state';
import { auditLogService } from '@/features/auditLogs/api/auditLogService';
import type { AuditLog } from '@/features/auditLogs/types';
import { branchService } from '@/features/branches/api/branchService';
import type { Branch } from '@/features/branches/types';
import { CATEGORY_LABELS, CATEGORY_STYLE, SEVERITY_LABELS, SEVERITY_STYLE } from '@/features/auditLogs/constants';
import { cn } from '@/lib/utils';
import { formatDateTime } from '@/lib/format';
import { getApiErrorMessage } from '@/lib/apiError';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input, NativeSelect } from '@/components/ui/input';
import { PageError } from '@/components/ui/page-state';
import { Skeleton } from '@/components/ui/skeleton';
import { DateInput } from '@/pages/reports/components/DateInput';
import { tdClass, thClass, trClass } from '@/pages/reports/components/ReportSection';

const getToday = () => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

// Mesaj "Restoran Sahibi masa adında yeni bir masa ekledi." diye geliyor; Kullanıcı sütunu aynı adı
// zaten gösterdiğinden baştaki adı atıp ilk harfi büyütüyoruz.
function detailWithoutActor(message: string, actorName?: string | null) {
    if (!actorName || !message.startsWith(actorName + ' ')) return message;
    const rest = message.slice(actorName.length + 1).trimStart();
    return rest.charAt(0).toLocaleUpperCase('tr-TR') + rest.slice(1);
}

export default function AuditLogPage() {
    const [logs, setLogs] = useState<AuditLog[]>([]);
    const [search, setSearch] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [filtersOpen, setFiltersOpen] = useState(false);
    const [categoryFilter, setCategoryFilter] = useState<number | 'all'>('all');
    const [severityFilter, setSeverityFilter] = useState<number | 'all'>('all');
    const [branchFilter, setBranchFilter] = useState<string | 'all'>('all');
    const [userFilter, setUserFilter] = useState<string | 'all'>('all');
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const [draftCategoryFilter, setDraftCategoryFilter] = useState<number | 'all'>('all');
    const [draftSeverityFilter, setDraftSeverityFilter] = useState<number | 'all'>('all');
    const [draftBranchFilter, setDraftBranchFilter] = useState<string | 'all'>('all');
    const [draftUserFilter, setDraftUserFilter] = useState<string | 'all'>('all');
    const [draftDateFrom, setDraftDateFrom] = useState('');
    const [draftDateTo, setDraftDateTo] = useState('');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [totalCount, setTotalCount] = useState(0);
    const [branches, setBranches] = useState<Branch[]>([]);
    const [actors, setActors] = useState<string[]>([]);

    useEffect(() => {
        const handle = setTimeout(() => setDebouncedSearch(search), 400);
        return () => clearTimeout(handle);
    }, [search]);

    useEffect(() => {
        branchService.getMyBranches().then(setBranches).catch(console.error);
        auditLogService.getActors().then(setActors).catch(console.error);
    }, []);

    // Request-key kalıbı: yüklenme durumu state'te tutulmaz, "son tamamlanan istek şu anki filtrelerle mi?"
    // sorusundan türetilir. Sayfa/filtre değişince requestKey değişir ve loading kendiliğinden true olur.
    // retry: "Tekrar dene" aynı filtrelerle isteği yeniden atar.
    const [retry, setRetry] = useState(0);
    const requestKey = JSON.stringify([page, pageSize, debouncedSearch, categoryFilter, severityFilter, branchFilter, userFilter, dateFrom, dateTo, retry]);
    const [loadedKey, setLoadedKey] = useState<string | null>(null);
    // Hata hangi isteğe aitse onunla tutulur: başarısız istek "Henüz kayıt yok" gibi görünmez.
    const [failure, setFailure] = useState<{ key: string; error: unknown } | null>(null);
    const loading = loadedKey !== requestKey;
    const loadError = !loading && failure?.key === requestKey ? failure.error : null;

    useEffect(() => {
        // Filtre hızlı değişirse geç dönen eski yanıt yeni listenin üstüne yazılmasın (ve loading'i bozmasın).
        let ignore = false;
        auditLogService.getAll({
            pageNumber: page,
            pageSize,
            search: debouncedSearch || undefined,
            category: categoryFilter === 'all' ? undefined : categoryFilter,
            severity: severityFilter === 'all' ? undefined : severityFilter,
            branchId: branchFilter === 'all' ? undefined : branchFilter,
            actorName: userFilter === 'all' ? undefined : userFilter,
            dateFrom: dateFrom || undefined,
            dateTo: dateTo || undefined,
        })
            .then(result => {
                if (ignore) return;
                setLogs(result.items);
                setTotalCount(result.totalCount);
                setFailure(null);
            })
            .catch(error => {
                console.error(error);
                if (!ignore) setFailure({ key: requestKey, error });
            })
            .finally(() => { if (!ignore) setLoadedKey(requestKey); });
        return () => { ignore = true; };
    }, [requestKey, page, pageSize, debouncedSearch, categoryFilter, severityFilter, branchFilter, userFilter, dateFrom, dateTo]);

    const activeFilterCount = [
        categoryFilter !== 'all',
        severityFilter !== 'all',
        branchFilter !== 'all',
        userFilter !== 'all',
        dateFrom !== '',
        dateTo !== '',
    ].filter(Boolean).length;

    const applyFilters = () => {
        setCategoryFilter(draftCategoryFilter);
        setSeverityFilter(draftSeverityFilter);
        setBranchFilter(draftBranchFilter);
        setUserFilter(draftUserFilter);
        setDateFrom(draftDateFrom);
        setDateTo(draftDateTo);
        setPage(1);
    };

    const hasActiveFilters = debouncedSearch.trim() !== '' || categoryFilter !== 'all' || severityFilter !== 'all'
        || branchFilter !== 'all' || userFilter !== 'all' || dateFrom !== '' || dateTo !== '';

    const clearFilters = () => {
        setCategoryFilter('all');
        setSeverityFilter('all');
        setBranchFilter('all');
        setUserFilter('all');
        setDateFrom('');
        setDateTo('');
        setDraftCategoryFilter('all');
        setDraftSeverityFilter('all');
        setDraftBranchFilter('all');
        setDraftUserFilter('all');
        setDraftDateFrom('');
        setDraftDateTo('');
        setPage(1);
    };

    const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
    const currentPage = page;

    const ready = !loading && loadError == null;

    const toggleFilters = () => {
        if (!filtersOpen) {
            setDraftCategoryFilter(categoryFilter);
            setDraftSeverityFilter(severityFilter);
            setDraftBranchFilter(branchFilter);
            setDraftUserFilter(userFilter);
            setDraftDateFrom(dateFrom);
            setDraftDateTo(dateTo);
        }
        setFiltersOpen(open => !open);
    };

    return (
        <div className="space-y-5">
            <PageHeader
                title="Denetim Kaydı"
                description={ready ? <span className="tabular-nums">{totalCount} kayıt</span> : undefined}
            />

            <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-64">
                    <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                    <Input
                        type="search"
                        aria-label="Kullanıcı veya mesaj ara"
                        className="pl-9"
                        placeholder="Kullanıcı veya mesaj ara..."
                        value={search}
                        onChange={e => {
                            setSearch(e.target.value);
                            setPage(1);
                        }}
                    />
                </div>

                <Button
                    variant="secondary"
                    size="lg"
                    onClick={toggleFilters}
                    aria-expanded={filtersOpen}
                    aria-controls="audit-filters"
                >
                    <SlidersHorizontal aria-hidden="true" />
                    Filtrele
                    {activeFilterCount > 0 && (
                        <Badge variant="solid" className="tabular-nums" aria-label={`${activeFilterCount} filtre etkin`}>
                            {activeFilterCount}
                        </Badge>
                    )}
                </Button>

                {activeFilterCount > 0 && (
                    <Button variant="ghost" size="lg" onClick={clearFilters} className="text-muted-foreground">
                        Filtreleri temizle
                    </Button>
                )}
            </div>

            {filtersOpen && (
                <Card id="audit-filters" className="flex-row flex-wrap items-end gap-3">
                    <Field label="Başlangıç">
                        <DateInput value={draftDateFrom} max={draftDateTo || getToday()} onChange={setDraftDateFrom} />
                    </Field>

                    <Field label="Bitiş">
                        <DateInput value={draftDateTo} min={draftDateFrom || undefined} max={getToday()} onChange={setDraftDateTo} />
                    </Field>

                    <Field label="Şube">
                        <NativeSelect size="sm" wrapperClassName="w-44" value={draftBranchFilter} onChange={e => setDraftBranchFilter(e.target.value)}>
                            <option value="all">Tüm Şubeler</option>
                            {branches.map(branch => (
                                <option key={branch.id} value={branch.id}>{branch.branchName}</option>
                            ))}
                        </NativeSelect>
                    </Field>

                    <Field label="Kategori">
                        <NativeSelect
                            size="sm"
                            wrapperClassName="w-44"
                            value={draftCategoryFilter}
                            onChange={e => setDraftCategoryFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))}
                        >
                            <option value="all">Tüm Kategoriler</option>
                            {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
                                <option key={value} value={value}>{label}</option>
                            ))}
                        </NativeSelect>
                    </Field>

                    <Field label="Önem">
                        <NativeSelect
                            size="sm"
                            wrapperClassName="w-48"
                            value={draftSeverityFilter}
                            onChange={e => setDraftSeverityFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))}
                        >
                            <option value="all">Tüm Önem Dereceleri</option>
                            {Object.entries(SEVERITY_LABELS).map(([value, label]) => (
                                <option key={value} value={value}>{label}</option>
                            ))}
                        </NativeSelect>
                    </Field>

                    <Field label="Kullanıcı">
                        <NativeSelect size="sm" wrapperClassName="w-44" value={draftUserFilter} onChange={e => setDraftUserFilter(e.target.value)}>
                            <option value="all">Tüm Kullanıcılar</option>
                            {actors.map(name => (
                                <option key={name} value={name}>{name}</option>
                            ))}
                        </NativeSelect>
                    </Field>

                    <Button variant="primary" size="default" onClick={applyFilters}>
                        Filtrele
                    </Button>
                </Card>
            )}

            {loadError != null ? (
                <PageError
                    title="Denetim kayıtları yüklenemedi"
                    message={getApiErrorMessage(loadError, 'Bağlantınızı kontrol edip tekrar deneyin.')}
                    onRetry={() => setRetry(n => n + 1)}
                />
            ) : (
            <Card padding="none" className="gap-0 overflow-hidden">
                <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-body">
                    <thead>
                        <tr className="border-b border-border">
                            <th className={thClass}>Zaman</th>
                            <th className={thClass}>Şube</th>
                            <th className={thClass}>Kategori</th>
                            <th className={thClass}>Önem</th>
                            <th className={thClass}>Kullanıcı</th>
                            <th className={thClass}>Detay</th>
                        </tr>
                    </thead>
                    <tbody aria-busy={loading || undefined}>
                        {loading ? (
                            Array.from({ length: Math.min(pageSize, 6) }, (_, i) => (
                                <tr key={i} className="border-b border-border last:border-0">
                                    <td colSpan={6} className="px-5 py-3.5">
                                        <Skeleton className="h-5 w-full" />
                                    </td>
                                </tr>
                            ))
                        ) : logs.length === 0 ? (
                            <EmptyStateRow colSpan={6}>
                                {hasActiveFilters ? (
                                    <SearchEmptyState
                                        bare
                                        query={debouncedSearch || undefined}
                                        noun="kayıt"
                                        onClear={() => { clearFilters(); setSearch(''); }}
                                        clearLabel="Filtreleri temizle"
                                    />
                                ) : (
                                    <EmptyState
                                        bare
                                        icon={ScrollText}
                                        title="Henüz kayıt yok"
                                        description="Kim neyi ne zaman değiştirdi burada listelenir. İlk işlemle birlikte dolmaya başlar."
                                    />
                                )}
                            </EmptyStateRow>
                        ) : (
                            logs.map(log => (
                                <tr key={log.id} className={cn(trClass, 'align-top')}>
                                    <td className={cn(tdClass, 'whitespace-nowrap text-muted-foreground tabular-nums')}>
                                        {formatDateTime(log.createdAt)}
                                    </td>
                                    <td className={cn(tdClass, 'text-muted-foreground')}>{log.branchName ?? '—'}</td>
                                    <td className={tdClass}>
                                        <span className={cn('inline-block rounded-full px-2 py-0.5 text-xs font-medium', CATEGORY_STYLE[log.category] ?? CATEGORY_STYLE[6])}>
                                            {CATEGORY_LABELS[log.category] ?? 'Bilinmiyor'}
                                        </span>
                                    </td>
                                    <td className={tdClass}>
                                        <span className={cn('inline-block rounded-full px-2 py-0.5 text-xs font-medium', SEVERITY_STYLE[log.severity] ?? SEVERITY_STYLE[1])}>
                                            {SEVERITY_LABELS[log.severity] ?? 'Bilgi'}
                                        </span>
                                    </td>
                                    <td className={cn(tdClass, 'font-medium whitespace-nowrap text-foreground')}>{log.actorName || '—'}</td>
                                    <td className={tdClass}>
                                        <p className="text-foreground">{detailWithoutActor(log.message, log.actorName)}</p>
                                        <p className="mt-0.5 text-xs text-muted-foreground">{log.action}</p>
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-3">
                    <div className="flex items-center gap-3 text-label text-muted-foreground tabular-nums">
                        <span>
                            {loading
                                ? 'Yükleniyor…'
                                : totalCount === 0
                                    ? '0 kayıt'
                                    : `${(currentPage - 1) * pageSize + 1}-${Math.min(currentPage * pageSize, totalCount)} / ${totalCount} kayıt`}
                        </span>
                        <NativeSelect
                            size="sm"
                            wrapperClassName="w-32"
                            aria-label="Sayfa başına kayıt"
                            value={pageSize}
                            onChange={e => {
                                setPageSize(Number(e.target.value));
                                setPage(1);
                            }}
                        >
                            {[10, 25, 50, 100].map(size => (
                                <option key={size} value={size}>{size} / sayfa</option>
                            ))}
                        </NativeSelect>
                    </div>

                    <div className="flex items-center gap-1">
                        <Button variant="secondary" size="icon" disabled={currentPage === 1} onClick={() => setPage(1)} aria-label="İlk sayfa">
                            <ChevronsLeft aria-hidden="true" />
                        </Button>
                        <Button variant="secondary" size="icon" disabled={currentPage === 1} onClick={() => setPage(Math.max(1, currentPage - 1))} aria-label="Önceki sayfa">
                            <ChevronLeft aria-hidden="true" />
                        </Button>
                        <span className="px-2 text-label whitespace-nowrap text-muted-foreground tabular-nums">
                            Sayfa {currentPage} / {totalPages}
                        </span>
                        <Button variant="secondary" size="icon" disabled={currentPage === totalPages} onClick={() => setPage(Math.min(totalPages, currentPage + 1))} aria-label="Sonraki sayfa">
                            <ChevronRight aria-hidden="true" />
                        </Button>
                        <Button variant="secondary" size="icon" disabled={currentPage === totalPages} onClick={() => setPage(totalPages)} aria-label="Son sayfa">
                            <ChevronsRight aria-hidden="true" />
                        </Button>
                    </div>
                </div>
            </Card>
            )}
        </div>
    );
}

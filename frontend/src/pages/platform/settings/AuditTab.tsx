import { RbHistory } from '@/components/icons';
import { platformService } from '@/features/platform/api/platformService';
import type { PanelAuditEntry } from '@/features/platform/api/types';
import { DataTable, Pagination, Pill, type Column } from '@/features/platform/components/PlatformUi';
import { readPaging, useAsync, useUrlParams } from '@/features/platform/lib/hooks';
import { fmtDateTime } from '@/features/platform/lib/format';
import { auditAction, targetTypeLabel } from '@/features/platform/lib/labels';

// before/after JSON ise okunur biçimde.
function pretty(value: string) {
    try {
        return JSON.stringify(JSON.parse(value), null, 2);
    } catch {
        return value;
    }
}

export default function AuditTab() {
    const { get, set } = useUrlParams();
    const { page, pageSize } = readPaging(get);
    const query = { page, pageSize };
    const { data, error, loading, reload } = useAsync(`audit:${page}:${pageSize}`, () => platformService.getAudit(query));

    const columns: Column<PanelAuditEntry>[] = [
        { key: 'time', header: 'Zaman', cell: a => <span className="whitespace-nowrap tabular-nums text-muted-foreground">{fmtDateTime(a.createdAt)}</span> },
        { key: 'admin', header: 'Yönetici', cell: a => <span className="whitespace-nowrap font-medium text-foreground">{a.adminName ?? '—'}</span> },
        {
            key: 'action',
            header: 'İşlem',
            cell: a => { const x = auditAction(a.action); return <Pill className={x.style} title={a.action}>{x.label}</Pill>; },
        },
        {
            key: 'target',
            header: 'Hedef',
            className: 'min-w-[220px]',
            cell: a => (
                <div className="space-y-1">
                    {a.targetName || a.targetType
                        ? <p className="text-foreground">{targetTypeLabel(a.targetType) && <span className="text-muted-foreground">{targetTypeLabel(a.targetType)}: </span>}{a.targetName ?? a.targetId ?? ''}</p>
                        : <span className="text-muted-foreground">—</span>}
                    {(a.before || a.after) && (
                        <details className="text-xs">
                            <summary className="w-max cursor-pointer rounded font-medium text-rb-accent underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Değişiklik</summary>
                            <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
                                {a.before && <div><p className="text-muted-foreground">Önce</p><pre className="mt-1 max-h-40 overflow-auto rounded-md border border-border bg-[var(--pf-head)] p-2 font-mono">{pretty(a.before)}</pre></div>}
                                {a.after && <div><p className="text-muted-foreground">Sonra</p><pre className="mt-1 max-h-40 overflow-auto rounded-md border border-border bg-[var(--pf-head)] p-2 font-mono">{pretty(a.after)}</pre></div>}
                            </div>
                        </details>
                    )}
                </div>
            ),
        },
        { key: 'ip', header: 'IP', cell: a => <span className="font-mono text-xs">{a.ip ?? '—'}</span> },
    ];

    return (
        <DataTable
            columns={columns}
            rows={data?.items}
            rowKey={a => a.id}
            loading={loading}
            error={error}
            onRetry={reload}
            empty={{ icon: RbHistory, title: 'Kayıt yok', description: 'Yöneticilerin paneldeki işlemleri burada listelenir.' }}
            minWidth={860}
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
    );
}

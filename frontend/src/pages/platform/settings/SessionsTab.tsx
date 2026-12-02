import { useState } from 'react';
import { toast } from 'sonner';
import { MonitorSmartphone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getApiErrorMessage } from '@/lib/apiError';
import { platformService } from '@/features/platform/api/platformService';
import type { PlatformSession } from '@/features/platform/api/types';
import { ConfirmDialog, DataTable, Pill, type Column } from '@/features/platform/components/PlatformUi';
import { useAsync, useNow } from '@/features/platform/lib/hooks';
import { describeUserAgent, fmtDateTime, fmtRelative } from '@/features/platform/lib/format';

export default function SessionsTab() {
    const now = useNow();
    const { data, error, loading, reload, refresh } = useAsync('sessions', platformService.getSessions);
    const [target, setTarget] = useState<PlatformSession | null>(null);

    const revoke = async () => {
        if (!target) return;
        try {
            await platformService.revokeSession(target.id);
            toast.success('Oturum kapatıldı');
            await refresh();
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Oturum kapatılamadı.'));
            throw err;
        }
    };

    const rows = data ? [...data].sort((a, b) => Number(b.isCurrent) - Number(a.isCurrent)) : undefined;

    const columns: Column<PlatformSession>[] = [
        {
            key: 'device',
            header: 'Cihaz',
            cell: s => (
                <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-foreground" title={s.userAgent ?? undefined}>{describeUserAgent(s.userAgent)}</span>
                    {s.isCurrent && <Pill dot className="bg-rb-green-bg text-rb-green">Bu cihaz</Pill>}
                </div>
            ),
        },
        { key: 'ip', header: 'IP', cell: s => <span className="font-mono text-xs">{s.ip ?? '—'}</span> },
        { key: 'created', header: 'Açılış', cell: s => <span className="whitespace-nowrap tabular-nums text-muted-foreground">{fmtDateTime(s.createdAt)}</span> },
        { key: 'used', header: 'Son kullanım', cell: s => <span className="whitespace-nowrap" title={fmtDateTime(s.lastUsedAt)}>{fmtRelative(s.lastUsedAt, now)}</span> },
        { key: 'expires', header: 'Bitiş', cell: s => <span className="whitespace-nowrap tabular-nums text-muted-foreground">{fmtDateTime(s.expiresAt)}</span> },
        {
            key: 'actions',
            header: <span className="sr-only">İşlem</span>,
            className: 'text-right',
            cell: s => s.isCurrent
                ? <span className="text-xs text-muted-foreground">Çıkış ile kapanır</span>
                : <Button size="sm" variant="danger-ghost" onClick={() => setTarget(s)}>Kapat</Button>,
        },
    ];

    return (
        <>
            <DataTable
                columns={columns}
                rows={rows}
                rowKey={s => s.id}
                loading={loading}
                error={error}
                onRetry={reload}
                empty={{ icon: MonitorSmartphone, title: 'Açık oturum yok' }}
                minWidth={820}
            />
            <ConfirmDialog
                open={!!target}
                onOpenChange={open => { if (!open) setTarget(null); }}
                danger
                title="Oturumu kapat"
                confirmLabel="Oturumu kapat"
                onConfirm={revoke}
                description={target && <p><strong className="text-foreground">{describeUserAgent(target.userAgent)}</strong> ({target.ip ?? 'IP yok'}) oturumu kapatılır; o cihazda yeniden giriş gerekir.</p>}
            />
        </>
    );
}

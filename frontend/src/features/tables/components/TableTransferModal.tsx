import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';
import { orderService } from '@/features/orders/api/orderService';
import type { Table } from '@/features/tables/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Modal, ModalBody, ModalHeader, ModalPanel } from '@/components/ui/modal';
import { cn } from '@/lib/utils';

interface Props {
    sourceTable: Table;
    tables: Table[];
    onClose: () => void;
    onDone: () => void;
}

// Dolu = turuncu (garson masa kartıyla aynı); Badge'de turuncu varyant yok, sınıfla verilir.
const STATUS_BADGE: Record<number, { label: string; variant: 'success' | 'warning' | 'neutral'; cls?: string }> = {
    1: { label: 'Boş', variant: 'success' },
    2: { label: 'Dolu', variant: 'neutral', cls: 'bg-rb-orange-bg text-rb-orange' },
    3: { label: 'Rezerve', variant: 'warning' },
    4: { label: 'Hizmet dışı', variant: 'neutral' },
};

const TRANSFER_MODE = { Move: 1, Merge: 2, Swap: 3 } as const;

export default function TableTransferModal({ sourceTable, tables, onClose, onDone }: Props) {
    const [confirmTarget, setConfirmTarget] = useState<Table | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [runningMode, setRunningMode] = useState<number | null>(null);

    const destinations = tables.filter(t => t.id !== sourceTable.id);
    const groupedByRegion = Object.values(
        destinations.reduce((acc, table) => {
            const key = table.regionId;
            if (!acc[key]) acc[key] = { regionName: table.regionName, tables: [] as Table[] };
            acc[key].tables.push(table);
            return acc;
        }, {} as Record<string, { regionName: string; tables: Table[] }>)
    );

    const runTransfer = async (destinationTableId: string, mode: 1 | 2 | 3) => {
        try {
            setSubmitting(true);
            setRunningMode(mode);
            await orderService.transferOrder(sourceTable.id, destinationTableId, mode);
            toast.success('Masa işlemi tamamlandı.');
            onDone();
        } catch (err: unknown) {
            const message = (err as { response?: { data?: { error?: string; message?: string } } })
                .response?.data?.error
                ?? (err as { response?: { data?: { error?: string; message?: string } } }).response?.data?.message
                ?? 'İşlem tamamlanamadı.';
            toast.error(message);
        } finally {
            setSubmitting(false);
            setRunningMode(null);
        }
    };

    const handleRowClick = (table: Table) => {
        if (submitting) return;
        if (table.status === 1) {
            void runTransfer(table.id, TRANSFER_MODE.Move);
        } else if (table.status === 2) {
            setConfirmTarget(table);
        }
    };

    return (
        <Modal onClose={onClose} closeOnOverlay={false} dirty={submitting} overlayClassName="z-80">
            <ModalPanel size="sm">
                <ModalHeader
                    title={confirmTarget ? `${confirmTarget.name} dolu` : 'Masayı Taşı'}
                    description={confirmTarget
                        ? `${sourceTable.name} masasındaki sipariş için ne yapmak istersiniz?`
                        : `${sourceTable.name} — hedef masa seçin`}
                    onClose={onClose}
                    closeDisabled={submitting}
                />
                <ModalBody>
                    {confirmTarget ? (
                        <>
                            <Button variant="ghost" size="sm" onClick={() => setConfirmTarget(null)} disabled={submitting} className="-ml-2 text-muted-foreground">
                                <ArrowLeft aria-hidden="true" />
                                Başka masa seç
                            </Button>
                            <div className="flex flex-col gap-2">
                                <Button
                                    variant="primary"
                                    size="lg"
                                    onClick={() => runTransfer(confirmTarget.id, TRANSFER_MODE.Merge)}
                                    disabled={submitting}
                                    loading={runningMode === TRANSFER_MODE.Merge}
                                    className="w-full"
                                >
                                    Siparişlerimi Taşı
                                </Button>
                                <Button
                                    variant="secondary"
                                    size="lg"
                                    onClick={() => runTransfer(confirmTarget.id, TRANSFER_MODE.Swap)}
                                    disabled={submitting}
                                    loading={runningMode === TRANSFER_MODE.Swap}
                                    className="w-full"
                                >
                                    Masaları Değiştir
                                </Button>
                            </div>
                        </>
                    ) : (
                        <>
                            {groupedByRegion.map(group => (
                                <section key={group.regionName} className="space-y-1.5">
                                    <h3 className="text-label font-semibold text-muted-foreground">{group.regionName}</h3>
                                    <div className="grid grid-cols-2 gap-2">
                                        {group.tables.map(table => {
                                            const badge = STATUS_BADGE[table.status];
                                            const disabled = table.status === 3 || table.status === 4 || submitting;
                                            return (
                                                // Hedef masa: tıklanabilir yüzey (elle düğme, odak halkalı).
                                                <button
                                                    key={table.id}
                                                    type="button"
                                                    onClick={() => handleRowClick(table)}
                                                    disabled={disabled}
                                                    className={cn(
                                                        'flex min-h-11 items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                                                        disabled ? 'cursor-not-allowed opacity-40' : 'cursor-pointer hover:bg-muted'
                                                    )}
                                                >
                                                    <span className="truncate text-body font-medium text-foreground">{table.name}</span>
                                                    {badge && <Badge variant={badge.variant} className={badge.cls}>{badge.label}</Badge>}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </section>
                            ))}
                            {destinations.length === 0 && (
                                <p className="py-6 text-center text-body text-muted-foreground">Başka masa bulunmuyor.</p>
                            )}
                        </>
                    )}
                </ModalBody>
            </ModalPanel>
        </Modal>
    );
}

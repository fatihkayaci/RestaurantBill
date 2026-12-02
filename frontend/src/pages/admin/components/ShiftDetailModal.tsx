import { useMemo, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { shiftService } from '@/features/cashier/api/shiftService';
import type { PaymentMethod, ShiftSummary, ShiftTransaction } from '@/features/cashier/types';
import { formatTime, formatTL } from '@/lib/format';
import { useLoader } from '@/lib/useLoader';
import { Modal, ModalHeader, ModalPanel } from '@/components/ui/modal';
import { QueryState } from '@/components/ui/query-state';
import { Skeleton } from '@/components/ui/skeleton';

interface Props {
    shift: { id: string; cashRegisterName: string };
    onClose: () => void;
}

const METHOD_ORDER: PaymentMethod[] = [2, 1, 3, 4];
const METHOD_LABELS: Record<PaymentMethod, string> = { 1: 'Kart', 2: 'Nakit', 3: 'QR', 4: 'IBAN' };

const sectionTitle = 'mb-2 text-xs font-semibold tracking-widest text-muted-foreground uppercase';

export default function ShiftDetailModal({ shift, onClose }: Props) {
    const [summary, setSummary] = useState<ShiftSummary | null>(null);
    const [transactions, setTransactions] = useState<ShiftTransaction[] | null>(null);

    const load = useLoader(async () => {
        const [summaryData, transactionsData] = await Promise.all([
            shiftService.getShiftSummary(shift.id),
            shiftService.getShiftTransactions(shift.id),
        ]);
        setSummary(summaryData);
        setTransactions(transactionsData);
    }, shift.id);

    // Kasiyer bazlı kırılım: ödemeyi kim aldıysa ona göre grupla (Payment.UserId'den gelir).
    const byCashier = useMemo(() => {
        if (!transactions) return [];
        const map = new Map<string, { name: string; count: number; amount: number }>();
        for (const t of transactions) {
            const name = t.paidByUserName || 'Bilinmiyor';
            const entry = map.get(name) ?? { name, count: 0, amount: 0 };
            entry.count += 1;
            entry.amount += t.amount;
            map.set(name, entry);
        }
        return Array.from(map.values()).sort((a, b) => b.amount - a.amount);
    }, [transactions]);

    return (
        <Modal onClose={onClose} closeOnOverlay={false}>
            <ModalPanel size="lg">
                <ModalHeader
                    title="Vardiya detayı"
                    description={`${shift.cashRegisterName}${summary ? ` · ${formatTime(summary.openedAt)}'den beri` : ''}`}
                    onClose={onClose}
                />

                <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
                    <QueryState
                        state={load}
                        errorTitle="Vardiya detayı alınamadı"
                        loading={
                            <div role="status" aria-label="Yükleniyor" className="space-y-3">
                                {[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-5" />)}
                                <Skeleton className="h-12 rounded-lg" />
                                <Skeleton className="h-24 rounded-lg" />
                            </div>
                        }
                    >
                        {() => summary && transactions && (
                            <div className="space-y-5">
                                <dl className="flex flex-col gap-1.5 text-body">
                                    {METHOD_ORDER.map(method => {
                                        const item = summary.breakdown.find(b => b.method === method);
                                        return (
                                            <div key={method} className="flex items-center justify-between">
                                                <dt className="text-muted-foreground">
                                                    {METHOD_LABELS[method]}{item ? ` · ${item.count} işlem` : ''}
                                                </dt>
                                                <dd className="font-medium text-foreground tabular-nums">{formatTL(item?.amount ?? 0)}</dd>
                                            </div>
                                        );
                                    })}
                                </dl>

                                <div className="flex items-center justify-between border-t border-dashed border-border pt-3">
                                    <span className="text-body font-semibold text-foreground">Toplam ciro</span>
                                    <span className="font-serif text-title font-bold text-foreground tabular-nums">{formatTL(summary.total)}</span>
                                </div>

                                <div className="flex items-center justify-between gap-3 rounded-lg bg-muted px-4 py-3">
                                    <span className="text-label text-muted-foreground">Kasada olması gereken nakit</span>
                                    <span className="font-serif text-title font-bold text-foreground tabular-nums">{formatTL(summary.expectedCashInRegister ?? 0)}</span>
                                </div>

                                {summary.openTablesCount > 0 && (
                                    <p className="flex items-center gap-1.5 text-body text-rb-amber">
                                        <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
                                        {summary.openTablesCount} masanın hesabı hâlâ açık
                                    </p>
                                )}

                                <section>
                                    <h3 className={sectionTitle}>Kasiyer bazlı kırılım</h3>
                                    {byCashier.length === 0 ? (
                                        <p className="text-body text-muted-foreground">Henüz işlem yok.</p>
                                    ) : (
                                        <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border">
                                            {byCashier.map(c => (
                                                <li key={c.name} className="flex items-center justify-between gap-3 px-3 py-2 text-body">
                                                    <span className="truncate text-foreground">{c.name}</span>
                                                    <span className="shrink-0 text-label text-muted-foreground tabular-nums">{c.count} işlem</span>
                                                    <span className="shrink-0 font-semibold text-foreground tabular-nums">{formatTL(c.amount)}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </section>

                                <section>
                                    <h3 className={sectionTitle}>İşlemler ({transactions.length})</h3>
                                    {transactions.length === 0 ? (
                                        <p className="text-body text-muted-foreground">Henüz işlem yok.</p>
                                    ) : (
                                        <ul className="divide-y divide-border">
                                            {transactions.map(t => (
                                                <li key={t.id} className="flex items-center justify-between gap-3 py-2.5">
                                                    <div className="min-w-0">
                                                        <p className="truncate text-body font-medium text-foreground">{t.tableName || 'Masa —'}</p>
                                                        <p className="truncate text-label text-muted-foreground">
                                                            <span className="tabular-nums">{formatTime(t.createdAt)}</span> · {METHOD_LABELS[t.method]} · {t.paidByUserName || '—'}
                                                        </p>
                                                    </div>
                                                    <span className="shrink-0 text-body font-semibold text-foreground tabular-nums">{formatTL(t.amount)}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </section>
                            </div>
                        )}
                    </QueryState>
                </div>
            </ModalPanel>
        </Modal>
    );
}

import { useState } from 'react';
import { toast } from 'sonner';
import { shiftService } from '@/features/cashier/api/shiftService';
import { parseCountedCash } from '@/features/cashier/paymentMath';
import type { PaymentMethod, Shift, ShiftSummary } from '@/features/cashier/types';
import { useActiveShift } from '@/features/cashier/context/activeShiftStore';
import { getApiErrorMessage } from '@/lib/apiError';
import { formatTL, formatTime } from '@/lib/format';
import { useLoader } from '@/lib/useLoader';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Modal, ModalBody, ModalFooter, ModalHeader, ModalPanel } from '@/components/ui/modal';
import { PageError } from '@/components/ui/page-state';
import { Skeleton } from '@/components/ui/skeleton';
import UnsettledCourierCashWarning from './UnsettledCourierCashWarning';

interface Props {
    onClose: () => void;
    onShiftClosed: () => void;
}

const METHOD_ORDER: PaymentMethod[] = [2, 1, 3, 4];
const METHOD_LABELS: Record<PaymentMethod, string> = { 1: 'Kart', 2: 'Nakit', 3: 'QR', 4: 'IBAN' };

function Row({ label, value, className }: { label: string; value: string; className?: string }) {
    return (
        <div className="flex items-center justify-between gap-3 text-body">
            <span className="text-muted-foreground">{label}</span>
            <span className={cn('font-medium tabular-nums text-foreground', className)}>{value}</span>
        </div>
    );
}

export default function EndShiftModal({ onClose, onShiftClosed }: Props) {
    const { shift } = useActiveShift();
    const [countedAmount, setCountedAmount] = useState('');
    const [countError, setCountError] = useState<string | null>(null);
    const [summary, setSummary] = useState<ShiftSummary | null>(null);
    // Hangi düğmeyle kapatılıyor: döner simge o düğmede çıkar.
    const [submittingMode, setSubmittingMode] = useState<'report' | 'plain' | null>(null);
    const submitting = submittingMode !== null;
    const [now] = useState(() => new Date().toISOString());
    // Kapanıştan sonra dolar; beklenen tutar ve fark kör sayım bittikten sonra buradan gösterilir.
    const [closedShift, setClosedShift] = useState<Shift | null>(null);
    const closedAt = closedShift?.closedAt ?? null;

    const load = useLoader(async () => {
        if (!shift) return;
        setSummary(await shiftService.getShiftSummary(shift.id));
    }, shift?.id ?? '');

    const handleCloseShift = async (showReport: boolean) => {
        if (!summary) return;
        const amount = parseCountedCash(countedAmount);
        if (amount === null) {
            setCountError('Kasadaki nakdi sayıp geçerli bir tutar yazın (ör. 1250,50).');
            return;
        }
        setSubmittingMode(showReport ? 'report' : 'plain');
        try {
            const closed = await shiftService.closeShift(summary.shiftId, amount);
            toast.success('Gün kapatıldı.');
            if (showReport) {
                setClosedShift(closed);
            } else {
                onShiftClosed();
            }
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Gün kapatılamadı.'));
        } finally {
            setSubmittingMode(null);
        }
    };

    const orderedBreakdown = summary
        ? METHOD_ORDER
            .map(method => summary.breakdown.find(b => b.method === method))
            .filter((b): b is NonNullable<typeof b> => !!b)
        : [];

    const diff = closedShift?.difference ?? 0;
    const ready = !!shift && load.status === 'ready' && !!summary;

    const description = summary
        ? `${formatTime(summary.openedAt)} — ${formatTime(closedAt ?? now)} · ${shift?.openedByUserName ?? ''}`
        : shift?.openedByUserName;

    return (
        // Yazılmış sayım ya da kapanmış gün varken dışarı dokunma ve Escape kapatmaz; gün kapandıysa yalnız "Tamam".
        <Modal onClose={onClose} closeOnOverlay={false} dirty={countedAmount !== '' || submitting || !!closedAt}>
            <ModalPanel size="sm">
                <ModalHeader
                    title={closedAt ? 'Gün sonu özeti' : 'Günü kapat'}
                    description={description}
                    onClose={closedAt ? undefined : onClose}
                    closeDisabled={submitting}
                />

                <ModalBody>
                    {!shift ? (
                        <p className="text-center text-body text-rb-red">Açık bir vardiyanız bulunamadı.</p>
                    ) : load.status === 'error' ? (
                        <PageError
                            title="Vardiya özeti yüklenemedi"
                            onRetry={() => void load.reload()}
                            retrying={load.refreshing}
                            className="py-6"
                        />
                    ) : !ready ? (
                        <div role="status" aria-label="Yükleniyor" className="space-y-3">
                            {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-5" />)}
                            <Skeleton className="mt-4 h-8" />
                            <Skeleton className="mt-4 h-12 rounded-lg" />
                        </div>
                    ) : closedAt ? (
                        <>
                            <div className="flex flex-col gap-2.5">
                                <Row label="İşlem sayısı" value={String(summary.transactionCount)} />
                                {orderedBreakdown.map(item => (
                                    <Row key={item.method} label={`${METHOD_LABELS[item.method]} (${item.count})`} value={formatTL(item.amount)} />
                                ))}
                            </div>

                            <div className="flex items-center justify-between border-t border-dashed border-border pt-4">
                                <span className="font-semibold text-foreground">Vardiya toplamı</span>
                                <span className="font-serif text-heading font-bold tabular-nums text-foreground">{formatTL(summary.total)}</span>
                            </div>

                            <div className="flex flex-col gap-2.5 border-t border-dashed border-border pt-4">
                                <Row label="Kasada olması gereken nakit" value={formatTL(closedShift!.expectedClosingBalance)} />
                                <Row label="Kasada sayılan nakit" value={formatTL(closedShift!.countedClosingBalance ?? 0)} />
                                <Row
                                    label="Fark"
                                    value={diff === 0 ? 'Fark yok' : diff < 0 ? `-${formatTL(Math.abs(diff))}` : `+${formatTL(diff)}`}
                                    className={cn('font-semibold', diff < 0 ? 'text-rb-red' : diff > 0 ? 'text-rb-amber' : 'text-rb-green')}
                                />
                            </div>
                        </>
                    ) : (
                        <>
                            {summary.openTablesCount > 0 && (
                                <p role="alert" className="rounded-xl bg-rb-amber-bg px-4 py-3 text-body text-rb-amber">
                                    {summary.openTablesCount} masanın hesabı hâlâ açık. Günü kapatmadan önce kapatmanız önerilir.
                                </p>
                            )}
                            <UnsettledCourierCashWarning couriers={summary.couriersWithUnsettledCash} className="" />

                            <div className="flex flex-col gap-2.5">
                                <Row label="Vardiya başlangıcı" value={formatTime(summary.openedAt)} />
                                <Row label="İşlem sayısı" value={String(summary.transactionCount)} />
                                {orderedBreakdown.map(item => (
                                    <Row key={item.method} label={`${METHOD_LABELS[item.method]} (${item.count})`} value={formatTL(item.amount)} />
                                ))}
                            </div>

                            <div className="flex items-center justify-between border-t border-dashed border-border pt-4">
                                <span className="font-semibold text-foreground">Vardiya toplamı</span>
                                <span className="font-serif text-heading font-bold tabular-nums text-foreground">{formatTL(summary.total)}</span>
                            </div>

                            <Field
                                label="Kasada sayılan nakit"
                                hint="Kasadaki nakdi sayıp yazın. Beklenen tutar ve fark, günü kapattıktan sonra gün sonu özetinde görünür."
                                error={countError}
                                required
                            >
                                <Input
                                    size="touch"
                                    type="text"
                                    inputMode="decimal"
                                    autoComplete="off"
                                    value={countedAmount}
                                    onChange={e => { setCountedAmount(e.target.value.replace(/[^\d.,\s]/g, '')); setCountError(null); }}
                                    placeholder="Ör. 1250,50"
                                    disabled={submitting}
                                    className="tabular-nums"
                                />
                            </Field>
                        </>
                    )}
                </ModalBody>

                {ready && (
                    <ModalFooter className="sm:flex-col-reverse sm:items-stretch">
                        {closedAt ? (
                            <Button variant="primary" size="touch" onClick={onShiftClosed} className="w-full">
                                Tamam
                            </Button>
                        ) : (
                            <>
                                <Button variant="secondary" size="touch" onClick={() => void handleCloseShift(false)} loading={submittingMode === 'plain'} disabled={submitting} className="w-full">
                                    Günü kapat
                                </Button>
                                <Button variant="danger" size="touch" onClick={() => void handleCloseShift(true)} loading={submittingMode === 'report'} disabled={submitting} className="w-full">
                                    Günü kapat, özeti göster
                                </Button>
                            </>
                        )}
                    </ModalFooter>
                )}
            </ModalPanel>
        </Modal>
    );
}

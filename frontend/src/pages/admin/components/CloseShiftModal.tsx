import { useState } from 'react';
import { toast } from 'sonner';
import { shiftService } from '@/features/cashier/api/shiftService';
import type { PaymentMethod, ShiftSummary } from '@/features/cashier/types';
import { getApiErrorMessage } from '@/lib/apiError';
import { formatTime, formatTL } from '@/lib/format';
import { useLoader } from '@/lib/useLoader';
import { Modal, ModalFooter, ModalHeader, ModalPanel } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { QueryState } from '@/components/ui/query-state';
import { Skeleton } from '@/components/ui/skeleton';
import UnsettledCourierCashWarning from '@/pages/cashier/components/UnsettledCourierCashWarning';

interface Props {
    shift: { id: string; cashRegisterName: string };
    onClose: () => void;
    onClosed: () => void;
}

const METHOD_ORDER: PaymentMethod[] = [2, 1, 3, 4];
const METHOD_LABELS: Record<PaymentMethod, string> = { 1: 'Kart', 2: 'Nakit', 3: 'QR', 4: 'IBAN' };

// Sayım alanı metin (Türkçe virgül çalışsın): "1250,50" → 1250.5. Boşsa NaN.
const parseCount = (text: string) => (text.trim() === '' ? NaN : Number(text.replace(/\s/g, '').replace(',', '.')));

// Sayım farkı: renk + metin birlikte ("Fark yok", "50 ₺ eksik").
function CountDiff({ diff }: { diff: number }) {
    return (
        <p aria-live="polite" className={`text-label font-medium ${diff < 0 ? 'text-rb-red' : diff > 0 ? 'text-rb-amber' : 'text-rb-green'}`}>
            {diff === 0 ? 'Fark yok.' : diff < 0 ? `${formatTL(Math.abs(diff))} eksik` : `${formatTL(diff)} fazla`}
        </p>
    );
}

export default function CloseShiftModal({ shift, onClose, onClosed }: Props) {
    const [countedAmount, setCountedAmount] = useState('');
    const [countError, setCountError] = useState<string | null>(null);
    const [note, setNote] = useState('');
    const [summary, setSummary] = useState<ShiftSummary | null>(null);
    const [submitting, setSubmitting] = useState(false);

    const load = useLoader(async () => { setSummary(await shiftService.getShiftSummary(shift.id)); }, shift.id);

    const orderedBreakdown = summary
        ? METHOD_ORDER
            .map(method => summary.breakdown.find(b => b.method === method))
            .filter((b): b is NonNullable<typeof b> => !!b)
        : [];

    const countedNum = parseCount(countedAmount);
    const hasValidCounted = !Number.isNaN(countedNum);
    const diff = summary && hasValidCounted ? countedNum - (summary.expectedCashInRegister ?? 0) : 0;

    const handleCloseWithCount = async () => {
        if (!summary) return;
        if (!hasValidCounted || countedNum < 0) {
            setCountError('Geçerli bir sayım tutarı girin.');
            return;
        }
        setCountError(null);
        setSubmitting(true);
        try {
            await shiftService.closeShift(summary.shiftId, countedNum, note || undefined);
            toast.success('Gün kapatıldı.');
            onClosed();
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Gün kapatılamadı.'));
        } finally {
            setSubmitting(false);
        }
    };

    const handleCloseWithoutCount = async () => {
        setSubmitting(true);
        try {
            await shiftService.closeShiftWithoutCount(shift.id);
            toast.success('Gün sayım yapılmadan kapatıldı, sayım sonradan girilebilir.');
            onClosed();
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Gün kapatılamadı.'));
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Modal onClose={onClose} closeOnOverlay={false} dirty={countedAmount !== '' || note !== ''}>
            <ModalPanel size="sm">
                <ModalHeader title="Günü kapat" description={shift.cashRegisterName} onClose={onClose} closeDisabled={submitting} />

                <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
                    <QueryState
                        state={load}
                        errorTitle="Vardiya özeti alınamadı"
                        loading={
                            <div role="status" aria-label="Yükleniyor" className="space-y-3">
                                {[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-5" />)}
                                <Skeleton className="h-12 rounded-lg" />
                            </div>
                        }
                    >
                        {() => summary && (
                            <>
                                {summary.openTablesCount > 0 && (
                                    <div role="status" className="rounded-lg bg-rb-amber-bg px-4 py-3">
                                        <p className="text-body text-rb-amber">
                                            {summary.openTablesCount} masanın hesabı hâlâ açık. Kapatmadan önce kontrol etmeniz önerilir.
                                        </p>
                                    </div>
                                )}
                                <UnsettledCourierCashWarning couriers={summary.couriersWithUnsettledCash} />

                                <dl className="mt-4 flex flex-col gap-2.5 text-body">
                                    <div className="flex items-center justify-between">
                                        <dt className="text-muted-foreground">Vardiya başlangıcı</dt>
                                        <dd className="font-medium text-foreground tabular-nums">{formatTime(summary.openedAt)}</dd>
                                    </div>
                                    <div className="flex items-center justify-between">
                                        <dt className="text-muted-foreground">İşlem sayısı</dt>
                                        <dd className="font-medium text-foreground tabular-nums">{summary.transactionCount}</dd>
                                    </div>
                                    {orderedBreakdown.map(item => (
                                        <div key={item.method} className="flex items-center justify-between">
                                            <dt className="text-muted-foreground">{METHOD_LABELS[item.method]} ({item.count})</dt>
                                            <dd className="font-medium text-foreground tabular-nums">{formatTL(item.amount)}</dd>
                                        </div>
                                    ))}
                                </dl>

                                <div className="mt-4 flex items-center justify-between border-t border-dashed border-border pt-4">
                                    <span className="text-body font-semibold text-foreground">Vardiya toplamı</span>
                                    <span className="font-serif text-heading font-bold text-foreground tabular-nums">{formatTL(summary.total)}</span>
                                </div>

                                <div className="mt-2 flex items-center justify-between gap-3 rounded-lg bg-muted px-4 py-3">
                                    <span className="text-label text-muted-foreground">Kasada olması gereken nakit</span>
                                    <span className="font-serif text-title font-bold text-foreground tabular-nums">{formatTL(summary.expectedCashInRegister ?? 0)}</span>
                                </div>

                                <div className="mt-5 space-y-2">
                                    <Field label="Kasada sayılan nakit" error={countError}>
                                        <Input
                                            type="text"
                                            inputMode="decimal"
                                            size="touch"
                                            className="tabular-nums"
                                            value={countedAmount}
                                            onChange={e => { setCountedAmount(e.target.value); setCountError(null); }}
                                            placeholder="Sayım tutarı..."
                                            autoFocus
                                        />
                                    </Field>
                                    {hasValidCounted && !countError && <CountDiff diff={diff} />}
                                    <Input
                                        type="text"
                                        aria-label="Not"
                                        value={note}
                                        onChange={e => setNote(e.target.value)}
                                        placeholder="Not (isteğe bağlı)"
                                    />
                                </div>
                            </>
                        )}
                    </QueryState>
                </div>

                {load.status === 'ready' && summary && (
                    <ModalFooter className="sm:flex-col-reverse sm:items-stretch sm:justify-start sm:gap-2">
                        <Button variant="secondary" size="touch" onClick={handleCloseWithoutCount} disabled={submitting}>
                            Saymadan kapat (sayım sonra girilir)
                        </Button>
                        <Button variant="primary" size="touch" onClick={handleCloseWithCount} loading={submitting}>
                            Günü kapat
                        </Button>
                    </ModalFooter>
                )}
            </ModalPanel>
        </Modal>
    );
}

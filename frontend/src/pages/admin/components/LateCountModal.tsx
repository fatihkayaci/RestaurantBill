import { useState } from 'react';
import { toast } from 'sonner';
import { shiftService } from '@/features/cashier/api/shiftService';
import type { Shift } from '@/features/cashier/types';
import { getApiErrorMessage } from '@/lib/apiError';
import { formatTL } from '@/lib/format';
import { Modal, ModalBody, ModalFooter, ModalHeader, ModalPanel } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';

interface Props {
    shift: Shift;
    onClose: () => void;
    onCounted: () => void;
}

// Sayım alanı metin (Türkçe virgül çalışsın): "1250,50" → 1250.5. Boşsa NaN.
const parseCount = (text: string) => (text.trim() === '' ? NaN : Number(text.replace(/\s/g, '').replace(',', '.')));

export default function LateCountModal({ shift, onClose, onCounted }: Props) {
    const [countedAmount, setCountedAmount] = useState('');
    const [countError, setCountError] = useState<string | null>(null);
    const [note, setNote] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const countedNum = parseCount(countedAmount);
    const hasValidCounted = !Number.isNaN(countedNum);
    const diff = hasValidCounted ? countedNum - shift.expectedClosingBalance : 0;

    const handleSubmit = async () => {
        if (!hasValidCounted || countedNum < 0) {
            setCountError('Geçerli bir sayım tutarı girin.');
            return;
        }
        setCountError(null);
        setSubmitting(true);
        try {
            await shiftService.applyLateCount(shift.id, countedNum, note || undefined);
            toast.success('Gün kapanış sayımıyla kapatıldı.');
            onCounted();
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Sayım kaydedilemedi.'));
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Modal onClose={onClose} closeOnOverlay={false} dirty={countedAmount !== '' || note !== ''}>
            <ModalPanel size="sm">
                <ModalHeader
                    title="Günü kapat"
                    description={`${shift.cashRegisterName} — sayımsız kapanmıştı, kapanış sayımını girin`}
                    onClose={onClose}
                    closeDisabled={submitting}
                />

                <ModalBody>
                    <div className="flex items-center justify-between gap-3 rounded-lg bg-muted px-4 py-3">
                        <span className="text-label text-muted-foreground">Beklenen (kapanış anı)</span>
                        <span className="font-serif text-title font-bold text-foreground tabular-nums">{formatTL(shift.expectedClosingBalance)}</span>
                    </div>

                    <div className="space-y-2">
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
                        {hasValidCounted && !countError && (
                            <p aria-live="polite" className={`text-label font-medium ${diff < 0 ? 'text-rb-red' : diff > 0 ? 'text-rb-amber' : 'text-rb-green'}`}>
                                {diff === 0 ? 'Fark yok.' : diff < 0 ? `${formatTL(Math.abs(diff))} eksik` : `${formatTL(diff)} fazla`}
                            </p>
                        )}
                        <Input
                            type="text"
                            aria-label="Not"
                            value={note}
                            onChange={e => setNote(e.target.value)}
                            placeholder="Not (isteğe bağlı)"
                        />
                    </div>
                </ModalBody>

                <ModalFooter>
                    <Button variant="primary" size="touch" className="w-full" onClick={handleSubmit} loading={submitting}>
                        Günü kapat
                    </Button>
                </ModalFooter>
            </ModalPanel>
        </Modal>
    );
}

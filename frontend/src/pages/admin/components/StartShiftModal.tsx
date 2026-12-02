import { useState } from 'react';
import { Info } from 'lucide-react';
import { toast } from 'sonner';
import { shiftService } from '@/features/cashier/api/shiftService';
import { userService } from '@/features/users/api/userService';
import type { ShiftStartCandidate } from '@/features/cashier/types';
import type { User } from '@/features/users/types';
import { getApiErrorMessage } from '@/lib/apiError';
import { formatAmount } from '@/lib/format';
import { useLoader } from '@/lib/useLoader';
import { cn } from '@/lib/utils';
import { Modal, ModalBody, ModalFooter, ModalHeader, ModalPanel } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { cardVariants } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input, NativeSelect } from '@/components/ui/input';
import { InlineError } from '@/components/ui/page-state';

interface Props {
    candidate: ShiftStartCandidate;
    onClose: () => void;
    onStarted: () => void;
}

const CASHIER_ROLE = 3;
const ADMIN_ROLE = 1;

// Sayım alanı metin (Türkçe virgül çalışsın): "1250,50" → 1250.5. Boşsa NaN.
const parseCount = (text: string) => (text.trim() === '' ? NaN : Number(text.replace(/\s/g, '').replace(',', '.')));

// Günü yalnızca yönetici başlatır: kasayı bir kasiyere atar (varsayılan) ya da kendi adına başlatır
// (butik yer: sahip = kasiyer). Kasiyer atanmadan kasiyer ekranı kilitli kalır. Tasarım: canvas "Vardiyalar".
export default function StartShiftModal({ candidate, onClose, onStarted }: Props) {
    const [mode, setMode] = useState<'me' | 'for'>('for');
    const [staff, setStaff] = useState<User[]>([]);
    const [forUserId, setForUserId] = useState('');
    const [counted, setCounted] = useState('');
    const [errors, setErrors] = useState<{ user?: string; count?: string }>({});
    const [submitting, setSubmitting] = useState(false);

    // Kasiyer listesi gelmezse seçim kutusu boş kalmaz: altında "alınamadı · Tekrar dene" çıkar.
    const staffLoad = useLoader(async () => {
        const users = await userService.getUsersByRestaurantId();
        setStaff(users.filter(u => u.isActive && (u.role === CASHIER_ROLE || u.role === ADMIN_ROLE)));
    });

    const handleSubmit = async () => {
        const nextErrors: { user?: string; count?: string } = {};
        let countedAmount: number | undefined;
        if (candidate.requiresCount) {
            countedAmount = parseCount(counted);
            if (Number.isNaN(countedAmount) || countedAmount < 0) nextErrors.count = 'Geçerli bir sayım tutarı girin.';
        }
        if (mode === 'for' && !forUserId) nextErrors.user = 'Günü atayacağınız kasiyeri seçin.';
        setErrors(nextErrors);
        if (nextErrors.user || nextErrors.count) return;
        setSubmitting(true);
        try {
            await shiftService.openShift(candidate.cashRegisterId, countedAmount, mode === 'for' ? forUserId : undefined);
            const who = mode === 'for' ? staff.find(u => u.id === forUserId)?.fullName : null;
            toast.success(who ? `${candidate.cashRegisterName} kasasında gün başlatıldı ve ${who} kişisine atandı.` : `${candidate.cashRegisterName} kasasında gün senin adına başlatıldı.`);
            onStarted();
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Gün başlatılamadı.'));
        } finally {
            setSubmitting(false);
        }
    };

    // Seçenek kartı: seçili = koyu kenar (DESIGN.md §2), altın değil.
    const optionClass = (active: boolean) => cn(
        cardVariants({ padding: 'md', interactive: true, selected: active }),
        'cursor-pointer flex-row items-start gap-3 focus-within:ring-3 focus-within:ring-ring/50'
    );

    return (
        <Modal onClose={onClose} dirty={counted !== '' || forUserId !== ''}>
            <ModalPanel size="md">
                <ModalHeader
                    title="Gün başlat"
                    description={
                        <>
                            {candidate.cashRegisterName}
                            {candidate.expectedOpeningBalance != null && ` · açılış ${formatAmount(candidate.expectedOpeningBalance)} ₺ (kasa bakiyesi)`}
                        </>
                    }
                    onClose={onClose}
                    closeDisabled={submitting}
                />

                <ModalBody>
                    <fieldset className="space-y-2.5">
                        <legend className="mb-2 text-xs font-semibold tracking-widest text-muted-foreground uppercase">Kasa kime atanacak?</legend>

                        <label className={optionClass(mode === 'for')}>
                            <input type="radio" name="who" checked={mode === 'for'} onChange={() => setMode('for')} className="mt-1 size-4 accent-foreground" />
                            <span className="flex flex-1 flex-col gap-2">
                                <span className="flex flex-col gap-0.5">
                                    <span className="text-body font-semibold text-foreground">Bir kasiyere ata</span>
                                    <span className="text-label text-muted-foreground">Gün seçtiğin kişi adına başlar. Kasiyer girişte doğrudan ödeme almaya başlar; açık ekranı varsa kendiliğinden açılır.</span>
                                </span>
                            </span>
                        </label>
                        {mode === 'for' && (
                            <div className="space-y-2 pl-1">
                                <Field label="Kasiyer" error={errors.user}>
                                    <NativeSelect
                                        value={forUserId}
                                        onChange={e => { setForUserId(e.target.value); setErrors(prev => ({ ...prev, user: undefined })); }}
                                        disabled={staffLoad.status === 'loading'}
                                    >
                                        <option value="">{staffLoad.status === 'loading' ? 'Yükleniyor…' : 'Kasiyer seç…'}</option>
                                        {staff.map(u => (
                                            <option key={u.id} value={u.id}>{u.fullName} · {u.role === CASHIER_ROLE ? 'kasiyer' : 'yönetici'}</option>
                                        ))}
                                    </NativeSelect>
                                </Field>
                                {staffLoad.status === 'error' && (
                                    <InlineError
                                        message="Kasiyer listesi alınamadı."
                                        onRetry={() => void staffLoad.reload()}
                                        retrying={staffLoad.refreshing}
                                    />
                                )}
                            </div>
                        )}

                        <label className={optionClass(mode === 'me')}>
                            <input type="radio" name="who" checked={mode === 'me'} onChange={() => setMode('me')} className="mt-1 size-4 accent-foreground" />
                            <span className="flex flex-col gap-0.5">
                                <span className="text-body font-semibold text-foreground">Ben çalışacağım</span>
                                <span className="text-label text-muted-foreground">Gün senin adına başlar. Masalar'dan ödeme alırken bu kasa kullanılır; kapanış sayımı da sana düşer.</span>
                            </span>
                        </label>
                    </fieldset>

                    {candidate.requiresCount ? (
                        <div className="space-y-2 rounded-xl border border-rb-amber/40 bg-rb-amber-bg p-3.5">
                            <p className="text-body font-semibold text-foreground">Önceki vardiya sayılmadan kapandı</p>
                            <p className="text-label text-muted-foreground">
                                {candidate.lastShiftOwnerName ? `${candidate.lastShiftOwnerName} adlı kişinin vardiyası` : 'Önceki vardiya'}
                                {candidate.lastClosedBySystem ? ' gün sonunda sistem tarafından' : ''} sayımsız kapandı.
                                Kasadaki nakdi say; bu sayım önceki güne yazılır, yeni gün bu tutarla başlar.
                            </p>
                            <Field label="Kasada sayılan nakit" error={errors.count}>
                                <Input
                                    type="text"
                                    inputMode="decimal"
                                    className="tabular-nums"
                                    value={counted}
                                    onChange={e => { setCounted(e.target.value); setErrors(prev => ({ ...prev, count: undefined })); }}
                                    placeholder="0,00"
                                />
                            </Field>
                        </div>
                    ) : (
                        <p className="flex items-start gap-2 rounded-lg bg-muted px-3 py-2.5 text-label text-muted-foreground">
                            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                            Açılış sayımı gerekmiyor: önceki gün sayımla kapandı, kasadaki nakit o tutar.
                        </p>
                    )}
                </ModalBody>

                <ModalFooter>
                    <Button variant="secondary" size="lg" onClick={onClose} disabled={submitting}>Vazgeç</Button>
                    <Button variant="primary" size="lg" onClick={handleSubmit} loading={submitting}>Günü başlat</Button>
                </ModalFooter>
            </ModalPanel>
        </Modal>
    );
}

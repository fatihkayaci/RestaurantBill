import { useState } from 'react';
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Card, StatCard } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Field } from '@/components/ui/field';
import { Input, NativeSelect } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { PageHeader } from '@/components/ui/page-header';
import { QueryState } from '@/components/ui/query-state';
import { Skeleton, SkeletonCards } from '@/components/ui/skeleton';
import { Pencil, Plus, ArrowDownCircle, ArrowUpCircle, ArrowLeftRight, Wallet, Trash2, Landmark, PlayCircle } from 'lucide-react';
import { EmptyState } from '@/components/ui/empty-state';
import axios from 'axios';
import { toast } from 'sonner';
import type { CashRegister, CashRegisterStatus, Shift, ShiftStartCandidate } from '@/features/cashier/types';
import { cashRegisterService } from '@/features/cashier/api/cashRegisterService';
import { shiftService } from '@/features/cashier/api/shiftService';
import { cn } from '@/lib/utils';
import CloseShiftModal from './components/CloseShiftModal';
import LateCountModal from './components/LateCountModal';
import StartShiftModal from './components/StartShiftModal';
import { getApiErrorMessage } from '@/lib/apiError';
import { formatAmount, formatPrice, formatTime } from '@/lib/format';
import { useLoader } from '@/lib/useLoader';
import { Modal, ModalFooter, ModalHeader, ModalPanel } from '@/components/ui/modal';

// Tutar alanı metin olarak tutulur (Türkçe virgül çalışsın): "1250,50" → 1250.5. Boşsa NaN.
const parseAmount = (text: string) => (text.trim() === '' ? NaN : Number(text.replace(/\s/g, '').replace(',', '.')));

const REGISTER_FORM_ID = 'cash-register-form';
const TX_FORM_ID = 'cash-register-tx-form';
const TRANSFER_FORM_ID = 'cash-register-transfer-form';

export default function CashRegisters() {
    const [registers, setRegisters] = useState<CashRegister[]>([]);
    const [shiftCandidates, setShiftCandidates] = useState<ShiftStartCandidate[]>([]);
    const [startTarget, setStartTarget] = useState<ShiftStartCandidate | null>(null);
    const [lateCountTarget, setLateCountTarget] = useState<Shift | null>(null);
    const [closeTarget, setCloseTarget] = useState<{ id: string; cashRegisterName: string } | null>(null);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editTarget, setEditTarget] = useState<CashRegister | null>(null);
    const [name, setName] = useState('');
    const [balanceInput, setBalanceInput] = useState<string>('');
    const [status, setStatus] = useState<CashRegisterStatus>(1);
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
    const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
    const [deleteError, setDeleteError] = useState<string | null>(null);

    const [txTarget, setTxTarget] = useState<CashRegister | null>(null);
    const [txType, setTxType] = useState<1 | 2>(1);
    const [txAmount, setTxAmount] = useState<string>('');
    const [txError, setTxError] = useState<string | null>(null);

    const [transferSource, setTransferSource] = useState<CashRegister | null>(null);
    const [transferDestinationId, setTransferDestinationId] = useState<string | ''>('');
    const [transferAmount, setTransferAmount] = useState<string>('');
    const [transferError, setTransferError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    // Pencere açıldığındaki değerler: değişiklik varken dışarı tıklama/Escape pencereyi kapatmaz.
    const [registerSnapshot, setRegisterSnapshot] = useState('');

    const totalBalance = registers.reduce((sum, r) => sum + r.balance, 0);
    const openCount = registers.filter(r => r.status === 1).length;

    // Kasalar ve vardiya durumu birlikte yüklenir. Hata "Henüz kasa yok" ya da "0 ₺" gibi görünmez.
    const load = useLoader(async () => {
        const [data, candidates] = await Promise.all([
            cashRegisterService.getCashRegisters(),
            shiftService.getStartCandidates(),
        ]);
        setRegisters(data);
        setShiftCandidates(candidates);
    });
    const refresh = load.reload;

    // Sayımsız kapanan son vardiyanın sayımını girmek için vardiyayı id ile çek.
    const openLateCount = async (shiftId: string) => {
        try {
            setLateCountTarget(await shiftService.getById(shiftId));
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Vardiya bulunamadı.'));
        }
    };

    const openCreateModal = () => {
        setEditTarget(null);
        setName('');
        setBalanceInput('');
        setStatus(1);
        setRegisterSnapshot(JSON.stringify({ name: '', balance: '', status: 1 }));
        setFieldErrors({});
        setIsModalOpen(true);
    };

    const openEditModal = (r: CashRegister) => {
        setEditTarget(r);
        setName(r.name);
        setBalanceInput(r.balance.toString().replace('.', ','));
        setStatus(r.status);
        setRegisterSnapshot(JSON.stringify({ name: r.name, balance: r.balance.toString().replace('.', ','), status: r.status }));
        setFieldErrors({});
        setIsModalOpen(true);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const errors: Record<string, string> = {};
        if (!name.trim()) errors.name = 'Kasa adı boş olamaz.';
        else if (name.length > 50) errors.name = 'En fazla 50 karakter.';
        const balanceNum = balanceInput.trim() === '' ? 0 : parseAmount(balanceInput);
        if (isNaN(balanceNum) || balanceNum < 0) errors.balance = 'Geçerli bir bakiye giriniz.';
        if (Object.keys(errors).length > 0) { setFieldErrors(errors); return; }
        setFieldErrors({});
        setSaving(true);
        try {
            if (editTarget) {
                await cashRegisterService.updateCashRegister(editTarget.id, name, balanceNum, status);
            } else {
                await cashRegisterService.createCashRegister(name, balanceNum, status);
            }
            await refresh();
            setIsModalOpen(false);
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                const backendErrors = err.response?.data?.errors as Record<string, string[]> | undefined;
                if (backendErrors) {
                    const mapped: Record<string, string> = {};
                    for (const key in backendErrors) mapped[key.charAt(0).toLowerCase() + key.slice(1)] = backendErrors[key][0];
                    setFieldErrors(mapped);
                }
            }
        } finally {
            setSaving(false);
        }
    };

    const closeDeleteDialog = () => {
        setDeleteTargetId(null);
        setDeleteError(null);
    };

    const handleDelete = async () => {
        if (deleteTargetId === null) return;
        try {
            await cashRegisterService.deleteCashRegister(deleteTargetId);
            setRegisters(prev => prev.filter(r => r.id !== deleteTargetId));
            setDeleteTargetId(null);
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                setDeleteError(err.response?.data?.error ?? err.response?.data?.message ?? 'Kasa silinemedi.');
            }
        }
    };

    const openTxDialog = (r: CashRegister, type: 1 | 2) => {
        setTxTarget(r);
        setTxType(type);
        setTxAmount('');
        setTxError(null);
    };

    const closeTxDialog = () => {
        setTxTarget(null);
        setTxAmount('');
        setTxError(null);
    };

    const handleTxSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!txTarget) return;
        const amount = parseAmount(txAmount);
        if (isNaN(amount) || amount <= 0) { setTxError('Geçerli bir tutar giriniz.'); return; }
        setTxError(null);
        setSaving(true);
        try {
            await cashRegisterService.addTransaction(txTarget.id, txType, amount);
            await refresh();
            closeTxDialog();
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                setTxError(err.response?.data?.error ?? err.response?.data?.message ?? 'İşlem gerçekleştirilemedi.');
            }
        } finally {
            setSaving(false);
        }
    };

    const openTransferDialog = (r: CashRegister) => {
        setTransferSource(r);
        setTransferDestinationId('');
        setTransferAmount('');
        setTransferError(null);
    };

    const closeTransferDialog = () => {
        setTransferSource(null);
        setTransferDestinationId('');
        setTransferAmount('');
        setTransferError(null);
    };

    const handleTransferSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!transferSource || transferDestinationId === '') return;
        const amount = parseAmount(transferAmount);
        if (isNaN(amount) || amount <= 0) { setTransferError('Geçerli bir tutar giriniz.'); return; }
        setTransferError(null);
        setSaving(true);
        try {
            await cashRegisterService.transferBetweenCashRegisters(transferSource.id, transferDestinationId, amount);
            await refresh();
            closeTransferDialog();
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                setTransferError(err.response?.data?.error ?? err.response?.data?.message ?? 'Aktarım gerçekleştirilemedi.');
            }
        } finally {
            setSaving(false);
        }
    };

    const registerDirty = isModalOpen && JSON.stringify({ name, balance: balanceInput, status }) !== registerSnapshot;

    return (
        <div className="space-y-5">
            <PageHeader
                title="Kasalar"
                description={load.status === 'ready' ? `${registers.length} kasa` : undefined}
                actions={
                    <Button variant="primary" size="lg" onClick={openCreateModal}>
                        <Plus aria-hidden="true" />Kasa ekle
                    </Button>
                }
            />

            <QueryState
                state={load}
                errorTitle="Kasalar yüklenemedi"
                isEmpty={registers.length === 0}
                empty={
                    <EmptyState
                        icon={Wallet}
                        title="Henüz kasa yok"
                        description="Ödemeler ve vardiyalar bir kasaya bağlanır. Kasiyerin işe başlaması için en az bir kasa gerekir."
                        action={{ label: 'İlk kasayı aç', onClick: openCreateModal }}
                        hint="Kurulum listesinde 5. adım · sonra personel"
                    />
                }
                loading={
                    <div role="status" aria-label="Yükleniyor" className="space-y-5">
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                            {[0, 1, 2].map(i => <Skeleton key={i} className="h-28 rounded-xl" />)}
                        </div>
                        <SkeletonCards count={3} cardClassName="h-56" />
                    </div>
                }
            >
                {() => (
                    <div className="space-y-5">
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                            <StatCard label="Toplam bakiye" value={`${formatPrice(totalBalance)} ₺`} hint="tüm kasalar" icon={Wallet} tone="success" />
                            <StatCard label="Toplam kasa" value={registers.length} hint="kayıtlı" icon={Landmark} />
                            <StatCard label="Kullanımda" value={openCount} hint="kasiyer kapısında görünen" icon={PlayCircle} tone="warning" />
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                            {registers.map(r => {
                                const candidate = shiftCandidates.find(c => c.cashRegisterId === r.id);
                                // Rozet kasanın sabit bayrağını değil vardiya durumunu söyler; bayrak "Kullanımda" olarak modalda.
                                const shiftState: 'disabled' | 'open' | 'uncounted' | 'empty' =
                                    r.status !== 1 ? 'disabled' : candidate?.hasOpenShift ? 'open' : candidate?.requiresCount ? 'uncounted' : 'empty';
                                const canTransfer = r.status === 1 && registers.some(x => x.id !== r.id && x.status === 1);
                                return (
                                    <Card
                                        key={r.id}
                                        padding="lg"
                                        className={cn(
                                            shiftState === 'disabled' && "bg-muted/40",
                                            shiftState === 'uncounted' && "border-rb-amber/50"
                                        )}
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="flex min-w-0 items-center gap-2.5">
                                                <div className={cn(
                                                    "flex size-9 shrink-0 items-center justify-center rounded-lg",
                                                    shiftState === 'open' ? "bg-rb-green-bg text-rb-green" : shiftState === 'uncounted' ? "bg-rb-amber-bg text-rb-amber" : "bg-muted text-muted-foreground"
                                                )}>
                                                    <Wallet className="size-4" aria-hidden="true" />
                                                </div>
                                                <p className="truncate text-body font-semibold text-foreground">{r.name}</p>
                                            </div>
                                            <div className="flex shrink-0 items-center gap-1">
                                                <Button variant="ghost" size="icon" onClick={() => openEditModal(r)} aria-label={`${r.name} kasasını düzenle`} className="text-muted-foreground">
                                                    <Pencil aria-hidden="true" />
                                                </Button>
                                                <Button variant="ghost" size="icon" onClick={() => setDeleteTargetId(r.id)} aria-label={`${r.name} kasasını sil`} className="text-muted-foreground hover:bg-rb-red-bg hover:text-rb-red">
                                                    <Trash2 aria-hidden="true" />
                                                </Button>
                                            </div>
                                        </div>

                                        <div>
                                            <p className="text-label text-muted-foreground">Bakiye</p>
                                            <p className="mt-0.5 text-heading font-bold tabular-nums text-foreground">{formatAmount(r.balance)} ₺</p>
                                        </div>

                                        {/* Vardiya durumu */}
                                        <div className="flex min-w-0 flex-col gap-1">
                                            <Badge
                                                size="lg"
                                                variant={shiftState === 'open' ? 'success' : shiftState === 'uncounted' ? 'warning' : 'neutral'}
                                            >
                                                {shiftState === 'open' && <span className="size-1.5 rounded-full bg-rb-green" aria-hidden="true" />}
                                                {shiftState === 'open' ? 'Vardiyada' : shiftState === 'uncounted' ? 'Sayım bekliyor' : shiftState === 'empty' ? 'Boş' : 'Devre dışı'}
                                            </Badge>
                                            <span className="truncate text-label text-muted-foreground">
                                                {shiftState === 'open' && `${candidate?.openShiftOwnerName || '—'}${candidate?.openedAt ? ` · ${formatTime(candidate.openedAt)}'den beri` : ''}`}
                                                {shiftState === 'uncounted' && `${candidate?.lastShiftOwnerName || 'Önceki vardiya'} · ${candidate?.lastClosedBySystem ? 'sistem kapattı' : 'sayımsız kapandı'}`}
                                                {shiftState === 'empty' && (candidate?.lastClosedAt ? 'Son vardiya sayımla kapandı' : 'Henüz vardiya açılmadı')}
                                                {shiftState === 'disabled' && 'Kullanımda değil'}
                                            </span>
                                        </div>

                                        <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-border pt-3">
                                            {(shiftState === 'empty' || shiftState === 'uncounted') && candidate && (
                                                <Button variant="secondary" size="sm" onClick={() => setStartTarget(candidate)}>Vardiya başlat</Button>
                                            )}
                                            {shiftState === 'uncounted' && candidate?.lastClosedShiftId && (
                                                <Button variant="secondary" size="sm" onClick={() => openLateCount(candidate.lastClosedShiftId!)}>Sayım gir</Button>
                                            )}
                                            {shiftState === 'open' && candidate?.openShiftId && (
                                                <Button variant="secondary" size="sm" onClick={() => setCloseTarget({ id: candidate.openShiftId!, cashRegisterName: candidate.cashRegisterName })}>Sayımla kapat</Button>
                                            )}
                                            {shiftState === 'disabled' && (
                                                <Button variant="secondary" size="sm" onClick={() => openEditModal(r)}>Kullanıma al</Button>
                                            )}
                                            <div className="ml-auto flex flex-wrap items-center gap-1">
                                                <Button variant="ghost" size="sm" disabled={r.status !== 1} onClick={() => openTxDialog(r, 1)}>
                                                    <ArrowDownCircle className="text-rb-green" aria-hidden="true" />Giriş
                                                </Button>
                                                <Button variant="ghost" size="sm" disabled={r.status !== 1} onClick={() => openTxDialog(r, 2)}>
                                                    <ArrowUpCircle className="text-rb-red" aria-hidden="true" />Çıkış
                                                </Button>
                                                <Button variant="ghost" size="sm" disabled={!canTransfer} onClick={() => openTransferDialog(r)}>
                                                    <ArrowLeftRight aria-hidden="true" />Aktar
                                                </Button>
                                            </div>
                                        </div>
                                    </Card>
                                );
                            })}
                        </div>
                    </div>
                )}
            </QueryState>

            {/* Kasa ekle / düzenle */}
            {isModalOpen && (
                <Modal onClose={() => setIsModalOpen(false)} dirty={registerDirty}>
                    <ModalPanel size="sm">
                        <ModalHeader title={editTarget ? 'Kasayı düzenle' : 'Kasa ekle'} onClose={() => setIsModalOpen(false)} closeDisabled={saving} />
                        <form id={REGISTER_FORM_ID} onSubmit={handleSubmit} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
                            <Field label="Kasa adı" error={fieldErrors.name}>
                                <Input placeholder="Ana Kasa" value={name} onChange={e => setName(e.target.value)} autoFocus />
                            </Field>

                            <Field label={editTarget ? 'Mevcut bakiye (₺)' : 'Açılış bakiyesi (₺)'} error={fieldErrors.balance}>
                                <Input
                                    type="text"
                                    inputMode="decimal"
                                    className="tabular-nums"
                                    placeholder="0,00"
                                    value={balanceInput}
                                    onChange={e => setBalanceInput(e.target.value)}
                                />
                            </Field>

                            <div className="flex items-start justify-between gap-3 rounded-lg border border-border px-3 py-2.5">
                                <span className="flex flex-col gap-0.5">
                                    <span className="text-body font-semibold text-foreground">Kullanımda</span>
                                    <span className="text-label text-muted-foreground">Kapalıysa kasiyer kapısında görünmez, vardiya açılamaz. Bakiye ve geçmiş korunur.</span>
                                </span>
                                <Switch
                                    checked={status === 1}
                                    onCheckedChange={checked => setStatus((checked ? 1 : 2) as CashRegisterStatus)}
                                    aria-label="Kullanımda"
                                    buttonClassName="mt-0.5 rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                                />
                            </div>
                        </form>
                        <ModalFooter>
                            <Button variant="secondary" size="lg" onClick={() => setIsModalOpen(false)} disabled={saving}>İptal</Button>
                            <Button variant="primary" size="lg" type="submit" form={REGISTER_FORM_ID} loading={saving}>
                                {editTarget ? 'Kaydet' : 'Ekle'}
                            </Button>
                        </ModalFooter>
                    </ModalPanel>
                </Modal>
            )}

            {/* Para giriş / çıkış */}
            {txTarget && (
                <Modal onClose={closeTxDialog} dirty={txAmount !== ''}>
                    <ModalPanel size="sm">
                        <ModalHeader title={txType === 1 ? 'Para girişi' : 'Para çıkışı'} description={txTarget.name} onClose={closeTxDialog} closeDisabled={saving} />
                        <form id={TX_FORM_ID} onSubmit={handleTxSubmit} className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
                            <Field label="Tutar (₺)" error={txError} hint={`Mevcut bakiye: ${formatAmount(txTarget.balance)} ₺`}>
                                <Input
                                    type="text"
                                    inputMode="decimal"
                                    className="tabular-nums"
                                    placeholder="0,00"
                                    value={txAmount}
                                    onChange={e => setTxAmount(e.target.value)}
                                    autoFocus
                                />
                            </Field>
                        </form>
                        <ModalFooter>
                            <Button variant="secondary" size="lg" onClick={closeTxDialog} disabled={saving}>İptal</Button>
                            <Button variant="primary" size="lg" type="submit" form={TX_FORM_ID} loading={saving}>
                                {txType === 1 ? 'Girişi kaydet' : 'Çıkışı kaydet'}
                            </Button>
                        </ModalFooter>
                    </ModalPanel>
                </Modal>
            )}

            {/* Kasalar arası aktarım */}
            {transferSource && (
                <Modal onClose={closeTransferDialog} dirty={transferAmount !== '' || transferDestinationId !== ''}>
                    <ModalPanel size="sm">
                        <ModalHeader title="Kasalar arası aktarım" description={transferSource.name} onClose={closeTransferDialog} closeDisabled={saving} />
                        <form id={TRANSFER_FORM_ID} onSubmit={handleTransferSubmit} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
                            <Field label="Hedef kasa">
                                <NativeSelect value={transferDestinationId} onChange={e => setTransferDestinationId(e.target.value)}>
                                    <option value="">Seçiniz</option>
                                    {registers.filter(x => x.id !== transferSource.id && x.status === 1).map(x => (
                                        <option key={x.id} value={x.id}>{x.name}</option>
                                    ))}
                                </NativeSelect>
                            </Field>

                            <div className="space-y-1.5">
                                <Field label="Tutar (₺)" error={transferError} hint={`Mevcut bakiye: ${formatAmount(transferSource.balance)} ₺`}>
                                    <Input
                                        type="text"
                                        inputMode="decimal"
                                        className="tabular-nums"
                                        placeholder="0,00"
                                        value={transferAmount}
                                        onChange={e => setTransferAmount(e.target.value)}
                                        autoFocus
                                    />
                                </Field>
                                <Button
                                    variant="link"
                                    size="sm"
                                    onClick={() => setTransferAmount(transferSource.balance.toString().replace('.', ','))}
                                >
                                    Tümünü yaz
                                </Button>
                            </div>
                        </form>
                        <ModalFooter>
                            <Button variant="secondary" size="lg" onClick={closeTransferDialog} disabled={saving}>İptal</Button>
                            <Button variant="primary" size="lg" type="submit" form={TRANSFER_FORM_ID} loading={saving} disabled={transferDestinationId === ''}>
                                Aktar
                            </Button>
                        </ModalFooter>
                    </ModalPanel>
                </Modal>
            )}

            {/* Silme onayı */}
            <AlertDialog open={deleteTargetId !== null} onOpenChange={open => !open && closeDeleteDialog()}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Kasayı sil</AlertDialogTitle>
                        <AlertDialogDescription>
                            {deleteError ?? "Bu kasa kalıcı olarak silinecek. Bu işlem geri alınamaz."}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>{deleteError ? 'Kapat' : 'İptal'}</AlertDialogCancel>
                        {!deleteError && (
                            <Button variant="danger" onClick={handleDelete}>Sil</Button>
                        )}
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {closeTarget && (
                <CloseShiftModal
                    shift={closeTarget}
                    onClose={() => setCloseTarget(null)}
                    onClosed={() => { setCloseTarget(null); refresh(); }}
                />
            )}
            {startTarget && (
                <StartShiftModal
                    candidate={startTarget}
                    onClose={() => setStartTarget(null)}
                    onStarted={() => { setStartTarget(null); refresh(); }}
                />
            )}
            {lateCountTarget && (
                <LateCountModal
                    shift={lateCountTarget}
                    onClose={() => setLateCountTarget(null)}
                    onCounted={() => { setLateCountTarget(null); refresh(); }}
                />
            )}
        </div>
    );
}

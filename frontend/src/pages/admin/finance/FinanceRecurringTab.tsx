import { useState } from 'react';
import { toast } from 'sonner';
import { Repeat } from 'lucide-react';
import { RbCalendarClock, RbPencil, RbPlus, RbTrash } from '@/components/icons';
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { QueryState } from '@/components/ui/query-state';
import { SkeletonCards } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { financeService } from '@/features/finance/api/financeService';
import {
    FinanceEntryType, financePaymentMethodLabel, financeTypeLabel, recurrenceText, recurringLabel,
    type FinancePending, type FinanceRecurring,
} from '@/features/finance/types';
import { getApiErrorMessage } from '@/lib/apiError';
import { formatDate, formatDayMonth, formatPrice } from '@/lib/format';
import type { LoaderState } from '@/lib/useLoader';
import { cn } from '@/lib/utils';

const money = (value: number) => `${formatPrice(value)} ₺`;

interface Props {
    items: FinanceRecurring[];
    load: LoaderState;
    /** Onay bekleyen vadeler (şeritle aynı liste). */
    pending: FinancePending[];
    /** Bugün (YYYY-MM-DD). */
    today: string;
    /** Ekle / düzenle sağ panelde açılır (sayfa yönetir). */
    onAdd: () => void;
    onEdit: (item: FinanceRecurring) => void;
    onConfirmPending: (pending: FinancePending) => void;
    onSkipPending: (pending: FinancePending) => void;
    /** Aktif/pasif ya da silme sonrası sayfayı tazeler (kayıtlar ve bekleyenler değişebilir). */
    onChanged: () => void;
}

// "Tekrarlayanlar" sekmesi: onay bekleyen vadeler ve tanımlı kalemler — kira, maaş (sabit → vadesinde otomatik kayıt)
// ve fatura (değişken → onay bekler). Pasife alınan kalem üretmez; silinen kalemin geçmiş kayıtları ve bekleyenleri kalır.
export default function FinanceRecurringTab({ items, load, pending, today, onAdd, onEdit, onConfirmPending, onSkipPending, onChanged }: Props) {
    const [deleteTarget, setDeleteTarget] = useState<FinanceRecurring | null>(null);
    const [deleting, setDeleting] = useState(false);
    const [toggling, setToggling] = useState<string | null>(null);

    const toggle = async (item: FinanceRecurring, isActive: boolean) => {
        setToggling(item.id);
        try {
            await financeService.setRecurringActive(item.id, isActive);
            toast.success(isActive ? 'Kalem yeniden aktif.' : 'Kalem pasife alındı; yeni vade üretilmez.');
            onChanged();
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Durum değiştirilemedi.'));
        } finally {
            setToggling(null);
        }
    };

    const remove = async () => {
        if (!deleteTarget) return;
        setDeleting(true);
        try {
            await financeService.removeRecurring(deleteTarget.id);
            toast.success('Tekrarlayan kalem silindi.');
            setDeleteTarget(null);
            onChanged();
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Tekrarlayan kalem silinemedi.'));
        } finally {
            setDeleting(false);
        }
    };

    return (
        <div className="space-y-5">
            {pending.length > 0 && (
                <Card padding="lg" className="border-rb-amber/40" role="region" aria-labelledby="finance-recurring-pending-title">
                    <div className="flex items-center gap-2">
                        <RbCalendarClock className="size-5 shrink-0 text-rb-amber" aria-hidden="true" />
                        <h2 id="finance-recurring-pending-title" className="text-title font-semibold text-foreground">Onayınızı bekleyen {pending.length} vade</h2>
                    </div>
                    <ul className="divide-y divide-border">
                        {pending.map(p => (
                            <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
                                <div className="min-w-0 flex-1 basis-56">
                                    <p className="text-body text-foreground">
                                        <span className="font-semibold">{recurringLabel(p)}</span>
                                        <span className="text-muted-foreground"> · vade </span>
                                        <time dateTime={p.dueDate} className="tabular-nums">{formatDayMonth(p.dueDate, { numeric: true })}</time>
                                        <span className="text-muted-foreground"> · tahmini </span>
                                        <span className="tabular-nums">{money(p.estimatedAmount)}</span>
                                    </p>
                                    <p className="text-label text-muted-foreground">
                                        Gerçek tutarı yazıp onaylayın; {financeTypeLabel(p.type).toLowerCase()} kaydı olarak rapora girer.
                                        {p.branchName && <> · {p.branchName}</>}
                                    </p>
                                </div>
                                <div className="ml-auto flex shrink-0 items-center gap-1">
                                    <Button variant="ghost" onClick={() => onSkipPending(p)}>Bu dönem yok</Button>
                                    <Button variant="secondary" onClick={() => onConfirmPending(p)}>Tutarı gir ve onayla</Button>
                                </div>
                            </li>
                        ))}
                    </ul>
                </Card>
            )}

            <Card padding="lg">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h2 className="text-title font-semibold text-foreground">Tanımlı kalemler</h2>
                        <p className="text-label text-muted-foreground">Sabit: vadesinde kendiliğinden yazılır · Değişken: vadesinde onayınıza düşer.</p>
                    </div>
                    <Button variant="secondary" onClick={onAdd}>
                        <RbPlus aria-hidden="true" />Tekrarlayan ekle
                    </Button>
                </div>

                <QueryState
                    state={load}
                    errorTitle="Tekrarlayan kalemler yüklenemedi"
                    isEmpty={items.length === 0}
                    empty={
                        <EmptyState
                            bare
                            icon={Repeat}
                            title="Tekrarlayan kalem yok"
                            description="Kira, maaş, elektrik gibi her dönem tekrarlanan giderleri bir kez tanımlayın; her ay elle girmeyin."
                            action={{ label: 'Tekrarlayan ekle', onClick: onAdd }}
                        />
                    }
                    loading={<SkeletonCards count={2} className="flex flex-col gap-2" cardClassName="h-16" />}
                >
                    {() => (
                        <ul className="divide-y divide-border">
                            {items.map(item => {
                                const income = item.type === FinanceEntryType.Gelir;
                                return (
                                    <li key={item.id} className={cn('flex flex-wrap items-center gap-x-3 gap-y-2 py-3 sm:flex-nowrap', !item.isActive && 'opacity-70')}>
                                        <div className="min-w-0 flex-1 basis-56">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <span className="text-body font-semibold text-foreground">{recurringLabel(item)}</span>
                                                <Badge variant={income ? 'success' : 'neutral'}>{financeTypeLabel(item.type)}</Badge>
                                                <Badge variant={item.isFixedAmount ? 'info' : 'warning'}>{item.isFixedAmount ? 'Sabit' : 'Değişken'}</Badge>
                                                {!item.isActive && <Badge variant="neutral">Pasif</Badge>}
                                                {item.pendingCount > 0 && <Badge variant="warning">{item.pendingCount} onay bekliyor</Badge>}
                                            </div>
                                            <p className="text-label text-muted-foreground">
                                                {recurrenceText(item)}
                                                {item.description.trim() && <> · {item.categoryName}</>}
                                                {item.categoryDeleted && <span className="text-rb-red"> (kategori silinmiş: düzenleyip yeni kategori seçin)</span>}
                                                {' · '}{financePaymentMethodLabel(item.paymentMethod)}
                                                {item.branchName && <> · {item.branchName}</>}
                                            </p>
                                            <p className="text-label text-muted-foreground">
                                                {item.nextDueDate
                                                    ? <>Sonraki vade: <time dateTime={item.nextDueDate} className="tabular-nums text-foreground">{formatDate(item.nextDueDate)}</time></>
                                                    : !item.isActive ? 'Pasif: yeni vade üretilmez' : item.endDate && item.endDate < today ? `Bitti (${formatDate(item.endDate)})` : 'Sonraki vade yok'}
                                                {item.endDate && item.nextDueDate && <> · bitiş {formatDate(item.endDate)}</>}
                                            </p>
                                        </div>
                                        <span className="ml-auto shrink-0 text-right text-body font-semibold tabular-nums text-foreground">
                                            {!item.isFixedAmount && <span className="block text-label font-normal text-muted-foreground">tahmini</span>}
                                            {money(item.amount)}
                                        </span>
                                        <div className="flex shrink-0 items-center gap-1">
                                            <Switch
                                                checked={item.isActive}
                                                disabled={toggling === item.id}
                                                onCheckedChange={v => void toggle(item, v)}
                                                aria-label={`${recurringLabel(item)}: ${item.isActive ? 'pasife al' : 'aktif et'}`}
                                                buttonClassName="min-h-10 px-1"
                                            />
                                            <Button variant="ghost" size="icon" className="text-muted-foreground"
                                                aria-label={`${recurringLabel(item)} kalemini düzenle`}
                                                onClick={() => onEdit(item)}>
                                                <RbPencil aria-hidden="true" />
                                            </Button>
                                            <Button variant="ghost" size="icon" className="text-muted-foreground hover:bg-rb-red-bg hover:text-rb-red"
                                                aria-label={`${recurringLabel(item)} kalemini sil`}
                                                onClick={() => setDeleteTarget(item)}>
                                                <RbTrash aria-hidden="true" />
                                            </Button>
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </QueryState>

                <AlertDialog open={deleteTarget !== null} onOpenChange={open => !open && !deleting && setDeleteTarget(null)}>
                    <AlertDialogContent>
                        <AlertDialogHeader>
                            <AlertDialogTitle>Tekrarlayan kalemi sil</AlertDialogTitle>
                            <AlertDialogDescription>
                                {deleteTarget && `"${recurringLabel(deleteTarget)}" silinsin mi? Bundan sonra vade üretilmez. Daha önce yazılmış kayıtlar` +
                                    (deleteTarget.pendingCount > 0 ? ` ve onay bekleyen ${deleteTarget.pendingCount} vade kalır.` : ' kalır.')}
                            </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                            <AlertDialogCancel disabled={deleting}>İptal</AlertDialogCancel>
                            <Button variant="danger" onClick={remove} loading={deleting}>Sil</Button>
                        </AlertDialogFooter>
                    </AlertDialogContent>
                </AlertDialog>
            </Card>
        </div>
    );
}

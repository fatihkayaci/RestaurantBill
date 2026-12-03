import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Check } from 'lucide-react';
import { RbMessage, RbTrash } from '@/components/icons';
import { contactMessageService } from '@/features/contactMessages/api/contactMessageService';
import { ContactMessageType, contactMessageTypeLabel, type ContactMessage } from '@/features/contactMessages/types';
import { branchService } from '@/features/branches/api/branchService';
import type { Branch } from '@/features/branches/types';
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { SegmentedControl } from '@/components/ui/chip';
import { EmptyState } from '@/components/ui/empty-state';
import { NativeSelect } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { QueryState } from '@/components/ui/query-state';
import { SkeletonCards } from '@/components/ui/skeleton';
import { getApiErrorMessage } from '@/lib/apiError';
import { getSession } from '@/lib/auth';
import { formatDateLong, formatTime } from '@/lib/format';
import { useLoader } from '@/lib/useLoader';
import { cn } from '@/lib/utils';

// "Şikayet ve Öneriler": restoran sitesinin İletişim formundan gelen mesajlar. En yenisi önce; okunmamışlar vurgulu.
// Okundu işaretleme ve silme yazma isteği olduğu için yan menüdeki sayaç (DATA_CHANGED_EVENT) kendiliğinden güncellenir.
// Şube modunda (yönetici ya da şube seçmiş sahip) yalnız o şubenin mesajları; sahibin "Tümü" modunda (/owner/contact-messages)
// bütün şubelerin mesajları tek listede, her mesajda şube adı ve bir şube süzgeci.

const typeBadge: Record<ContactMessageType, 'success' | 'danger' | 'neutral'> = {
    [ContactMessageType.Oneri]: 'success',
    [ContactMessageType.Sikayet]: 'danger',
    [ContactMessageType.Diger]: 'neutral',
};

// "2 Aralık 2026 14:05"
const formatMessageDate = (iso: string) => `${formatDateLong(iso)} ${formatTime(iso)}`;

type Filter = 'all' | 'unread';

const loadingSkeleton = <SkeletonCards count={3} className="flex flex-col gap-3" cardClassName="h-36" />;

export default function ContactMessagesPage() {
    const companyMode = getSession()?.isCompanyScope ?? false;
    const [filter, setFilter] = useState<Filter>('all');
    // "Tümü" modunda şube süzgeci: '' = bütün şubeler.
    const [branchId, setBranchId] = useState('');
    const [branches, setBranches] = useState<Branch[]>([]);
    // null: süzgeç değişti, yeni liste bekleniyor (eski liste yeni süzgeçle karışmasın).
    const [items, setItems] = useState<ContactMessage[] | null>(null);
    const [busyId, setBusyId] = useState<string | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<ContactMessage | null>(null);

    useEffect(() => {
        if (!companyMode) return;
        branchService.getMyBranches().then(setBranches).catch(() => { /* süzgeç yalnız "Tüm şubeler" */ });
    }, [companyMode]);

    const load = useLoader(async () => {
        setItems(await contactMessageService.getAll(filter === 'unread', branchId || undefined));
    }, `${filter}|${branchId}`);

    const markRead = async (item: ContactMessage) => {
        setBusyId(item.id);
        try {
            await contactMessageService.markRead(item.id);
            setItems(prev => filter === 'unread'
                ? prev?.filter(i => i.id !== item.id) ?? prev
                : prev?.map(i => (i.id === item.id ? { ...i, isRead: true } : i)) ?? prev);
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Mesaj okundu olarak işaretlenemedi.'));
        } finally {
            setBusyId(null);
        }
    };

    const remove = async () => {
        const item = deleteTarget;
        if (!item) return;
        setBusyId(item.id);
        try {
            await contactMessageService.remove(item.id);
            setItems(prev => prev?.filter(i => i.id !== item.id) ?? prev);
            toast.success('Mesaj silindi.');
            setDeleteTarget(null);
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Mesaj silinemedi.'));
        } finally {
            setBusyId(null);
        }
    };

    const unreadCount = items?.filter(i => !i.isRead).length ?? 0;

    return (
        <div className="space-y-5">
            <PageHeader
                title="Şikayet ve Öneriler"
                description={companyMode
                    ? 'Restoran sitenizin İletişim sayfasındaki formdan gelen mesajlar, bütün şubelerden.'
                    : 'Restoran sitenizin İletişim sayfasındaki formdan gelen mesajlar.'}
                actions={
                    <>
                        {companyMode && branches.length > 1 && (
                            <NativeSelect
                                aria-label="Şube"
                                wrapperClassName="w-auto"
                                value={branchId}
                                onChange={e => { if (e.target.value !== branchId) { setItems(null); setBranchId(e.target.value); } }}
                            >
                                <option value="">Tüm şubeler</option>
                                {branches.map(b => <option key={b.id} value={b.id}>{b.branchName}</option>)}
                            </NativeSelect>
                        )}
                        <SegmentedControl
                            label="Mesaj filtresi"
                            value={filter}
                            onChange={key => { if (filter !== key) { setItems(null); setFilter(key); } }}
                            options={[{ value: 'all', label: 'Tümü' }, { value: 'unread', label: 'Okunmamış' }]}
                        />
                    </>
                }
            />

            <QueryState
                state={load}
                errorTitle="Mesajlar yüklenemedi"
                isEmpty={items !== null && items.length === 0}
                empty={
                    <EmptyState
                        icon={RbMessage}
                        title={filter === 'unread' ? 'Okunmamış mesaj yok' : 'Henüz mesaj yok'}
                        description="Ziyaretçiler sitenizin İletişim sayfasından öneri ve şikâyet bırakabilir."
                    />
                }
                loading={loadingSkeleton}
            >
                {() => items === null ? loadingSkeleton : (
                    <div className="space-y-3">
                        {filter === 'all' && unreadCount > 0 && (
                            <p className="text-label text-muted-foreground">{unreadCount} okunmamış mesaj</p>
                        )}
                        <ul className="flex flex-col gap-3">
                            {items.map(item => (
                                <li key={item.id}>
                                    <Card padding="none" className={cn('gap-2.5 p-4 md:p-5', !item.isRead && 'border-rb-gold/60')}>
                                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                                            <Badge size="lg" variant={typeBadge[item.type]}>{contactMessageTypeLabel(item.type)}</Badge>
                                            {!item.isRead && (
                                                <Badge size="lg" variant="brand">
                                                    <span aria-hidden="true" className="size-1.5 rounded-full bg-rb-gold" />Yeni
                                                </Badge>
                                            )}
                                            {companyMode && item.branchName && (
                                                <Badge size="lg" variant="outline">{item.branchName}</Badge>
                                            )}
                                            <time dateTime={item.createdAt} className="text-xs text-muted-foreground tabular-nums">{formatMessageDate(item.createdAt)}</time>
                                        </div>
                                        <p className="text-body font-semibold text-foreground">
                                            {item.name}
                                            {item.contact && <span className="font-normal text-muted-foreground"> · <span className="break-all">{item.contact}</span></span>}
                                        </p>
                                        <p className="text-body break-words whitespace-pre-wrap text-foreground">{item.message}</p>
                                        <div className="flex flex-wrap justify-end gap-2">
                                            {!item.isRead && (
                                                <Button variant="secondary" onClick={() => markRead(item)} disabled={busyId === item.id}>
                                                    <Check aria-hidden="true" />Okundu
                                                </Button>
                                            )}
                                            <Button
                                                variant="destructive"
                                                onClick={() => setDeleteTarget(item)}
                                                disabled={busyId === item.id}
                                                aria-label={`${item.name} kişisinin mesajını sil`}
                                            >
                                                <RbTrash aria-hidden="true" />Sil
                                            </Button>
                                        </div>
                                    </Card>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
            </QueryState>

            <AlertDialog open={deleteTarget !== null} onOpenChange={open => !open && busyId === null && setDeleteTarget(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Mesajı sil</AlertDialogTitle>
                        <AlertDialogDescription>
                            {deleteTarget?.name} kişisinin mesajı silinsin mi? Bu işlem geri alınamaz.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={busyId !== null}>İptal</AlertDialogCancel>
                        <Button variant="danger" onClick={remove} loading={deleteTarget !== null && busyId === deleteTarget.id}>Sil</Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}

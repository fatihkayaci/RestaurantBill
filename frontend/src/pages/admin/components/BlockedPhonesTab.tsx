import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { ShieldBan } from 'lucide-react';
import { RbSearch } from '@/components/icons';
import {
    AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState, SearchEmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { QueryState } from '@/components/ui/query-state';
import { SkeletonList } from '@/components/ui/skeleton';
import { onlineOrderingSettingsService } from '@/features/delivery/api/deliveryService';
import { formatPhoneInput, isCompletePhone } from '@/features/delivery/deliveryCart';
import type { BlockedPhone } from '@/features/delivery/types';
import { getApiErrorMessage } from '@/lib/apiError';
import { formatDateShort, formatDateTime, formatTime } from '@/lib/format';
import { useLoader } from '@/lib/useLoader';

/** "+905321234567" → "0532 123 45 67" */
function displayPhone(phone: string): string {
    return formatPhoneInput(phone);
}

/** "12 Kas Per 19:40" */
function shortDateTime(iso: string): string {
    return `${formatDateShort(iso)} ${formatTime(iso)}`;
}

const digitsOf = (value: string) => formatPhoneInput(value).replace(/\D/g, '');

// "Engelli numaralar": bu numaralar şubeden online sipariş veremez (müşteriye "restoranı arayın" denir). Panodaki
// siparişten de engellenebilir. Üstteki alan hem listeyi süzer hem yeni numarayı engeller; her kartta engelin hangi
// siparişten konduğu ve engelden sonra kaç denemenin geri çevrildiği görünür.
export default function BlockedPhonesTab() {
    const [items, setItems] = useState<BlockedPhone[] | null>(null);
    const [phone, setPhone] = useState('');
    const [reason, setReason] = useState('');
    const [saving, setSaving] = useState(false);
    const [removingId, setRemovingId] = useState<string | null>(null);
    const [unblockTarget, setUnblockTarget] = useState<BlockedPhone | null>(null);

    // Yükleme hatası "Engelli numara yok" gibi görünmesin: QueryState hata + Tekrar dene gösterir.
    const load = useLoader(async () => { setItems(await onlineOrderingSettingsService.getBlockedPhones()); });

    const complete = isCompletePhone(phone);
    const query = phone.replace(/\D/g, '');
    const filtered = useMemo(
        () => (items ?? []).filter(i => !query || digitsOf(i.phone).includes(query)),
        [items, query],
    );
    const alreadyBlocked = complete && (items ?? []).some(i => digitsOf(i.phone) === query);

    const add = async () => {
        if (!complete) {
            toast.error('Geçerli bir telefon numarası girin (0xxx xxx xx xx).');
            return;
        }
        setSaving(true);
        try {
            const created = await onlineOrderingSettingsService.blockPhone(phone, reason.trim());
            setItems(prev => [created, ...(prev ?? []).filter(i => i.id !== created.id)]);
            setPhone('');
            setReason('');
            toast.success('Numara engellendi.');
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Numara engellenemedi.'));
        } finally {
            setSaving(false);
        }
    };

    const remove = async () => {
        const item = unblockTarget;
        if (!item) return;
        setUnblockTarget(null);
        setRemovingId(item.id);
        try {
            await onlineOrderingSettingsService.unblockPhone(item.id);
            setItems(prev => prev?.filter(i => i.id !== item.id) ?? prev);
            toast.success('Engel kaldırıldı.');
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Engel kaldırılamadı.'));
        } finally {
            setRemovingId(null);
        }
    };

    return (
        <div className="space-y-3">
            <form onSubmit={e => { e.preventDefault(); void add(); }} className="flex flex-col gap-2">
                <div className="flex gap-2">
                    <label className="relative flex-1">
                        <span className="sr-only">Numara ara veya ekle</span>
                        <RbSearch className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                        <Input
                            type="tel"
                            inputMode="tel"
                            autoComplete="off"
                            value={phone}
                            onChange={e => setPhone(formatPhoneInput(e.target.value))}
                            placeholder="Numara ara veya ekle"
                            className="pl-9 tabular-nums"
                        />
                    </label>
                    <Button type="submit" variant="primary" size="lg" disabled={!complete || alreadyBlocked} loading={saving}
                        className="px-4 font-semibold">
                        {saving ? 'Engelleniyor…' : 'Engelle'}
                    </Button>
                </div>
                {complete && !alreadyBlocked && (
                    <Input
                        value={reason}
                        maxLength={200}
                        onChange={e => setReason(e.target.value)}
                        placeholder="Neden (isteğe bağlı, yalnızca personel görür) · ör. Sahte sipariş"
                        aria-label="Engel nedeni"
                    />
                )}
                {alreadyBlocked && <p className="px-1 text-label text-muted-foreground">Bu numara zaten engelli.</p>}
            </form>

            <QueryState
                state={load}
                errorTitle="Engelli numaralar yüklenemedi"
                loading={<SkeletonList rows={3} />}
                isEmpty={(items ?? []).length === 0}
                empty={<EmptyState icon={ShieldBan} title="Engelli numara yok" description="Engellediğiniz numaralar burada görünür. Panodaki siparişten de engelleyebilirsiniz." />}
            >
                {() => filtered.length === 0 ? (
                    <SearchEmptyState
                        noun="engel"
                        title="Bu numarayla eşleşen engel yok"
                        description={complete ? '“Engelle” ile ekleyebilirsiniz.' : 'Numarayı tamamlayın ya da aramayı temizleyin.'}
                        onClear={() => setPhone('')}
                    />
                ) : (
                    <ul className="flex flex-col gap-2.5">
                        {filtered.map(item => (
                            <li key={item.id}>
                                <Card className="gap-1.5">
                                    <div className="flex items-center justify-between gap-3">
                                        <p className="text-body font-semibold tabular-nums text-foreground">{displayPhone(item.phone)}</p>
                                        <Badge
                                            variant={item.blockedAttemptCount > 0 ? 'danger' : 'neutral'}
                                            className="tabular-nums"
                                            title={item.lastBlockedAttemptAt ? `Son deneme: ${formatDateTime(item.lastBlockedAttemptAt)}` : 'Henüz engellenen deneme yok'}
                                        >
                                            {item.blockedAttemptCount > 0 && <ShieldBan aria-hidden="true" />}
                                            {item.blockedAttemptCount > 0 ? `${item.blockedAttemptCount} deneme engellendi` : 'deneme yok'}
                                        </Badge>
                                    </div>
                                    <p className="text-label text-muted-foreground">
                                        {item.reason && <>{item.reason} · </>}
                                        {item.sourceDeliveryOrderNumber ? (
                                            item.sourceDeliveryOrderId ? (
                                                <><Link to={`/admin/online-orders?siparis=${encodeURIComponent(item.sourceDeliveryOrderId)}`}
                                                    className="rounded-sm text-rb-gold underline-offset-2 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">#{item.sourceDeliveryOrderNumber}</Link> siparişinden</>
                                            ) : <>#{item.sourceDeliveryOrderNumber} siparişinden</>
                                        ) : 'elle eklendi'}
                                        {' · '}
                                        {[item.blockedByName, formatDateShort(item.createdAt)].filter(Boolean).join(', ')}
                                    </p>
                                    <div className="flex items-center justify-between gap-3">
                                        <span className="text-xs text-muted-foreground">
                                            {item.lastBlockedAttemptAt ? `Son deneme ${shortDateTime(item.lastBlockedAttemptAt)}` : ''}
                                        </span>
                                        <Button variant="ghost" onClick={() => setUnblockTarget(item)} loading={removingId === item.id}
                                            aria-label={`${displayPhone(item.phone)} engelini kaldır`}
                                            className="text-label font-semibold text-muted-foreground hover:text-rb-red">
                                            {removingId === item.id ? 'Kaldırılıyor…' : 'Engeli kaldır'}
                                        </Button>
                                    </div>
                                </Card>
                            </li>
                        ))}
                    </ul>
                )}
            </QueryState>

            <AlertDialog open={unblockTarget !== null} onOpenChange={open => !open && setUnblockTarget(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Engeli kaldır</AlertDialogTitle>
                        <AlertDialogDescription>
                            {unblockTarget && `${displayPhone(unblockTarget.phone)} numarasının engeli kaldırılsın mı? Bu numara yeniden online sipariş verebilir.`}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Vazgeç</AlertDialogCancel>
                        <Button variant="primary" onClick={remove}>Engeli kaldır</Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}

import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { RbServiceBell } from '@/components/icons';
import { toast } from 'sonner';
import { customerRequestService } from '@/features/customerSite/api/customerRequestService';
import type { OrderRequest } from '@/features/customerSite/types';
import { TakeawayBadge } from '@/features/orders/components/TakeawayBadge';
import { getApiErrorMessage } from '@/lib/apiError';
import { formatPrice } from '@/lib/format';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { Textarea } from '@/components/ui/input';

interface Props {
    requests: OrderRequest[];
    /** Onay/red sonrası liste yeniden çekilsin. */
    onChanged: () => void;
    /** Garsonun "Masa taşı ve rezervasyon" yetkisi yoksa talepler yalnızca görüntülenir. */
    canDecide?: boolean;
    /** Bölüm başlığı (masa panelinde "Onay bekleyen QR sipariş"). */
    title?: string;
    /** Masa paneli gibi dar yerler: küçük başlık, tek sütun. */
    compact?: boolean;
}

function minutesAgo(createdAt: string, now: number): string {
    // Backend UTC döner ama "Z" eki olmayabilir.
    const created = new Date(createdAt.endsWith('Z') ? createdAt : `${createdAt}Z`).getTime();
    const minutes = Math.max(0, Math.floor((now - created) / 60000));
    return minutes === 0 ? 'şimdi' : `${minutes} dk önce`;
}

// Müşterilerin masadaki QR'dan gönderdiği, garson onayı bekleyen siparişler.
// Onaylanan sipariş masanın adisyonuna eklenir ve mutfağa düşer; reddedilen hiçbir yere gitmez.
// Ret nedeni müşterinin telefonunda "Onaylanmadı" kartında alıntı olarak görünür; hızlı seçim ya da serbest metin.
const QUICK_REASONS = [
    'Ürünlerden biri bu akşam bitti.',
    'Mutfak şu an yoğun, biraz bekletebilir miyiz?',
    'Siparişinizi masanızda birlikte alalım.',
] as const;
const REASON_MAX = 300;

export default function CustomerOrderRequests({ requests, onChanged, canDecide = true, title = 'Müşteri siparişleri', compact = false }: Props) {
    const [busyId, setBusyId] = useState<string | null>(null);
    const [now] = useState(() => Date.now());
    const [rejectingId, setRejectingId] = useState<string | null>(null);
    const [reason, setReason] = useState('');

    if (requests.length === 0) return null;

    const startReject = (request: OrderRequest) => {
        setRejectingId(request.id);
        setReason('');
    };

    const decide = async (request: OrderRequest, approve: boolean) => {
        if (busyId) return;
        setBusyId(request.id);
        try {
            if (approve) {
                await customerRequestService.approveOrderRequest(request.id);
                toast.success(`${request.tableName} siparişi onaylandı, mutfağa gönderildi.`);
            } else {
                await customerRequestService.rejectOrderRequest(request.id, reason.trim() || undefined);
                toast.success(`${request.tableName} siparişi reddedildi.`);
                setRejectingId(null);
                setReason('');
            }
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'İşlem yapılamadı. Lütfen tekrar deneyin.'));
        } finally {
            setBusyId(null);
            onChanged();
        }
    };

    return (
        <section aria-label="Onay bekleyen müşteri siparişleri" className="flex flex-col gap-2.5 sm:gap-3.5">
            <div className="flex items-center gap-2.5">
                <RbServiceBell className="h-6 w-6 text-rb-amber" aria-hidden="true" />
                <h2 className={compact ? 'font-serif text-title font-bold text-foreground' : 'font-serif text-heading font-bold text-foreground sm:text-display'}>{title}</h2>
                <Badge variant="brand" size="lg" className="tabular-nums">{requests.length}</Badge>
            </div>
            <div className={compact ? 'grid grid-cols-1 gap-2.5' : 'grid grid-cols-1 sm:grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-2.5 sm:gap-4'}>
                {requests.map(request => (
                    <article key={request.id} className="flex flex-col rounded-xl border-[1.5px] border-rb-gold bg-rb-gold-bg p-4">
                        <div className="flex items-baseline justify-between gap-3">
                            <h3 className="font-serif text-heading font-bold text-foreground">{request.tableName}</h3>
                            <span className="shrink-0 text-label text-muted-foreground tabular-nums">{minutesAgo(request.createdAt, now)}</span>
                        </div>
                        <p className="text-label text-muted-foreground">{request.regionName} · onay bekliyor</p>

                        <ul className="mt-3 flex flex-col gap-1.5">
                            {request.items.map((item, index) => (
                                <li key={`${item.setMenuId ?? item.productId}-${index}`} className="text-body text-foreground">
                                    <span className="font-bold tabular-nums">{item.quantity}×</span> {item.productName}
                                    {item.kind === 'setMenu' && (
                                        <Badge variant="neutral" className="ml-1.5 bg-card align-middle">Menü</Badge>
                                    )}
                                    {item.isTakeaway && <TakeawayBadge className="ml-1.5" />}
                                    {item.selections && item.selections.length > 0 && (
                                        <span className="block pl-7 text-label text-foreground">{item.selections.join(' · ')}</span>
                                    )}
                                    {item.note && <span className="block pl-7 text-label text-muted-foreground">Not: {item.note}</span>}
                                </li>
                            ))}
                        </ul>
                        {request.note && (
                            <p className="mt-2.5 rounded-lg bg-card px-3 py-2 text-body text-foreground">
                                <span className="font-semibold">Müşteri notu:</span> {request.note}
                            </p>
                        )}

                        <p className="mt-3 text-body font-semibold text-foreground">Toplam <span className="tabular-nums">{formatPrice(request.total)} ₺</span></p>

                        {!canDecide ? (
                            <p className="mt-3 text-body text-muted-foreground">Onaylamak için yetkiniz yok; yöneticinize haber verin.</p>
                        ) : rejectingId === request.id ? (
                            <div className="mt-3 flex flex-col gap-2.5 rounded-xl bg-card p-3">
                                <label htmlFor={`ret-${request.id}`} className="text-body font-semibold text-foreground">Müşteriye neden yazın <span className="font-normal text-muted-foreground">(isteğe bağlı)</span></label>
                                <div className="flex flex-wrap gap-2">
                                    {QUICK_REASONS.map(text => (
                                        <Chip key={text} size="touch" selected={reason === text} onClick={() => setReason(text)}
                                            className="h-auto min-h-11 justify-start py-2 text-left text-label font-medium whitespace-normal">
                                            {text}
                                        </Chip>
                                    ))}
                                </div>
                                <Textarea
                                    id={`ret-${request.id}`}
                                    value={reason}
                                    onChange={e => setReason(e.target.value.slice(0, REASON_MAX))}
                                    rows={2}
                                    maxLength={REASON_MAX}
                                    placeholder="ör. Künefe bu akşam bitti, katmer önerebiliriz."
                                    className="text-base"
                                />
                                <div className="grid grid-cols-2 gap-2.5">
                                    <Button variant="secondary" size="touch" onClick={() => setRejectingId(null)} disabled={busyId !== null}>
                                        Vazgeç
                                    </Button>
                                    <Button variant="danger" size="touch" onClick={() => decide(request, false)} disabled={busyId !== null} loading={busyId === request.id}>
                                        {busyId !== request.id && <X strokeWidth={2.5} aria-hidden="true" />}
                                        Reddet
                                    </Button>
                                </div>
                            </div>
                        ) : (
                            <div className="mt-3 grid grid-cols-2 gap-2.5">
                                <Button
                                    variant="secondary"
                                    size="touch"
                                    onClick={() => startReject(request)}
                                    disabled={busyId !== null}
                                    className="hover:border-rb-red hover:text-rb-red"
                                >
                                    <X strokeWidth={2.5} aria-hidden="true" />
                                    Reddet
                                </Button>
                                {/* Onay "success": ekranın altın ana eylemi (Ödeme al / Mutfağa gönder) ile yarışmasın. */}
                                <Button
                                    variant="success"
                                    size="touch"
                                    onClick={() => decide(request, true)}
                                    disabled={busyId !== null}
                                    loading={busyId === request.id}
                                >
                                    {busyId !== request.id && <Check strokeWidth={2.5} aria-hidden="true" />}
                                    Onayla
                                </Button>
                            </div>
                        )}
                    </article>
                ))}
            </div>
        </section>
    );
}

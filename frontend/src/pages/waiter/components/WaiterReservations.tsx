import { useState } from 'react';
import { CalendarCheck, Phone, Users } from 'lucide-react';
import { toast } from 'sonner';
import { customerRequestService } from '@/features/customerSite/api/customerRequestService';
import { RESERVATION_PENDING, type StaffReservation } from '@/features/customerSite/types';
import { PreOrderBadge, PreOrderPanel, ReservationArrivalActions } from '@/features/customerSite/components/ReservationArrival';
import { ReservationCodeBadge, ReservationShareActions } from '@/features/customerSite/components/ReservationShare';
import { getApiErrorMessage } from '@/lib/apiError';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { PageError } from '@/components/ui/page-state';
import { Skeleton } from '@/components/ui/skeleton';

interface Props {
    reservations: StaffReservation[];
    loading: boolean;
    /** Liste alınamadı: "rezervasyon yok" değil, hata + Tekrar dene. */
    error?: unknown;
    onRetry: () => void;
    /** Rezervasyon onay/iptal: "Masa taşı ve rezervasyon" yetkisi. */
    canDecide: boolean;
    onChanged: () => void;
}

// "2026-11-14" → "14 Kasım Cumartesi"
function formatDay(date: string): string {
    const [year, month, day] = date.split('-').map(Number);
    return new Date(year, month - 1, day).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' });
}

// Garson · Rezervasyon sekmesi: sitenin ve personelin aldığı yaklaşan rezervasyonlar (garsonun bölgeleri).
export default function WaiterReservations({ reservations, loading, error, onRetry, canDecide, onChanged }: Props) {
    const [busyId, setBusyId] = useState<string | null>(null);

    const decide = async (reservation: StaffReservation, decision: 'confirm' | 'reject' | 'cancel') => {
        if (busyId) return;
        setBusyId(reservation.id);
        try {
            if (decision === 'confirm') await customerRequestService.confirmReservation(reservation.id);
            else if (decision === 'reject') await customerRequestService.rejectReservation(reservation.id);
            else await customerRequestService.cancelReservation(reservation.id);
            toast.success(decision === 'confirm' ? 'Rezervasyon onaylandı.' : decision === 'reject' ? 'Talep reddedildi.' : 'Rezervasyon iptal edildi.');
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'İşlem yapılamadı.'));
        } finally {
            setBusyId(null);
            onChanged();
        }
    };

    if (loading) {
        return (
            <div role="status" aria-label="Rezervasyonlar yükleniyor" className="flex flex-col gap-2.5">
                {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)}
            </div>
        );
    }
    if (error != null && reservations.length === 0) {
        return (
            <PageError
                title="Rezervasyonlar yüklenemedi"
                message={getApiErrorMessage(error, 'Bağlantınızı kontrol edip tekrar deneyin.')}
                onRetry={onRetry}
            />
        );
    }
    if (reservations.length === 0) {
        return (
            <div className="flex flex-col items-center gap-2 py-16 text-center">
                <CalendarCheck className="size-10 text-muted-foreground" aria-hidden="true" />
                <p className="font-serif text-heading font-bold text-foreground">Yaklaşan rezervasyon yok</p>
                <p className="text-body text-muted-foreground">Bir masayı ayırmak için masayı açıp "…" menüsünden Rezervasyon'u seçin.</p>
            </div>
        );
    }

    const days = [...new Set(reservations.map(r => r.date))];

    return (
        <div className="flex flex-col gap-5">
            {days.map(day => (
                <section key={day} className="flex flex-col gap-2">
                    <h2 className="px-1 text-label font-semibold text-muted-foreground">{formatDay(day)}</h2>
                    <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                        {reservations.filter(r => r.date === day).map(r => {
                            const pending = r.status === RESERVATION_PENDING;
                            return (
                                <article key={r.id} className={cn('flex flex-col gap-2 rounded-xl border bg-card p-3.5', pending ? 'border-rb-gold' : 'border-border')}>
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                            <p className="font-serif text-heading font-bold text-foreground"><span className="tabular-nums">{r.time}</span> · {r.guestName}</p>
                                            <p className="text-label text-muted-foreground">{r.tableName} · {r.regionName} · {r.time}–{r.endTime}</p>
                                        </div>
                                        <div className="flex shrink-0 flex-col items-end gap-1">
                                            <Badge variant={pending ? 'warning' : 'success'} size="lg">
                                                {pending ? 'Onay bekliyor' : 'Onaylı'}
                                            </Badge>
                                            <PreOrderBadge reservation={r} />
                                        </div>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-body text-foreground">
                                        <span className="inline-flex items-center gap-1.5"><Users className="size-4 text-muted-foreground" aria-hidden="true" />{r.partySize} kişi</span>
                                        {r.contact && <a href={`tel:${r.contact}`} className="inline-flex min-h-11 items-center gap-1.5 rounded-md underline-offset-2 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"><Phone className="size-4 text-muted-foreground" aria-hidden="true" />{r.contact}</a>}
                                        <ReservationCodeBadge code={r.code} />
                                    </div>
                                    {r.note && <p className="rounded-lg bg-muted px-3 py-2 text-body text-foreground">{r.note}</p>}
                                    <PreOrderPanel reservation={r} />
                                    <ReservationShareActions reservation={r} />
                                    {canDecide && !pending && (
                                        <ReservationArrivalActions reservation={r} onChanged={onChanged} disabled={busyId !== null} className="mt-1" />
                                    )}
                                    {canDecide && (
                                        <div className="mt-1 grid grid-cols-2 gap-2">
                                            {pending ? (
                                                <>
                                                    <Button variant="secondary" size="touch" disabled={busyId !== null} onClick={() => decide(r, 'reject')}>Reddet</Button>
                                                    <Button variant="success" size="touch" disabled={busyId !== null} onClick={() => decide(r, 'confirm')}>Onayla</Button>
                                                </>
                                            ) : (
                                                <Button variant="destructive" size="touch" disabled={busyId !== null} onClick={() => decide(r, 'cancel')} className="col-span-2">İptal et</Button>
                                            )}
                                        </div>
                                    )}
                                </article>
                            );
                        })}
                    </div>
                </section>
            ))}
        </div>
    );
}

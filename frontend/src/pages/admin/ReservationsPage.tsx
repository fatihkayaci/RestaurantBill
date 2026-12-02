import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { CalendarCheck, Phone, Search, Settings2, Users } from 'lucide-react';
import { EmptyState } from '@/components/ui/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { QueryState } from '@/components/ui/query-state';
import { SkeletonCards } from '@/components/ui/skeleton';
import { useLoader } from '@/lib/useLoader';
import { customerRequestService } from '@/features/customerSite/api/customerRequestService';
import { reservationSettingsService } from '@/features/customerSite/api/reservationSettingsService';
import {
    formatDuration, RESERVATION_CONFIRMED, RESERVATION_PENDING, type ReservationRules, type StaffReservation,
} from '@/features/customerSite/types';
import { createHubConnection } from '@/lib/signalrConnection';
import { getApiErrorMessage } from '@/lib/apiError';
import { PreOrderBadge, PreOrderPanel, ReservationArrivalActions } from '@/features/customerSite/components/ReservationArrival';
import { ReservationCodeBadge, ReservationShareActions } from '@/features/customerSite/components/ReservationShare';
import { normalizeReservationCodeQuery } from '@/features/customerSite/reservationCode';
import { settingsPath } from './settings/settingsTabs';

type Decision = 'confirm' | 'reject' | 'cancel';

// "2026-11-14" → "14 Kasım Cumartesi" (gün adı rezervasyonda önemli; lib/format'ta bu biçim yok).
const DAY_FORMAT = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' });
function formatDay(date: string): string {
    const [year, month, day] = date.split('-').map(Number);
    return DAY_FORMAT.format(new Date(year, month - 1, day));
}

// Arama: kod (büyük/küçük harf, boşluk ve tire fark etmez), misafir adı ya da telefonun rakamları.
function matches(reservation: StaffReservation, query: string): boolean {
    const text = query.trim();
    if (!text) return true;
    const code = normalizeReservationCodeQuery(text);
    if (code && normalizeReservationCodeQuery(reservation.code).includes(code)) return true;
    if (reservation.guestName.toLocaleLowerCase('tr-TR').includes(text.toLocaleLowerCase('tr-TR'))) return true;
    const digits = text.replace(/\D/g, '');
    return digits.length >= 3 && reservation.contact.replace(/\D/g, '').includes(digits);
}

const DECISION_DONE: Record<Decision, string> = {
    confirm: 'Rezervasyon onaylandı.',
    reject: 'Rezervasyon talebi reddedildi.',
    cancel: 'Rezervasyon iptal edildi.',
};

// Müşterilerin siteden gönderdiği rezervasyon talepleri. Onay masayı o saat aralığı için ayırır;
// masanın anlık durumunu (Boş/Dolu/Rezerve) değiştirmez.
export default function ReservationsPage() {
    const [reservations, setReservations] = useState<StaffReservation[]>([]);
    const [busyId, setBusyId] = useState<string | null>(null);
    const [rules, setRules] = useState<ReservationRules | null>(null);
    const [query, setQuery] = useState('');

    useEffect(() => {
        reservationSettingsService.get()
            .then(setRules)
            .catch(err => toast.error(getApiErrorMessage(err, 'Rezervasyon ayarları yüklenemedi.')));
    }, []);

    // Hata "Bekleyen rezervasyon yok" gibi görünmez: kutu + Tekrar dene. Canlı yenilemede hata olursa liste kalır, üstte şerit.
    const reservationsLoad = useLoader(async () => { setReservations(await customerRequestService.getReservations()); });
    const { reload } = reservationsLoad;
    const load = () => { void reload(); };

    // Yeni talep geldiğinde sayfa kendiliğinden yenilensin.
    useEffect(() => {
        const { connection, stop } = createHubConnection('/table-hub');
        connection.on('CustomerRequestsChanged', () => { void reload(); });
        let cancelled = false;
        connection.start().catch(err => { if (!cancelled) console.error('SignalR:', err); });
        return () => { cancelled = true; stop(); };
    }, [reload]);

    const decide = async (reservation: StaffReservation, decision: Decision) => {
        if (busyId) return;
        setBusyId(reservation.id);
        try {
            if (decision === 'confirm') await customerRequestService.confirmReservation(reservation.id);
            else if (decision === 'reject') await customerRequestService.rejectReservation(reservation.id);
            else await customerRequestService.cancelReservation(reservation.id);
            toast.success(DECISION_DONE[decision]);
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'İşlem yapılamadı.'));
        } finally {
            setBusyId(null);
            load();
        }
    };

    const visible = reservations.filter(r => matches(r, query));
    const pending = visible.filter(r => r.status === RESERVATION_PENDING);
    const confirmed = visible.filter(r => r.status === RESERVATION_CONFIRMED);

    const card = (reservation: StaffReservation) => {
        const isPending = reservation.status === RESERVATION_PENDING;
        const busy = busyId !== null;
        return (
            <article key={reservation.id} className="h-full">
                <Card className="h-full">
                    <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                            <p className="font-serif text-title font-bold text-foreground tabular-nums">
                                {reservation.time}–{reservation.endTime}
                            </p>
                            <p className="text-label text-muted-foreground">{formatDay(reservation.date)}</p>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1.5">
                            <Badge size="lg" variant="brand" className="text-foreground">{reservation.tableName}</Badge>
                            <ReservationCodeBadge code={reservation.code} />
                        </div>
                    </div>

                    <div className="flex flex-col gap-1.5 text-body text-foreground">
                        <p className="flex flex-wrap items-center gap-2 font-semibold">
                            {reservation.guestName}
                            <PreOrderBadge reservation={reservation} />
                        </p>
                        <a href={`tel:${reservation.contact.replace(/\s/g, '')}`} className="flex items-center gap-2 self-start rounded-md text-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">
                            <Phone className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                            {reservation.contact}
                        </a>
                        <p className="flex items-center gap-2 text-muted-foreground">
                            <Users className="size-4 shrink-0" aria-hidden="true" />
                            {reservation.partySize} kişi · {reservation.regionName}
                        </p>
                        {reservation.note && (
                            <p className="rounded-lg bg-muted px-3 py-2 text-foreground">
                                <span className="font-semibold">Not:</span> {reservation.note}
                            </p>
                        )}
                    </div>

                    <ReservationShareActions reservation={reservation} />

                    {isPending ? (
                        <div className="mt-auto grid grid-cols-2 gap-2">
                            <Button variant="secondary" size="touch" onClick={() => decide(reservation, 'reject')} disabled={busy}>
                                Reddet
                            </Button>
                            <Button variant="success" size="touch" onClick={() => decide(reservation, 'confirm')} disabled={busy} loading={busyId === reservation.id}>
                                Onayla
                            </Button>
                        </div>
                    ) : (
                        <div className="mt-auto flex flex-col gap-2">
                            <PreOrderPanel reservation={reservation} />
                            <ReservationArrivalActions reservation={reservation} onChanged={load} disabled={busy} />
                            <Button variant="ghost" onClick={() => decide(reservation, 'cancel')} disabled={busy} className="text-muted-foreground hover:text-rb-red">
                                Rezervasyonu iptal et
                            </Button>
                        </div>
                    )}
                </Card>
            </article>
        );
    };

    const grid = 'grid grid-cols-1 gap-4 sm:grid-cols-[repeat(auto-fill,minmax(280px,1fr))]';

    return (
        <div className="space-y-5">
            <PageHeader
                title="Rezervasyonlar"
                description={<>
                    Müşterilerin siteden gönderdiği talepler.
                    {rules && ` Onayladığınız rezervasyon masayı ${formatDuration(rules.durationMinutes)} için ayırır.`}
                </>}
                actions={
                    <Button variant="secondary" size="lg" asChild>
                        <Link to={settingsPath('rezervasyon')}>
                            <Settings2 aria-hidden="true" />
                            Rezervasyon ve ön sipariş ayarları
                        </Link>
                    </Button>
                }
            />
            {rules && !rules.enabled && (
                <Badge size="lg" variant="danger">Online rezervasyon kapalı: sitede rezervasyon bölümü görünmüyor.</Badge>
            )}

            <QueryState
                state={reservationsLoad}
                errorTitle="Rezervasyonlar yüklenemedi"
                isEmpty={reservations.length === 0}
                empty={
                    <EmptyState
                        icon={CalendarCheck}
                        title="Bekleyen rezervasyon yok"
                        description="Müşteriler restoran sitenizden masa ve saat seçip talep gönderdiğinde burada görünür."
                    />
                }
                loading={<SkeletonCards count={3} className={grid} cardClassName="h-52" />}
            >
                {() => (
                    <div className="space-y-5">
                        <div className="relative max-w-sm">
                            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                            <label htmlFor="rez-ara" className="sr-only">Rezervasyon ara</label>
                            <Input
                                id="rez-ara"
                                type="search"
                                value={query}
                                onChange={e => setQuery(e.target.value)}
                                placeholder="Kod (K7M-2QP), ad ya da telefon"
                                autoComplete="off"
                                className="pl-9"
                            />
                        </div>
                        {query.trim() && visible.length === 0 && (
                            <p className="text-body text-muted-foreground">Aramanızla eşleşen rezervasyon yok. Liste yalnızca bekleyen ve yaklaşan onaylı rezervasyonları içerir.</p>
                        )}

                        <section className="space-y-3">
                            <h2 className="flex items-center gap-2 text-title font-semibold text-foreground">
                                Onay bekleyenler
                                <Badge variant="solid" className="tabular-nums">{pending.length}</Badge>
                            </h2>
                            {pending.length === 0
                                ? <p className="text-body text-muted-foreground">Onay bekleyen talep yok.</p>
                                : <div className={grid}>{pending.map(card)}</div>}
                        </section>

                        <section className="space-y-3">
                            <h2 className="text-title font-semibold text-foreground">Onaylı, yaklaşan rezervasyonlar</h2>
                            {confirmed.length === 0
                                ? <p className="text-body text-muted-foreground">Onaylı rezervasyon yok.</p>
                                : <div className={grid}>{confirmed.map(card)}</div>}
                        </section>
                    </div>
                )}
            </QueryState>
        </div>
    );
}

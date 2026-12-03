import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AlertTriangle } from 'lucide-react';
import { RbCashRegister } from '@/components/icons';
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Chip, SegmentedControl } from '@/components/ui/chip';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { Textarea } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { QueryState } from '@/components/ui/query-state';
import { Skeleton, SkeletonCards } from '@/components/ui/skeleton';
import { useLoader } from '@/lib/useLoader';
import { shiftService } from '@/features/cashier/api/shiftService';
import { userService } from '@/features/users/api/userService';
import { branchService } from '@/features/branches/api/branchService';
import { reportService } from '@/features/reports/api/reportService';
import { presetRange, type DatePreset } from '@/features/reports/hooks/useReportFilter';
import type { PaymentMethod, Shift, ShiftCourierCash, ShiftStartCandidate, ShiftSummary } from '@/features/cashier/types';
import type { ShiftReport } from '@/features/reports/types';
import { createHubConnection } from '@/lib/signalrConnection';
import { getApiErrorMessage } from '@/lib/apiError';
import { formatAmount, formatDateShort, formatTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import CloseShiftModal from './components/CloseShiftModal';
import UnsettledCourierCashWarning from '@/pages/cashier/components/UnsettledCourierCashWarning';
import LateCountModal from './components/LateCountModal';
import ShiftDetailModal from './components/ShiftDetailModal';
import StartShiftModal from './components/StartShiftModal';

const METHOD_LABELS: Record<PaymentMethod, string> = { 1: 'Kart', 2: 'Nakit', 3: 'QR', 4: 'IBAN' };
const REVIEW_PENDING = 1;
const REVIEW_REJECTED = 3;
const COUNT_NOT_COUNTED = 2;
const PRESETS: { key: DatePreset; label: string }[] = [
    { key: 'today', label: 'Bugün' },
    { key: 'yesterday', label: 'Dün' },
    { key: 'week', label: 'Bu hafta' },
    { key: 'month', label: 'Bu ay' },
];

interface RegisterCard {
    candidate: ShiftStartCandidate;
    shift: Shift | null;
    summary: ShiftSummary | null;
}

type ReviewTarget = { shift: Shift; type: 'opening' | 'closing'; action: 'approve' | 'reject' };

const formatTL = (amount: number) => `${formatAmount(amount)} ₺`;
const timeOf = (iso: string) => formatTime(iso);
const dayTimeOf = (iso: string) => {
    const d = new Date(iso);
    const today = new Date();
    const yesterday = new Date(); yesterday.setDate(today.getDate() - 1);
    const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
    const prefix = sameDay(d, today) ? 'bugün' : sameDay(d, yesterday) ? 'dün' : formatDateShort(d);
    return `${prefix} ${timeOf(iso)}`;
};

// Gün Sonu'nun yerine: kasa başına açık vardiya, sayım ve fark onayı tek sayfada. Raporlar'daki
// Kasa & Vardiya sekmesi yalnızca okur. Tasarım: canvas "Vardiyalar".
export default function ShiftsPage() {
    const [cards, setCards] = useState<RegisterCard[]>([]);
    const [dayEndTime, setDayEndTime] = useState<string | null>(null);

    const [preset, setPreset] = useState<DatePreset>('today');
    const [report, setReport] = useState<ShiftReport | null>(null);
    const [onlyPending, setOnlyPending] = useState(false);
    const [userNames, setUserNames] = useState<Record<string, string>>({});

    const [startTarget, setStartTarget] = useState<ShiftStartCandidate | null>(null);
    const [closeTarget, setCloseTarget] = useState<{ id: string; cashRegisterName: string } | null>(null);
    const [closeWithoutCountTarget, setCloseWithoutCountTarget] = useState<{ id: string; cashRegisterName: string } | null>(null);
    // Sayımsız kapatma onayında kuryede kalan tahsilat uyarısı (vardiya özetinden).
    const [withoutCountCouriers, setWithoutCountCouriers] = useState<ShiftCourierCash[]>([]);
    const [lateCountTarget, setLateCountTarget] = useState<Shift | null>(null);
    const [detailTarget, setDetailTarget] = useState<{ id: string; cashRegisterName: string } | null>(null);
    const [reviewTarget, setReviewTarget] = useState<ReviewTarget | null>(null);
    const [rejectNote, setRejectNote] = useState('');
    const [submitting, setSubmitting] = useState(false);

    // Kasa kartları: hata "Kullanımda kasa yok" gibi görünmez, kutu + Tekrar dene çıkar.
    const cardsLoad = useLoader(async () => {
        const candidates = await shiftService.getStartCandidates();
        const withDetail = await Promise.all(candidates.map(async (candidate): Promise<RegisterCard> => {
            if (!candidate.hasOpenShift) return { candidate, shift: null, summary: null };
            const [shift, summary] = await Promise.all([
                shiftService.getCurrent(candidate.cashRegisterId),
                shiftService.getShiftSummary(candidate.openShiftId!),
            ]);
            return { candidate, shift, summary };
        }));
        setCards(withDetail);
    });

    // Geçmiş vardiyalar: dönem değişince yeniden yüklenir.
    const reportLoad = useLoader(async () => { setReport(await reportService.getShiftReport(presetRange(preset))); }, preset);

    const { reload: reloadCards } = cardsLoad;
    const { reload: reloadReport } = reportLoad;
    const refreshAll = useCallback(() => {
        void reloadCards();
        void reloadReport();
    }, [reloadCards, reloadReport]);

    useEffect(() => {
        branchService.getMyBranch().then(b => setDayEndTime(b.dayEndTime?.slice(0, 5) ?? null)).catch(() => {});
        // Rapor satırlarındaki "kapatan" için ad sözlüğü; giriş yapan kullanıcı listede olmadığından ayrıca eklenir.
        Promise.all([userService.getUsersByRestaurantId(), userService.getCurrentUser()])
            .then(([users, me]) => setUserNames(Object.fromEntries([...users.map(u => [u.id, u.fullName] as const), [me.id, me.fullName]])))
            .catch(() => {});
    }, []);

    useEffect(() => {
        const { connection, stop } = createHubConnection('/cashier-hub');
        connection.on('ShiftAutoClosed', (cashRegisterName: string) => {
            toast.info(`${cashRegisterName} kasasındaki gün, gün sonu saatinde sayımsız kapatıldı.`);
            refreshAll();
        });
        // Başka bir yönetici (ya da sahip) bir kasada gün başlattı.
        connection.on('ShiftsChanged', () => refreshAll());
        connection.start().catch((err: Error) => {
            if (!err.message.includes('stopped during negotiation')) console.error('SignalR Connection Error:', err);
        });
        return () => { stop(); };
    }, [refreshAll]);

    const askCloseWithoutCount = (target: { id: string; cashRegisterName: string }) => {
        setWithoutCountCouriers([]);
        setCloseWithoutCountTarget(target);
        shiftService.getShiftSummary(target.id)
            .then(summary => setWithoutCountCouriers(summary.couriersWithUnsettledCash ?? []))
            .catch(() => {});
    };

    const handleCloseWithoutCount = async () => {
        if (!closeWithoutCountTarget) return;
        setSubmitting(true);
        try {
            await shiftService.closeShiftWithoutCount(closeWithoutCountTarget.id);
            toast.success('Vardiya sayımsız kapatıldı; sayım sonradan girilebilir.');
            setCloseWithoutCountTarget(null);
            refreshAll();
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Vardiya kapatılamadı.'));
        } finally {
            setSubmitting(false);
        }
    };

    const openLateCount = async (shiftId: string) => {
        try {
            setLateCountTarget(await shiftService.getById(shiftId));
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Vardiya bulunamadı.'));
        }
    };

    const handleConfirmReview = async () => {
        if (!reviewTarget) return;
        setSubmitting(true);
        try {
            const { shift, type, action } = reviewTarget;
            if (type === 'opening') {
                if (action === 'approve') await shiftService.approveOpeningDifference(shift.id);
                else await shiftService.rejectOpeningDifference(shift.id, rejectNote || undefined);
            } else {
                if (action === 'approve') await shiftService.approveDifference(shift.id);
                else await shiftService.rejectDifference(shift.id, rejectNote || undefined);
            }
            toast.success(action === 'approve' ? 'Fark onaylandı.' : 'Fark reddedildi.');
            setReviewTarget(null);
            void reportLoad.reload();
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'İşlem gerçekleştirilemedi.'));
        } finally {
            setSubmitting(false);
        }
    };

    const requiresOpeningReview = (s: Shift) => s.openingDifference !== 0 && s.openingDifferenceReviewStatus === REVIEW_PENDING;
    const requiresClosingReview = (s: Shift) => s.status === 2 && !!s.difference && s.difference !== 0 && s.closingDifferenceReviewStatus === REVIEW_PENDING;
    const requiresCount = (s: Shift) => s.status === 2 && s.countStatus === COUNT_NOT_COUNTED;
    const needsAttention = (s: Shift) => requiresOpeningReview(s) || requiresClosingReview(s) || requiresCount(s);

    const rows = (report?.shifts ?? []).filter(s => !onlyPending || needsAttention(s));
    const pendingCount = (report?.shifts ?? []).filter(needsAttention).length;

    const th = 'px-4 py-3 text-label font-semibold text-muted-foreground';
    const reviewBadge = (status: number | null | undefined) =>
        status === REVIEW_PENDING ? 'warning' : status === REVIEW_REJECTED ? 'danger' : 'neutral';
    const reviewText = (status: number | null | undefined) =>
        status === REVIEW_PENDING ? 'onayı bekliyor' : status === REVIEW_REJECTED ? 'reddedildi' : 'onaylandı';

    return (
        <div className="space-y-5">
            <PageHeader
                title="Vardiyalar"
                description="Günü başlat, kasayı kasiyere ata; kapanış sayımı ve fark onayı"
                actions={dayEndTime && (
                    <p className="max-w-xs text-label text-muted-foreground">Gün sonu saati <span className="tabular-nums">{dayEndTime}</span> · sayılmayan vardiyalar o saatte sistem tarafından kapanır</p>
                )}
            />

            {/* Kasa kartları */}
            <QueryState
                state={cardsLoad}
                errorTitle="Vardiya bilgileri alınamadı"
                isEmpty={cards.length === 0}
                empty={
                    <EmptyState
                        icon={RbCashRegister}
                        title="Kullanımda kasa yok"
                        description="Vardiya açmak için önce Kasalar sayfasından bir kasa ekle ya da devre dışı bir kasayı kullanıma al."
                        link={{ label: 'Kasalara git', to: '/admin/cash-registers' }}
                    />
                }
                loading={<SkeletonCards count={3} className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3" cardClassName="h-56" />}
            >
                {() => (
                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
                        {cards.map(({ candidate, shift, summary }) => {
                            const state: 'open' | 'empty' | 'uncounted' = candidate.hasOpenShift ? 'open' : candidate.requiresCount ? 'uncounted' : 'empty';
                            return (
                                <Card
                                    key={candidate.cashRegisterId}
                                    padding="lg"
                                    className={cn(
                                        state === 'empty' && 'border-dashed border-rb-gold/40',
                                        state === 'uncounted' && 'border-rb-amber/50'
                                    )}
                                >
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <h2 className="font-serif text-title font-bold text-foreground">{candidate.cashRegisterName}</h2>
                                            <p className="mt-0.5 truncate text-label text-muted-foreground">
                                                {state === 'open' && `${candidate.openShiftOwnerName || '—'} · ${candidate.openedAt ? timeOf(candidate.openedAt) : ''}'den beri`}
                                                {state === 'empty' && (candidate.lastClosedAt
                                                    ? `Son vardiya ${dayTimeOf(candidate.lastClosedAt)}'de sayımla kapandı`
                                                    : 'Bu kasada henüz vardiya açılmadı')}
                                                {state === 'uncounted' && `${candidate.lastShiftOwnerName || 'Önceki vardiya'} · ${candidate.lastClosedAt ? dayTimeOf(candidate.lastClosedAt) : ''}'de ${candidate.lastClosedBySystem ? 'sistem kapattı' : 'sayımsız kapandı'}`}
                                            </p>
                                        </div>
                                        <Badge size="lg" variant={state === 'open' ? 'success' : state === 'uncounted' ? 'warning' : 'neutral'}>
                                            {state === 'open' && <span className="size-1.5 rounded-full bg-rb-green" aria-hidden="true" />}
                                            {state === 'open' ? 'Vardiyada' : state === 'empty' ? 'Boş' : 'Sayım bekliyor'}
                                        </Badge>
                                    </div>

                                    {state === 'open' && shift && summary && (
                                        <>
                                            <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
                                                <div>
                                                    <dt className="text-label text-muted-foreground">Açılış</dt>
                                                    <dd className="text-body font-semibold text-foreground tabular-nums">{formatTL(shift.openingBalance)}</dd>
                                                </div>
                                                <div>
                                                    <dt className="text-label text-muted-foreground">İşlem</dt>
                                                    <dd className="text-body font-semibold text-foreground tabular-nums">{summary.transactionCount}</dd>
                                                </div>
                                                <div>
                                                    <dt className="text-label text-muted-foreground">Nakit / Kart</dt>
                                                    <dd className="text-body font-semibold text-foreground tabular-nums">
                                                        {formatTL(summary.breakdown.find(b => b.method === 2)?.amount ?? 0)} / {formatTL(summary.breakdown.find(b => b.method === 1)?.amount ?? 0)}
                                                    </dd>
                                                </div>
                                                <div>
                                                    <dt className="text-label text-muted-foreground">Kasada olması gereken</dt>
                                                    <dd className="text-body font-semibold text-foreground tabular-nums">{formatTL(summary.expectedCashInRegister ?? 0)}</dd>
                                                </div>
                                            </dl>
                                            {summary.breakdown.some(b => (b.method === 3 || b.method === 4) && b.amount > 0) && (
                                                <p className="text-label text-muted-foreground tabular-nums">
                                                    {summary.breakdown
                                                        .filter(b => (b.method === 3 || b.method === 4) && b.amount > 0)
                                                        .map(b => `${METHOD_LABELS[b.method]} ${formatTL(b.amount)}`)
                                                        .join(' · ')}
                                                </p>
                                            )}
                                            {summary.openTablesCount > 0 && (
                                                <p className="flex items-center gap-1.5 text-body text-rb-amber">
                                                    <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
                                                    {summary.openTablesCount} masanın hesabı hâlâ açık
                                                </p>
                                            )}
                                            <div className="mt-auto flex flex-wrap gap-2">
                                                <Button variant="secondary" className="flex-1" onClick={() => setCloseTarget({ id: shift.id, cashRegisterName: candidate.cashRegisterName })}>Gün kapat</Button>
                                                <Button variant="secondary" onClick={() => askCloseWithoutCount({ id: shift.id, cashRegisterName: candidate.cashRegisterName })}>Sayımsız kapat</Button>
                                                <Button variant="ghost" onClick={() => setDetailTarget({ id: shift.id, cashRegisterName: candidate.cashRegisterName })}>Detay</Button>
                                            </div>
                                        </>
                                    )}

                                    {state === 'open' && (!shift || !summary) && <Skeleton className="h-24" />}

                                    {state === 'empty' && (
                                        <>
                                            <p className="text-body text-muted-foreground">Kasa hazır. Günü başlatıp bir kasiyere ata; kasiyer, kasası atanmadan ödeme ekranına giremez. İstersen günü kendi adına da başlatabilirsin.</p>
                                            <Button variant="secondary" className="mt-auto" onClick={() => setStartTarget(candidate)}>Gün başlat</Button>
                                        </>
                                    )}

                                    {state === 'uncounted' && (
                                        <>
                                            <p className="text-body text-muted-foreground">
                                                Gün sayılmadan kapandı. Kapanış sayımını şimdi girersen fark {candidate.lastShiftOwnerName ? `${candidate.lastShiftOwnerName} adlı kişinin` : 'o'} gününe yazılır; girmezsen sayım bir sonraki gün başlatılırken istenir.
                                            </p>
                                            <div className="mt-auto flex flex-wrap gap-2">
                                                <Button variant="secondary" className="flex-1" onClick={() => candidate.lastClosedShiftId && openLateCount(candidate.lastClosedShiftId)}>Gün kapat</Button>
                                                <Button variant="ghost" onClick={() => setStartTarget(candidate)}>Gün başlat</Button>
                                            </div>
                                        </>
                                    )}
                                </Card>
                            );
                        })}
                    </div>
                )}
            </QueryState>

            {/* Geçmiş vardiyalar */}
            <Card padding="none" className="overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5">
                    <div className="flex flex-wrap items-center gap-3">
                        <h2 className="text-body font-semibold text-foreground">Geçmiş vardiyalar</h2>
                        <SegmentedControl
                            label="Dönem"
                            size="sm"
                            value={preset}
                            onChange={setPreset}
                            options={PRESETS.map(p => ({ value: p.key, label: p.label }))}
                        />
                    </div>
                    <Chip
                        size="sm"
                        selected={onlyPending}
                        onClick={() => setOnlyPending(v => !v)}
                        count={reportLoad.status === 'ready' && pendingCount > 0 ? pendingCount : undefined}
                    >
                        Sadece inceleme bekleyenler
                    </Chip>
                </div>

                <QueryState
                    state={reportLoad}
                    errorTitle="Geçmiş vardiyalar alınamadı"
                    loading={<div role="status" aria-label="Yükleniyor" className="space-y-2 p-5">{[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-10" />)}</div>}
                >
                    {() => (
                        <div className="overflow-x-auto">
                            <table className="w-full text-body">
                                <thead>
                                    <tr className="border-b border-border">
                                        <th scope="col" className={cn(th, 'pl-5 text-left')}>Kasa</th>
                                        <th scope="col" className={cn(th, 'text-left')}>Açan / Kapatan</th>
                                        <th scope="col" className={cn(th, 'text-left')}>Açıldı / Kapandı</th>
                                        <th scope="col" className={cn(th, 'text-right')}>Beklenen</th>
                                        <th scope="col" className={cn(th, 'text-right')}>Sayılan</th>
                                        <th scope="col" className={cn(th, 'text-right')}>Fark</th>
                                        <th scope="col" className={cn(th, 'text-left')}>Durum</th>
                                        <th scope="col" className={th}><span className="sr-only">İşlemler</span></th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {rows.length === 0 ? (
                                        <tr><td colSpan={8} className="px-5 py-10 text-center text-body text-muted-foreground">{onlyPending ? 'İnceleme bekleyen vardiya yok.' : 'Bu aralıkta vardiya yok.'}</td></tr>
                                    ) : rows.map(s => {
                                        const isOpen = s.status === 1;
                                        const expected = isOpen ? s.expectedOpeningBalance : s.expectedClosingBalance;
                                        const counted = isOpen ? s.openingBalance : s.countedClosingBalance;
                                        const diff = isOpen ? s.openingDifference : s.difference;
                                        const hasDifference = diff !== null && diff !== undefined && diff !== 0;
                                        const openingPending = requiresOpeningReview(s);
                                        const closingPending = requiresClosingReview(s);
                                        return (
                                            <tr key={s.id} className="border-b border-border align-top transition-colors last:border-0 hover:bg-muted/30">
                                                <td className="px-5 py-3.5 font-medium whitespace-nowrap text-foreground">{s.cashRegisterName}</td>
                                                <td className="px-4 py-3.5 whitespace-nowrap text-muted-foreground">
                                                    {s.openedByUserName || userNames[s.openedByUserId] || '—'}
                                                    {s.closedByUserId && <><br /><span className="text-label">→ {userNames[s.closedByUserId] ?? '—'}</span></>}
                                                    {!s.closedByUserId && s.closedBySystem && <><br /><span className="text-label">→ Sistem</span></>}
                                                </td>
                                                <td className="px-4 py-3.5 whitespace-nowrap text-muted-foreground tabular-nums">
                                                    {dayTimeOf(s.openedAt)}
                                                    <br /><span className="text-label">→ {s.closedAt ? dayTimeOf(s.closedAt) : 'açık'}</span>
                                                </td>
                                                <td className="px-4 py-3.5 text-right whitespace-nowrap text-foreground tabular-nums">
                                                    {formatTL(expected)}<br />
                                                    <span className="text-label text-muted-foreground">{isOpen ? 'açılış' : 'kapanış'}</span>
                                                </td>
                                                <td className="px-4 py-3.5 text-right whitespace-nowrap text-foreground tabular-nums">{counted != null ? formatTL(counted) : '—'}</td>
                                                <td className={cn('px-4 py-3.5 text-right whitespace-nowrap tabular-nums', !hasDifference ? 'text-muted-foreground' : diff! < 0 ? 'text-rb-red' : 'text-rb-amber')}>
                                                    {hasDifference ? formatTL(diff!) : '—'}
                                                </td>
                                                <td className="px-4 py-3.5">
                                                    <div className="flex flex-col items-start gap-1">
                                                        <Badge variant={isOpen ? 'success' : 'neutral'}>
                                                            {isOpen ? 'Açık' : s.closedBySystem ? 'Sistem kapattı' : 'Kapalı'}
                                                        </Badge>
                                                        {requiresCount(s) && <Badge variant="warning">Sayım bekliyor</Badge>}
                                                        {s.openingDifference !== 0 && (
                                                            <Badge variant={reviewBadge(s.openingDifferenceReviewStatus)}>Açılış {reviewText(s.openingDifferenceReviewStatus)}</Badge>
                                                        )}
                                                        {hasDifference && !isOpen && (
                                                            <Badge variant={reviewBadge(s.closingDifferenceReviewStatus)}>Kapanış {reviewText(s.closingDifferenceReviewStatus)}</Badge>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-2.5 text-right">
                                                    <div className="flex flex-col items-end gap-0.5">
                                                        {openingPending && (
                                                            <div className="flex gap-2">
                                                                <Button variant="link" className="min-h-8" onClick={() => { setReviewTarget({ shift: s, type: 'opening', action: 'approve' }); setRejectNote(''); }}>Açılışı onayla</Button>
                                                                <Button variant="link" className="min-h-8 text-rb-red" onClick={() => { setReviewTarget({ shift: s, type: 'opening', action: 'reject' }); setRejectNote(''); }}>Reddet</Button>
                                                            </div>
                                                        )}
                                                        {closingPending && (
                                                            <div className="flex gap-2">
                                                                <Button variant="link" className="min-h-8" onClick={() => { setReviewTarget({ shift: s, type: 'closing', action: 'approve' }); setRejectNote(''); }}>Kapanışı onayla</Button>
                                                                <Button variant="link" className="min-h-8 text-rb-red" onClick={() => { setReviewTarget({ shift: s, type: 'closing', action: 'reject' }); setRejectNote(''); }}>Reddet</Button>
                                                            </div>
                                                        )}
                                                        {isOpen && <Button variant="link" className="min-h-8" onClick={() => setCloseTarget({ id: s.id, cashRegisterName: s.cashRegisterName })}>Gün kapat</Button>}
                                                        {requiresCount(s) && <Button variant="link" className="min-h-8" onClick={() => setLateCountTarget(s)}>Gün kapat</Button>}
                                                        <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => setDetailTarget({ id: s.id, cashRegisterName: s.cashRegisterName })}>Detay</Button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </QueryState>
                <p className="border-t border-border px-5 py-2.5 text-xs text-muted-foreground">Raporlar › Kasa &amp; Vardiya yalnızca okur; onay ve sayım işleri bu sayfada.</p>
            </Card>

            <AlertDialog open={reviewTarget !== null} onOpenChange={open => !open && !submitting && setReviewTarget(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {reviewTarget?.action === 'approve'
                                ? (reviewTarget.type === 'opening' ? 'Açılış farkını onayla' : 'Kapanış farkını onayla')
                                : (reviewTarget?.type === 'opening' ? 'Açılış farkını reddet' : 'Kapanış farkını reddet')}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {reviewTarget && (
                                <>
                                    {reviewTarget.shift.cashRegisterName} kasasında {formatTL((reviewTarget.type === 'opening' ? reviewTarget.shift.openingDifference : reviewTarget.shift.difference) ?? 0)} tutarında {reviewTarget.type === 'opening' ? 'açılış' : 'kapanış'} farkı var; kasa bakiyesi sayım anında sayılan nakde eşitlendi.{' '}
                                    {reviewTarget.action === 'approve'
                                        ? 'Onaylarsanız fark kabul edilmiş olarak kaydedilir.'
                                        : 'Reddederseniz fark kabul edilmemiş olarak işaretlenir (örn. kasiyerden tahsil edilecek). Kasa bakiyesi değişmez.'}
                                </>
                            )}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    {reviewTarget?.action === 'reject' && (
                        <Field label="Not (isteğe bağlı)">
                            <Textarea
                                value={rejectNote}
                                onChange={e => setRejectNote(e.target.value)}
                                placeholder="Örn: Kasiyerle konuşuldu, yanlış saymış."
                                rows={3}
                                className="resize-none"
                            />
                        </Field>
                    )}
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={submitting}>İptal</AlertDialogCancel>
                        <Button onClick={handleConfirmReview} loading={submitting} variant={reviewTarget?.action === 'reject' ? 'danger' : 'primary'}>
                            {reviewTarget?.action === 'approve' ? 'Onayla' : 'Reddet'}
                        </Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <AlertDialog open={closeWithoutCountTarget !== null} onOpenChange={open => !open && !submitting && setCloseWithoutCountTarget(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Sayımsız kapat</AlertDialogTitle>
                        <AlertDialogDescription>
                            {closeWithoutCountTarget?.cashRegisterName} kasasındaki vardiya sayım yapılmadan kapanır ve "Sayım bekliyor" olarak işaretlenir. Sayımı sonradan buradan girebilir ya da sıradaki kişinin açılışta saymasını bekleyebilirsin.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <UnsettledCourierCashWarning couriers={withoutCountCouriers} className="" />
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={submitting}>İptal</AlertDialogCancel>
                        <Button variant="primary" onClick={handleCloseWithoutCount} loading={submitting}>Sayımsız kapat</Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {startTarget && <StartShiftModal candidate={startTarget} onClose={() => setStartTarget(null)} onStarted={() => { setStartTarget(null); refreshAll(); }} />}
            {closeTarget && <CloseShiftModal shift={closeTarget} onClose={() => setCloseTarget(null)} onClosed={() => { setCloseTarget(null); refreshAll(); }} />}
            {lateCountTarget && <LateCountModal shift={lateCountTarget} onClose={() => setLateCountTarget(null)} onCounted={() => { setLateCountTarget(null); refreshAll(); }} />}
            {detailTarget && <ShiftDetailModal shift={detailTarget} onClose={() => setDetailTarget(null)} />}
        </div>
    );
}

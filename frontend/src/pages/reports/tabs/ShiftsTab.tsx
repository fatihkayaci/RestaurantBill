import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { userService } from '@/features/users/api/userService';
import type { Shift } from '@/features/cashier/types';
import type { ShiftReport } from '@/features/reports/types';
import { cn } from '@/lib/utils';
import { formatAmount, formatDateTime, formatTL } from '@/lib/format';
import { StatCard } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ReportSection } from '../components/ReportSection';
import { DataTable, DataTableCell, DataTableEmptyRow, DataTableHead, DataTableHeader, DataTableRow } from '@/components/ui/data-table';

interface Props {
    data: ShiftReport;
    role: 'admin' | 'owner';
    showBranchSummary: boolean;
}

const REVIEW_PENDING = 1;
const REVIEW_REJECTED = 3;
const COUNT_NOT_COUNTED = 2;


// Salt okunur rapor. Onay, sayım ve kapatma işleri Vardiyalar sayfasında.
export default function ShiftsTab({ data, role, showBranchSummary }: Props) {
    const [userNames, setUserNames] = useState<Record<string, string>>({});
    const [onlyPending, setOnlyPending] = useState(false);

    useEffect(() => {
        // getUsersByRestaurantId giriş yapan kullanıcıyı hariç tutuyor; vardiyayı kendisi açıp
        // kapatmış olabileceğinden ayrıca ekleniyor.
        Promise.all([userService.getUsersByRestaurantId(), userService.getCurrentUser()])
            .then(([users, currentUser]) => {
                const entries = users.map(u => [u.id, u.fullName] as const);
                entries.push([currentUser.id, currentUser.fullName]);
                setUserNames(Object.fromEntries(entries));
            })
            .catch(console.error);
    }, []);

    const requiresOpeningReview = (s: Shift) => s.openingDifference !== 0 && s.openingDifferenceReviewStatus === REVIEW_PENDING;
    const requiresClosingReview = (s: Shift) => s.status === 2 && !!s.difference && s.difference !== 0 && s.closingDifferenceReviewStatus === REVIEW_PENDING;
    const requiresCount = (s: Shift) => s.status === 2 && s.countStatus === COUNT_NOT_COUNTED;
    const needsAttention = (s: Shift) => requiresOpeningReview(s) || requiresClosingReview(s) || requiresCount(s);

    const filtered = data.shifts.filter(s => !onlyPending || needsAttention(s));
    const diffTone = (value: number) => value === 0 ? 'text-muted-foreground' : value < 0 ? 'text-rb-red' : 'text-rb-amber';
    const reviewBadge = (status: number | null | undefined) =>
        status === REVIEW_PENDING ? 'warning' : status === REVIEW_REJECTED ? 'danger' : 'neutral';
    const reviewText = (status: number | null | undefined) =>
        status === REVIEW_PENDING ? 'onayı bekliyor' : status === REVIEW_REJECTED ? 'reddedildi' : 'onaylandı';

    return (
        <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard
                    label="Toplam fark"
                    value={<span className={data.totalDifference === 0 ? undefined : diffTone(data.totalDifference)}>{formatTL(data.totalDifference)}</span>}
                    hint={data.totalDifference < 0 ? 'Kasa eksik' : data.totalDifference > 0 ? 'Kasa fazla' : undefined}
                />
                <StatCard label="Sayım bekleyen" value={data.uncountedCount} />
                <StatCard label="Sistem kapattı" value={data.autoClosedCount} />
                <StatCard label="Onay bekleyen" value={data.pendingReviewCount} />
            </div>

            {showBranchSummary ? (
                <ReportSection title="Şube özeti" flush>
                    <DataTable className="min-w-[640px]">
                        <DataTableHeader>
                            <DataTableHead>Şube</DataTableHead>
                            <DataTableHead>Vardiya sayısı</DataTableHead>
                            <DataTableHead>Toplam fark</DataTableHead>
                            <DataTableHead>Sayım bekleyen</DataTableHead>
                            <DataTableHead>Sistem kapattı</DataTableHead>
                        </DataTableHeader>
                        <tbody>
                            {data.branchSummaries.length === 0 ? (
                                <DataTableEmptyRow colSpan={5}>Bu aralıkta vardiya yok.</DataTableEmptyRow>
                            ) : data.branchSummaries.map(row => (
                                <DataTableRow key={row.branchId}>
                                    <DataTableCell className="font-medium whitespace-nowrap text-foreground">{row.branchName}</DataTableCell>
                                    <DataTableCell className="text-foreground">{row.shiftCount}</DataTableCell>
                                    <DataTableCell className={cn('whitespace-nowrap', diffTone(row.totalDifference))}>{formatTL(row.totalDifference)}</DataTableCell>
                                    <DataTableCell className="text-foreground">{row.uncountedCount}</DataTableCell>
                                    <DataTableCell className="text-foreground">{row.autoClosedCount}</DataTableCell>
                                </DataTableRow>
                            ))}
                        </tbody>
                    </DataTable>
                </ReportSection>
            ) : (
                <>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <label className="flex min-h-9 cursor-pointer items-center gap-2 text-body text-foreground select-none">
                            <input type="checkbox" checked={onlyPending} onChange={e => setOnlyPending(e.target.checked)} className="size-4 rounded border-border accent-rb-gold" />
                            Sadece inceleme bekleyenler
                        </label>
                        {role === 'admin' && (
                            <Link to="/admin/shifts" className="inline-flex items-center gap-1 rounded-sm text-body font-semibold text-rb-gold outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">
                                Onay ve sayım için Vardiyalar sayfası <ArrowRight className="size-4" aria-hidden="true" />
                            </Link>
                        )}
                    </div>

                    <ReportSection title="Vardiyalar" flush>
                        <DataTable className="min-w-[720px]">
                            <DataTableHeader>
                                <DataTableHead>Kasa</DataTableHead>
                                <DataTableHead>Açan / Kapatan</DataTableHead>
                                <DataTableHead>Açıldı / Kapandı</DataTableHead>
                                <DataTableHead className="text-right">Beklenen</DataTableHead>
                                <DataTableHead className="text-right">Sayılan</DataTableHead>
                                <DataTableHead className="text-right">Fark</DataTableHead>
                                <DataTableHead>Durum</DataTableHead>
                            </DataTableHeader>
                            <tbody>
                                {filtered.length === 0 ? (
                                    <DataTableEmptyRow colSpan={7}>{onlyPending ? 'İnceleme bekleyen vardiya yok.' : 'Bu aralıkta vardiya yok.'}</DataTableEmptyRow>
                                ) : (
                                    filtered.map(s => {
                                        const isOpen = s.status === 1;
                                        const expected = isOpen ? s.expectedOpeningBalance : s.expectedClosingBalance;
                                        const counted = isOpen ? s.openingBalance : s.countedClosingBalance;
                                        const diff = isOpen ? s.openingDifference : s.difference;
                                        const hasDifference = diff !== null && diff !== undefined && diff !== 0;
                                        return (
                                            <DataTableRow key={s.id} className="align-top">
                                                <DataTableCell className="font-medium whitespace-nowrap text-foreground">{s.cashRegisterName}</DataTableCell>
                                                <DataTableCell className="whitespace-nowrap text-muted-foreground">
                                                    {s.openedByUserName || userNames[s.openedByUserId] || '—'}
                                                    {s.closedByUserId && (<><br /><span className="text-label">→ {userNames[s.closedByUserId] ?? '—'}</span></>)}
                                                    {!s.closedByUserId && s.closedBySystem && (<><br /><span className="text-label">→ Sistem</span></>)}
                                                </DataTableCell>
                                                <DataTableCell className="whitespace-nowrap text-muted-foreground">
                                                    {formatDateTime(s.openedAt)}
                                                    {s.closedAt && (<><br /><span className="text-label">→ {formatDateTime(s.closedAt)}</span></>)}
                                                </DataTableCell>
                                                <DataTableCell className="text-right whitespace-nowrap text-foreground">
                                                    {formatAmount(expected)} ₺
                                                    <br />
                                                    <span className="text-xs text-muted-foreground">{isOpen ? 'açılış' : 'kapanış'}</span>
                                                </DataTableCell>
                                                <DataTableCell className="text-right whitespace-nowrap text-foreground">
                                                    {counted != null ? `${formatAmount(counted)} ₺` : '—'}
                                                </DataTableCell>
                                                <DataTableCell className={cn('text-right whitespace-nowrap', hasDifference ? diffTone(diff!) : 'text-muted-foreground')}>
                                                    {hasDifference ? `${formatAmount(diff!)} ₺` : '—'}
                                                </DataTableCell>
                                                <DataTableCell>
                                                    <div className="flex flex-col items-start gap-1">
                                                        <Badge variant={isOpen ? 'success' : 'neutral'}>
                                                            {isOpen ? 'Açık' : s.closedBySystem ? 'Sistem kapattı' : 'Kapalı'}
                                                        </Badge>
                                                        {requiresCount(s) && <Badge variant="warning">Sayım bekliyor</Badge>}
                                                        {s.openingDifference !== 0 && (
                                                            <Badge variant={reviewBadge(s.openingDifferenceReviewStatus)}>
                                                                Açılış {reviewText(s.openingDifferenceReviewStatus)}
                                                            </Badge>
                                                        )}
                                                        {hasDifference && !isOpen && (
                                                            <Badge variant={reviewBadge(s.closingDifferenceReviewStatus)}>
                                                                Kapanış {reviewText(s.closingDifferenceReviewStatus)}
                                                            </Badge>
                                                        )}
                                                    </div>
                                                </DataTableCell>
                                            </DataTableRow>
                                        );
                                    })
                                )}
                            </tbody>
                        </DataTable>
                    </ReportSection>
                </>
            )}
        </div>
    );
}

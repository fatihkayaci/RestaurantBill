import { TrendingDown, FileText } from 'lucide-react';
import { RbPercent } from '@/components/icons';
import type { DiscountReport } from '@/features/reports/types';
import { formatCurrency, formatDateTime } from '@/lib/format';
import { StatCard } from '@/components/ui/card';
import { ReportSection } from '../components/ReportSection';
import { DataTable, DataTableCell, DataTableEmptyRow, DataTableHead, DataTableHeader, DataTableRow } from '@/components/ui/data-table';

interface Props {
    data: DiscountReport;
}

export default function DiscountsTab({ data }: Props) {
    const maxBucket = Math.max(1, ...data.percentDistribution.map(b => b.count));

    return (
        <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <StatCard
                    label="Toplam indirim"
                    value={formatCurrency(data.totalDiscountAmount, 2)}
                    hint={`${data.discountedPaymentCount} işlemde uygulandı`}
                    icon={TrendingDown}
                    tone="danger"
                />
                <StatCard
                    label="Ciroya oranı"
                    value={`%${data.discountToRevenuePercent}`}
                    hint={`Brüt ciro ${formatCurrency(data.grossRevenue)}`}
                    icon={RbPercent}
                    tone="warning"
                />
                <StatCard
                    label="Not doldurulma oranı"
                    value={`%${data.noteFilledPercent}`}
                    hint="İndirimli işlemlerde açıklama girilme oranı"
                    icon={FileText}
                />
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
                <ReportSection title="Çalışan bazlı indirim" flush>
                    <DataTable>
                        <DataTableHeader>
                            <DataTableHead>Çalışan</DataTableHead>
                            <DataTableHead className="text-right">Adet</DataTableHead>
                            <DataTableHead className="text-right">Toplam</DataTableHead>
                        </DataTableHeader>
                        <tbody>
                            {data.userBreakdown.length === 0 ? (
                                <DataTableEmptyRow colSpan={3}>Bu aralıkta indirim yok.</DataTableEmptyRow>
                            ) : data.userBreakdown.map(u => (
                                <DataTableRow key={u.userId}>
                                    <DataTableCell className="font-medium whitespace-nowrap text-foreground">{u.userName}</DataTableCell>
                                    <DataTableCell className="text-right text-foreground">{u.count}</DataTableCell>
                                    <DataTableCell className="text-right whitespace-nowrap text-foreground">{formatCurrency(u.totalAmount, 2)}</DataTableCell>
                                </DataTableRow>
                            ))}
                        </tbody>
                    </DataTable>
                </ReportSection>

                <ReportSection title="İndirim oranı dağılımı">
                    <div className="space-y-3">
                        {data.percentDistribution.map(b => (
                            <div key={b.label} className="flex items-center gap-3">
                                <span className="w-16 shrink-0 text-label text-muted-foreground">%{b.label}</span>
                                <div className="h-3 flex-1 overflow-hidden rounded-full bg-muted">
                                    <div
                                        className={b.label === '50-100' ? 'h-full bg-rb-red' : 'h-full bg-rb-amber'}
                                        style={{ width: `${(b.count / maxBucket) * 100}%` }}
                                    />
                                </div>
                                <span className="w-10 shrink-0 text-right text-label text-foreground tabular-nums">{b.count}</span>
                            </div>
                        ))}
                    </div>
                    <p className="mt-4 text-label text-muted-foreground">Yüksek oranlı (%50+) indirimler suistimal açısından incelenmeli.</p>
                </ReportSection>
            </div>

            <ReportSection title={`İptal edilen siparişler (${data.cancelledOrders.length})`} flush>
                <DataTable>
                    <DataTableHeader>
                        <DataTableHead>Masa</DataTableHead>
                        <DataTableHead>İptal eden</DataTableHead>
                        <DataTableHead>Ne zaman</DataTableHead>
                        <DataTableHead className="text-right">Tutar</DataTableHead>
                    </DataTableHeader>
                    <tbody>
                        {data.cancelledOrders.length === 0 ? (
                            <DataTableEmptyRow colSpan={4}>Bu aralıkta iptal edilen sipariş yok.</DataTableEmptyRow>
                        ) : data.cancelledOrders.map(o => (
                            <DataTableRow key={o.orderId}>
                                <DataTableCell className="font-medium whitespace-nowrap text-foreground">{o.tableName}</DataTableCell>
                                <DataTableCell className="whitespace-nowrap text-muted-foreground">{o.actorName}</DataTableCell>
                                <DataTableCell className="whitespace-nowrap text-muted-foreground">{formatDateTime(o.cancelledAt)}</DataTableCell>
                                <DataTableCell className="text-right whitespace-nowrap text-foreground">{formatCurrency(o.amount, 2)}</DataTableCell>
                            </DataTableRow>
                        ))}
                    </tbody>
                </DataTable>
            </ReportSection>
        </div>
    );
}

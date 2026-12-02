import { Percent, TrendingDown, FileText } from 'lucide-react';
import type { DiscountReport } from '@/features/reports/types';
import { formatCurrency, formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { StatCard } from '@/components/ui/card';
import { EmptyRow, ReportSection, tdClass, thClass, trClass } from '../components/ReportSection';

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
                    icon={Percent}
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
                    <div className="overflow-x-auto">
                        <table className="w-full text-body tabular-nums">
                            <thead>
                                <tr className="border-b border-border">
                                    <th className={thClass}>Çalışan</th>
                                    <th className={cn(thClass, 'text-right')}>Adet</th>
                                    <th className={cn(thClass, 'text-right')}>Toplam</th>
                                </tr>
                            </thead>
                            <tbody>
                                {data.userBreakdown.length === 0 ? (
                                    <EmptyRow colSpan={3}>Bu aralıkta indirim yok.</EmptyRow>
                                ) : data.userBreakdown.map(u => (
                                    <tr key={u.userId} className={trClass}>
                                        <td className={cn(tdClass, 'font-medium whitespace-nowrap text-foreground')}>{u.userName}</td>
                                        <td className={cn(tdClass, 'text-right text-foreground')}>{u.count}</td>
                                        <td className={cn(tdClass, 'text-right whitespace-nowrap text-foreground')}>{formatCurrency(u.totalAmount, 2)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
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
                <div className="overflow-x-auto">
                    <table className="w-full text-body tabular-nums">
                        <thead>
                            <tr className="border-b border-border">
                                <th className={thClass}>Masa</th>
                                <th className={thClass}>İptal eden</th>
                                <th className={thClass}>Ne zaman</th>
                                <th className={cn(thClass, 'text-right')}>Tutar</th>
                            </tr>
                        </thead>
                        <tbody>
                            {data.cancelledOrders.length === 0 ? (
                                <EmptyRow colSpan={4}>Bu aralıkta iptal edilen sipariş yok.</EmptyRow>
                            ) : data.cancelledOrders.map(o => (
                                <tr key={o.orderId} className={trClass}>
                                    <td className={cn(tdClass, 'font-medium whitespace-nowrap text-foreground')}>{o.tableName}</td>
                                    <td className={cn(tdClass, 'whitespace-nowrap text-muted-foreground')}>{o.actorName}</td>
                                    <td className={cn(tdClass, 'whitespace-nowrap text-muted-foreground')}>{formatDateTime(o.cancelledAt)}</td>
                                    <td className={cn(tdClass, 'text-right whitespace-nowrap text-foreground')}>{formatCurrency(o.amount, 2)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </ReportSection>
        </div>
    );
}

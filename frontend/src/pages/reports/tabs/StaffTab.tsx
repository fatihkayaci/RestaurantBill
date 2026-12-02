import type { StaffReport } from '@/features/reports/types';
import { formatCurrency } from '@/lib/format';
import { cn } from '@/lib/utils';
import { EmptyRow, ReportSection, tdClass, thClass, trClass } from '../components/ReportSection';

interface Props {
    data: StaffReport;
}

const METHOD_LABELS: Record<number, string> = { 1: 'Kart', 2: 'Nakit', 3: 'QR', 4: 'IBAN' };

export default function StaffTab({ data }: Props) {
    return (
        <div className="space-y-4">
            <ReportSection title="Garson bazlı" flush>
                <div className="overflow-x-auto">
                    <table className="w-full text-body tabular-nums">
                        <thead>
                            <tr className="border-b border-border">
                                <th className={thClass}>Garson</th>
                                <th className={cn(thClass, 'text-right')}>Sipariş</th>
                                <th className={cn(thClass, 'text-right')}>Ciro</th>
                                <th className={cn(thClass, 'text-right')}>Ort. sepet</th>
                            </tr>
                        </thead>
                        <tbody>
                            {data.waiters.length === 0 ? (
                                <EmptyRow colSpan={4}>Bu aralıkta garson siparişi yok.</EmptyRow>
                            ) : data.waiters.map(w => (
                                <tr key={w.userId} className={trClass}>
                                    <td className={cn(tdClass, 'font-medium whitespace-nowrap text-foreground')}>{w.userName}</td>
                                    <td className={cn(tdClass, 'text-right text-foreground')}>{w.orderCount}</td>
                                    <td className={cn(tdClass, 'text-right whitespace-nowrap text-foreground')}>{formatCurrency(w.revenue)}</td>
                                    <td className={cn(tdClass, 'text-right whitespace-nowrap text-muted-foreground')}>{formatCurrency(w.avgBasket, 2)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </ReportSection>

            <ReportSection title="Kasiyer bazlı" flush>
                <div className="overflow-x-auto">
                    <table className="w-full text-body tabular-nums">
                        <thead>
                            <tr className="border-b border-border">
                                <th className={thClass}>Kasiyer</th>
                                <th className={cn(thClass, 'text-right')}>İşlem</th>
                                <th className={cn(thClass, 'text-right')}>Tahsilat</th>
                                <th className={thClass}>Yöntem kırılımı</th>
                            </tr>
                        </thead>
                        <tbody>
                            {data.cashiers.length === 0 ? (
                                <EmptyRow colSpan={4}>Bu aralıkta tahsilat yok.</EmptyRow>
                            ) : data.cashiers.map(c => (
                                <tr key={c.userId} className={trClass}>
                                    <td className={cn(tdClass, 'font-medium whitespace-nowrap text-foreground')}>{c.userName}</td>
                                    <td className={cn(tdClass, 'text-right text-foreground')}>{c.transactionCount}</td>
                                    <td className={cn(tdClass, 'text-right whitespace-nowrap text-foreground')}>{formatCurrency(c.revenue)}</td>
                                    <td className={cn(tdClass, 'text-muted-foreground')}>
                                        {c.paymentMethods.map(m => `${METHOD_LABELS[m.method]} %${m.percent}`).join(' · ')}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </ReportSection>
        </div>
    );
}

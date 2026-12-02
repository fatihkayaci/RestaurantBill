import type { TaxReport } from '@/features/reports/types';
import { formatCurrency } from '@/lib/format';
import { cn } from '@/lib/utils';
import { EmptyRow, ReportSection, tdClass, thClass, trClass } from '../components/ReportSection';

interface Props {
    data: TaxReport;
}

export default function TaxTab({ data }: Props) {
    return (
        <ReportSection title="KDV oranı bazlı döküm" flush>
            <div className="overflow-x-auto">
                <table className="w-full text-body tabular-nums">
                    <thead>
                        <tr className="border-b border-border">
                            <th className={thClass}>KDV oranı</th>
                            <th className={cn(thClass, 'text-right')}>Matrah</th>
                            <th className={cn(thClass, 'text-right')}>KDV</th>
                            <th className={cn(thClass, 'text-right')}>Toplam</th>
                        </tr>
                    </thead>
                    <tbody>
                        {data.rates.length === 0 ? (
                            <EmptyRow colSpan={4}>Bu aralıkta satış yok.</EmptyRow>
                        ) : data.rates.map(r => (
                            <tr key={r.taxRatePercent} className={trClass}>
                                <td className={cn(tdClass, 'font-medium whitespace-nowrap text-foreground')}>%{r.taxRatePercent}</td>
                                <td className={cn(tdClass, 'text-right whitespace-nowrap text-foreground')}>{formatCurrency(r.matrah, 2)}</td>
                                <td className={cn(tdClass, 'text-right whitespace-nowrap text-foreground')}>{formatCurrency(r.tax, 2)}</td>
                                <td className={cn(tdClass, 'text-right font-medium whitespace-nowrap text-foreground')}>{formatCurrency(r.total, 2)}</td>
                            </tr>
                        ))}
                    </tbody>
                    {data.rates.length > 0 && (
                        <tfoot>
                            <tr className="border-t-2 border-border">
                                <td className={cn(tdClass, 'font-semibold text-foreground')}>Toplam</td>
                                <td className={cn(tdClass, 'text-right font-semibold whitespace-nowrap text-foreground')}>{formatCurrency(data.totalMatrah, 2)}</td>
                                <td className={cn(tdClass, 'text-right font-semibold whitespace-nowrap text-foreground')}>{formatCurrency(data.totalTax, 2)}</td>
                                <td className={cn(tdClass, 'text-right font-semibold whitespace-nowrap text-foreground')}>{formatCurrency(data.totalAmount, 2)}</td>
                            </tr>
                        </tfoot>
                    )}
                </table>
            </div>
        </ReportSection>
    );
}

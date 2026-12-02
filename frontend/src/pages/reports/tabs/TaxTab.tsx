import type { TaxReport } from '@/features/reports/types';
import { formatCurrency } from '@/lib/format';
import { ReportSection } from '../components/ReportSection';
import { DataTable, DataTableCell, DataTableEmptyRow, DataTableHead, DataTableHeader, DataTableRow } from '@/components/ui/data-table';

interface Props {
    data: TaxReport;
}

export default function TaxTab({ data }: Props) {
    return (
        <ReportSection title="KDV oranı bazlı döküm" flush>
            <DataTable>
                <DataTableHeader>
                    <DataTableHead>KDV oranı</DataTableHead>
                    <DataTableHead className="text-right">Matrah</DataTableHead>
                    <DataTableHead className="text-right">KDV</DataTableHead>
                    <DataTableHead className="text-right">Toplam</DataTableHead>
                </DataTableHeader>
                <tbody>
                    {data.rates.length === 0 ? (
                        <DataTableEmptyRow colSpan={4}>Bu aralıkta satış yok.</DataTableEmptyRow>
                    ) : data.rates.map(r => (
                        <DataTableRow key={r.taxRatePercent}>
                            <DataTableCell className="font-medium whitespace-nowrap text-foreground">%{r.taxRatePercent}</DataTableCell>
                            <DataTableCell className="text-right whitespace-nowrap text-foreground">{formatCurrency(r.matrah, 2)}</DataTableCell>
                            <DataTableCell className="text-right whitespace-nowrap text-foreground">{formatCurrency(r.tax, 2)}</DataTableCell>
                            <DataTableCell className="text-right font-medium whitespace-nowrap text-foreground">{formatCurrency(r.total, 2)}</DataTableCell>
                        </DataTableRow>
                    ))}
                </tbody>
                {data.rates.length > 0 && (
                    <tfoot>
                        <DataTableRow variant="total">
                            <DataTableCell className="font-semibold text-foreground">Toplam</DataTableCell>
                            <DataTableCell className="text-right font-semibold whitespace-nowrap text-foreground">{formatCurrency(data.totalMatrah, 2)}</DataTableCell>
                            <DataTableCell className="text-right font-semibold whitespace-nowrap text-foreground">{formatCurrency(data.totalTax, 2)}</DataTableCell>
                            <DataTableCell className="text-right font-semibold whitespace-nowrap text-foreground">{formatCurrency(data.totalAmount, 2)}</DataTableCell>
                        </DataTableRow>
                    </tfoot>
                )}
            </DataTable>
        </ReportSection>
    );
}

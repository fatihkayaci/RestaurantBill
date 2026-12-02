import type { StaffReport } from '@/features/reports/types';
import { formatCurrency } from '@/lib/format';
import { ReportSection } from '../components/ReportSection';
import { DataTable, DataTableCell, DataTableEmptyRow, DataTableHead, DataTableHeader, DataTableRow } from '@/components/ui/data-table';

interface Props {
    data: StaffReport;
}

const METHOD_LABELS: Record<number, string> = { 1: 'Kart', 2: 'Nakit', 3: 'QR', 4: 'IBAN' };

export default function StaffTab({ data }: Props) {
    return (
        <div className="space-y-4">
            <ReportSection title="Garson bazlı" flush>
                <DataTable>
                    <DataTableHeader>
                        <DataTableHead>Garson</DataTableHead>
                        <DataTableHead className="text-right">Sipariş</DataTableHead>
                        <DataTableHead className="text-right">Ciro</DataTableHead>
                        <DataTableHead className="text-right">Ort. sepet</DataTableHead>
                    </DataTableHeader>
                    <tbody>
                        {data.waiters.length === 0 ? (
                            <DataTableEmptyRow colSpan={4}>Bu aralıkta garson siparişi yok.</DataTableEmptyRow>
                        ) : data.waiters.map(w => (
                            <DataTableRow key={w.userId}>
                                <DataTableCell className="font-medium whitespace-nowrap text-foreground">{w.userName}</DataTableCell>
                                <DataTableCell className="text-right text-foreground">{w.orderCount}</DataTableCell>
                                <DataTableCell className="text-right whitespace-nowrap text-foreground">{formatCurrency(w.revenue)}</DataTableCell>
                                <DataTableCell className="text-right whitespace-nowrap text-muted-foreground">{formatCurrency(w.avgBasket, 2)}</DataTableCell>
                            </DataTableRow>
                        ))}
                    </tbody>
                </DataTable>
            </ReportSection>

            <ReportSection title="Kasiyer bazlı" flush>
                <DataTable>
                    <DataTableHeader>
                        <DataTableHead>Kasiyer</DataTableHead>
                        <DataTableHead className="text-right">İşlem</DataTableHead>
                        <DataTableHead className="text-right">Tahsilat</DataTableHead>
                        <DataTableHead>Yöntem kırılımı</DataTableHead>
                    </DataTableHeader>
                    <tbody>
                        {data.cashiers.length === 0 ? (
                            <DataTableEmptyRow colSpan={4}>Bu aralıkta tahsilat yok.</DataTableEmptyRow>
                        ) : data.cashiers.map(c => (
                            <DataTableRow key={c.userId}>
                                <DataTableCell className="font-medium whitespace-nowrap text-foreground">{c.userName}</DataTableCell>
                                <DataTableCell className="text-right text-foreground">{c.transactionCount}</DataTableCell>
                                <DataTableCell className="text-right whitespace-nowrap text-foreground">{formatCurrency(c.revenue)}</DataTableCell>
                                <DataTableCell className="text-muted-foreground">
                                    {c.paymentMethods.map(m => `${METHOD_LABELS[m.method]} %${m.percent}`).join(' · ')}
                                </DataTableCell>
                            </DataTableRow>
                        ))}
                    </tbody>
                </DataTable>
            </ReportSection>
        </div>
    );
}

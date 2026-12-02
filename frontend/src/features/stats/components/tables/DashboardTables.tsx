import { Link } from 'react-router-dom';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import type { DashboardStats } from '../../types';
import { CARD_META } from '../../dashboardCards';
import { useLiveTables } from './useLiveTables';
import { SummaryBar } from './DashboardTablesShared';
import DashboardTableGrid from './DashboardTableGrid';

// Deneme sırasında seçilen tasarım burada saklanıyordu; tek tasarım kaldı, eski anahtar bir kez temizlenir.
try { localStorage.removeItem('rb:dashboard-tables-variant'); } catch { /* gizli pencere / kapalı depolama */ }

// "Masa durumu" kartı. Eski "Şu an" ve "Geciken siparişler" kartlarının bilgisi burada: özet şeridi + masalar.
export default function DashboardTables({ stats, onRefresh }: { stats: DashboardStats; onRefresh: () => void }) {
    const { regions, summary, now } = useLiveTables(stats, onRefresh);

    return (
        <Card padding="md" className="gap-3.5 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <h2 className="text-body font-semibold text-foreground">{CARD_META.tables.title}</h2>
                    <Badge variant="success"><span aria-hidden="true">●</span> Canlı</Badge>
                </div>
                <Link to="/admin/tables" className="rounded-sm text-label font-semibold text-rb-gold outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">Masalara git</Link>
            </div>

            <SummaryBar summary={summary} stats={stats} now={now} />

            {regions.length === 0 ? (
                <p className="py-6 text-center text-body text-muted-foreground">
                    Henüz masa yok. <Link to="/admin/tables" className="ml-1 rounded-sm font-semibold text-rb-gold outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">Masa ekle</Link>
                </p>
            ) : (
                <DashboardTableGrid regions={regions} now={now} />
            )}
        </Card>
    );
}

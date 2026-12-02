import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { formatCurrency } from '@/lib/format';
import type { LiveRegion } from './liveTables';
import { ItemProgress, OverdueStrip, StatusLabel, TableFlags } from './DashboardTablesShared';
import { tableHref, tableLine, tableTone } from './tableUi';

// "Zengin kartlar": bölge bölge, her masa kendi kartında her şeyi söyler:
// durum + süre + tutar, kırmızı gecikme şeridi, "x/y servis edildi" ilerlemesi, hazır / hesap / QR etiketleri.
// Sütun sayısı alan genişliğine göre: kart en az 10rem (160 px); telefonda tek, geniş ekranda altı-yedi sütun.
export default function DashboardTableGrid({ regions, now }: { regions: LiveRegion[]; now: number }) {
    return (
        <div className="flex flex-col gap-5">
            {regions.map(region => (
                <section key={region.id} aria-label={region.name} className="flex flex-col gap-2">
                    <h3 className="text-label font-semibold text-foreground">
                        {region.name}
                        <span className="ml-2 font-normal tabular-nums text-muted-foreground">
                            {region.tables.filter(t => t.kind === 'busy').length}/{region.tables.length} dolu
                        </span>
                    </h3>
                    <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,10rem),1fr))] gap-2">
                        {region.tables.map(t => (
                            <Link
                                key={t.id}
                                to={tableHref(t.id)}
                                className={cn('flex min-h-24 min-w-0 flex-col gap-1.5 rounded-xl border p-2.5 transition-colors outline-none hover:border-rb-gold focus-visible:ring-3 focus-visible:ring-ring/50', tableTone(t), t.qrRequest && 'table-alert-glow')}
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <span className="min-w-0 truncate text-body font-bold text-foreground">{t.name}</span>
                                    <StatusLabel table={t} className="shrink-0 pt-0.5" />
                                </div>
                                <p className={cn('truncate text-label tabular-nums', t.kind === 'busy' ? 'font-semibold text-foreground' : 'text-muted-foreground')}>
                                    {tableLine(t, now)}
                                </p>
                                {t.kind === 'busy' && t.paid > 0 && (
                                    <p className="-mt-1 truncate text-xs tabular-nums text-muted-foreground">
                                        Ödenen {formatCurrency(t.paid)} · kalan {formatCurrency(t.remaining)}
                                    </p>
                                )}
                                <OverdueStrip table={t} />
                                {t.kind === 'busy' && <ItemProgress counts={t.counts} />}
                                <TableFlags table={t} now={now} />
                                {t.kind === 'busy' && t.nextReservationTime && (
                                    <p className="truncate text-xs text-rb-info">Sonraki rezervasyon {t.nextReservationTime}</p>
                                )}
                            </Link>
                        ))}
                    </div>
                </section>
            ))}
        </div>
    );
}

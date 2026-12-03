// Otomatik üretildi (scripts/build-icons.mjs) — elle düzenleme; değişiklik için betiği yeniden çalıştır.
// Kaynak: income.svg
import { createRbIcon } from '../createRbIcon';

/** Gelir (Raporlar & finans). Lucide karşılığı: TrendingUp, ArrowUpCircle. Not: ortak gövde: para dairesi + ok */
export const RbIncome = createRbIcon('RbIncome', 'income', (
    <>
        <g className="icon-fill" stroke="none" style={{ fill: 'var(--icon-fill, #C8A96E)', fillOpacity: 'var(--icon-fill-opacity, 0.3)' }}>
            <circle cx="12" cy="12" r="8.5" />
        </g>
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 16V8M8.5 11.5L12 8l3.5 3.5" />
    </>
));

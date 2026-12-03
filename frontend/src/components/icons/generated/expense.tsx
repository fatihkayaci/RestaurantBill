// Otomatik üretildi (scripts/build-icons.mjs) — elle düzenleme; değişiklik için betiği yeniden çalıştır.
// Kaynak: expense.svg
import { createRbIcon } from '../createRbIcon';

/** Gider (Raporlar & finans). Lucide karşılığı: TrendingDown, ArrowDownCircle. Not: ortak gövde: para dairesi + ok */
export const RbExpense = createRbIcon('RbExpense', 'expense', (
    <>
        <g className="icon-fill" stroke="none" style={{ fill: 'var(--icon-fill, #C8A96E)', fillOpacity: 'var(--icon-fill-opacity, 0.3)' }}>
            <circle cx="12" cy="12" r="8.5" />
        </g>
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 8v8M8.5 12.5L12 16l3.5-3.5" />
    </>
));

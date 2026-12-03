// Otomatik üretildi (scripts/build-icons.mjs) — elle düzenleme; değişiklik için betiği yeniden çalıştır.
// Kaynak: table.svg
import { createRbIcon } from '../createRbIcon';

/** Masa (Masa & salon). Lucide karşılığı: LayoutGrid, Table2 */
export const RbTable = createRbIcon('RbTable', 'table', (
    <>
        <g className="icon-fill" stroke="none" style={{ fill: 'var(--icon-fill, #C8A96E)', fillOpacity: 'var(--icon-fill-opacity, 0.3)' }}>
            <rect x="3" y="7.5" width="18" height="3" rx="1.5" />
        </g>
        <rect x="3" y="7.5" width="18" height="3" rx="1.5" />
        <path d="M6 10.5V20M18 10.5V20M6 15.5h12" />
        <path d="M9.5 7.5a2.5 2.5 0 0 1 5 0M12 4.5v.5" />
    </>
));

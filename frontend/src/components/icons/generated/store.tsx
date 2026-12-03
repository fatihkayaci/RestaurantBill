// Otomatik üretildi (scripts/build-icons.mjs) — elle düzenleme; değişiklik için betiği yeniden çalıştır.
// Kaynak: store.svg
import { createRbIcon } from '../createRbIcon';

/** Şube / restoran (Masa & salon). Lucide karşılığı: Store, Building2. Not: Building2 de buna bağlanır */
export const RbStore = createRbIcon('RbStore', 'store', (
    <>
        <g className="icon-fill" stroke="none" style={{ fill: 'var(--icon-fill, #C8A96E)', fillOpacity: 'var(--icon-fill-opacity, 0.3)' }}>
            <path d="M4 5h16l1 4.5H3z" />
        </g>
        <path d="M4 5h16l1 4.5H3z" />
        <path d="M8 5l-.8 4.5M12 5v4.5M16 5l.8 4.5" />
        <path d="M4.5 9.5V19a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1V9.5" />
        <path d="M10 20v-5h4v5" />
    </>
));

// Otomatik üretildi (scripts/build-icons.mjs) — elle düzenleme; değişiklik için betiği yeniden çalıştır.
// Kaynak: set-menu.svg
import { createRbIcon } from '../createRbIcon';

/** Set menü (Menü). Lucide karşılığı: Layers. Not: set menü bağlamındaki Layers */
export const RbSetMenu = createRbIcon('RbSetMenu', 'set-menu', (
    <>
        <g className="icon-fill" stroke="none" style={{ fill: 'var(--icon-fill, #C8A96E)', fillOpacity: 'var(--icon-fill-opacity, 0.3)' }}>
            <path d="M12 6H5.5A2.5 2.5 0 0 0 3 8.5v7A2.5 2.5 0 0 0 5.5 18H12z" />
        </g>
        <rect x="3" y="6" width="18" height="12" rx="2.5" />
        <path d="M12 6v12M12 12h9" />
        <circle cx="7.5" cy="12" r="2" />
    </>
));

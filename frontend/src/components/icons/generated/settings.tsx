// Otomatik üretildi (scripts/build-icons.mjs) — elle düzenleme; değişiklik için betiği yeniden çalıştır.
// Kaynak: settings.svg
import { createRbIcon } from '../createRbIcon';

/** Ayarlar (Genel işlemler). Lucide karşılığı: Settings */
export const RbSettings = createRbIcon('RbSettings', 'settings', (
    <>
        <g className="icon-fill" stroke="none" style={{ fill: 'var(--icon-fill, #C8A96E)', fillOpacity: 'var(--icon-fill-opacity, 0.3)' }}>
            <circle cx="12" cy="12" r="6.5" />
        </g>
        <circle cx="12" cy="12" r="6.5" />
        <circle cx="12" cy="12" r="2.5" />
        <path d="M18.5 12L20.9 12M16.6 16.6L18.29 18.29M12 18.5L12 20.9M7.4 16.6L5.71 18.29M5.5 12L3.1 12M7.4 7.4L5.71 5.71M12 5.5L12 3.1M16.6 7.4L18.29 5.71" />
    </>
));

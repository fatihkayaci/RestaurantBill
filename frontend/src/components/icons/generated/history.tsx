// Otomatik üretildi (scripts/build-icons.mjs) — elle düzenleme; değişiklik için betiği yeniden çalıştır.
// Kaynak: history.svg
import { createRbIcon } from '../createRbIcon';

/** Geçmiş / denetim (Rezervasyon & takvim). Lucide karşılığı: History */
export const RbHistory = createRbIcon('RbHistory', 'history', (
    <>
        <g className="icon-fill" stroke="none" style={{ fill: 'var(--icon-fill, #C8A96E)', fillOpacity: 'var(--icon-fill-opacity, 0.3)' }}>
            <circle cx="12" cy="12" r="8" />
        </g>
        <path d="M4 12a8 8 0 1 0 2.3-5.6L4 8.7" />
        <path d="M4 4.5v4.2h4.2" />
        <path d="M12 8v4l3 2" />
    </>
));

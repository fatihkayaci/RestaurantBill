// Otomatik üretildi (scripts/build-icons.mjs) — elle düzenleme; değişiklik için betiği yeniden çalıştır.
// Kaynak: clock.svg
import { createRbIcon } from '../createRbIcon';

/** Saat / süre (Rezervasyon & takvim). Lucide karşılığı: Clock */
export const RbClock = createRbIcon('RbClock', 'clock', (
    <>
        <g className="icon-fill" stroke="none" style={{ fill: 'var(--icon-fill, #C8A96E)', fillOpacity: 'var(--icon-fill-opacity, 0.3)' }}>
            <circle cx="12" cy="12" r="8.5" />
        </g>
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 7.5V12l3 2" />
    </>
));

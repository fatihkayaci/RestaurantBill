// Otomatik üretildi (scripts/build-icons.mjs) — elle düzenleme; değişiklik için betiği yeniden çalıştır.
// Kaynak: alarm-clock.svg
import { createRbIcon } from '../createRbIcon';

/** Hatırlatma (Rezervasyon & takvim). Lucide karşılığı: AlarmClock */
export const RbAlarmClock = createRbIcon('RbAlarmClock', 'alarm-clock', (
    <>
        <g className="icon-fill" stroke="none" style={{ fill: 'var(--icon-fill, #C8A96E)', fillOpacity: 'var(--icon-fill-opacity, 0.3)' }}>
            <circle cx="12" cy="13" r="7" />
        </g>
        <circle cx="12" cy="13" r="7" />
        <path d="M12 9.5V13l2.5 1.5" />
        <path d="M4 6.5L6.5 4M20 6.5L17.5 4M7 19l-1.5 1.5M17 19l1.5 1.5" />
    </>
));

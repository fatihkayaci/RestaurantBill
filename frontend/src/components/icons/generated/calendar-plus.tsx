// Otomatik üretildi (scripts/build-icons.mjs) — elle düzenleme; değişiklik için betiği yeniden çalıştır.
// Kaynak: calendar-plus.svg
import { createRbIcon } from '../createRbIcon';

/** Rezervasyon ekle (Rezervasyon & takvim). Lucide karşılığı: CalendarPlus. Not: ortak gövde + artı */
export const RbCalendarPlus = createRbIcon('RbCalendarPlus', 'calendar-plus', (
    <>
        <g className="icon-fill" stroke="none" style={{ fill: 'var(--icon-fill, #C8A96E)', fillOpacity: 'var(--icon-fill-opacity, 0.3)' }}>
            <path d="M3.5 10V7.5A2.5 2.5 0 0 1 6 5h12a2.5 2.5 0 0 1 2.5 2.5V10z" />
        </g>
        <rect x="3.5" y="5" width="17" height="15" rx="2.5" />
        <path d="M3.5 10h17M8 3v4M16 3v4" />
        <path d="M12 12.5v5M9.5 15h5" />
    </>
));

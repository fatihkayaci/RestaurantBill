// Otomatik üretildi (scripts/build-icons.mjs) — elle düzenleme; değişiklik için betiği yeniden çalıştır.
// Kaynak: calendar-clock.svg
import { createRbIcon } from '../createRbIcon';

/** Saatli rezervasyon (Rezervasyon & takvim). Lucide karşılığı: CalendarClock. Not: ortak gövde, sağ altta saat rozeti */
export const RbCalendarClock = createRbIcon('RbCalendarClock', 'calendar-clock', (
    <>
        <g className="icon-fill" stroke="none" style={{ fill: 'var(--icon-fill, #C8A96E)', fillOpacity: 'var(--icon-fill-opacity, 0.3)' }}>
            <path d="M3.5 10V7.5A2.5 2.5 0 0 1 6 5h12a2.5 2.5 0 0 1 2.5 2.5V10z" />
            <circle cx="17" cy="17" r="4" />
        </g>
        <path d="M20.5 11V7.5A2.5 2.5 0 0 0 18 5H6a2.5 2.5 0 0 0-2.5 2.5v10A2.5 2.5 0 0 0 6 20h5" />
        <path d="M3.5 10h17M8 3v4M16 3v4" />
        <circle cx="17" cy="17" r="4" />
        <path d="M17 15.3V17l1.2 1.2" />
    </>
));

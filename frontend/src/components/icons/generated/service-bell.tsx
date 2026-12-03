// Otomatik üretildi (scripts/build-icons.mjs) — elle düzenleme; değişiklik için betiği yeniden çalıştır.
// Kaynak: service-bell.svg
import { createRbIcon } from '../createRbIcon';

/** Bildirim (servis zili) (Sipariş & mutfak). Lucide karşılığı: BellRing, Bell. Not: Bell için ses çizgileri olmadan da kullanılabilir */
export const RbServiceBell = createRbIcon('RbServiceBell', 'service-bell', (
    <>
        <g className="icon-fill" stroke="none" style={{ fill: 'var(--icon-fill, #C8A96E)', fillOpacity: 'var(--icon-fill-opacity, 0.3)' }}>
            <path d="M4.5 17a7.5 7.5 0 0 1 15 0z" />
        </g>
        <path d="M4.5 17a7.5 7.5 0 0 1 15 0z" />
        <path d="M3 20h18M12 9.5V7M10.5 6.5h3" />
        <path d="M4.5 7.5l1.5 1.5M19.5 7.5L18 9" />
    </>
));

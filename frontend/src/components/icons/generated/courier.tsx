// Otomatik üretildi (scripts/build-icons.mjs) — elle düzenleme; değişiklik için betiği yeniden çalıştır.
// Kaynak: courier.svg
import { createRbIcon } from '../createRbIcon';

/** Kurye (Paket servis). Lucide karşılığı: Bike */
export const RbCourier = createRbIcon('RbCourier', 'courier', (
    <>
        <g className="icon-fill" stroke="none" style={{ fill: 'var(--icon-fill, #C8A96E)', fillOpacity: 'var(--icon-fill-opacity, 0.3)' }}>
            <rect x="3" y="8.5" width="6.5" height="5.5" rx="1" />
        </g>
        <circle cx="6" cy="17" r="2.5" />
        <circle cx="18" cy="17" r="2.5" />
        <path d="M8.5 17h5l3.1-6.8M18 17l-2.2-10.5M14.5 6.5h2.5" />
        <rect x="3" y="8.5" width="6.5" height="5.5" rx="1" />
        <path d="M3 11h6.5" />
    </>
));

// Otomatik üretildi (scripts/build-icons.mjs) — elle düzenleme; değişiklik için betiği yeniden çalıştır.
// Kaynak: truck.svg
import { createRbIcon } from '../createRbIcon';

/** Tedarik / teslimat (Paket servis). Lucide karşılığı: Truck */
export const RbTruck = createRbIcon('RbTruck', 'truck', (
    <>
        <g className="icon-fill" stroke="none" style={{ fill: 'var(--icon-fill, #C8A96E)', fillOpacity: 'var(--icon-fill-opacity, 0.3)' }}>
            <rect x="2.5" y="5.5" width="11" height="10" rx="1.5" />
        </g>
        <rect x="2.5" y="5.5" width="11" height="10" rx="1.5" />
        <path d="M13.5 9h4l3 4v2.5h-7z" />
        <circle cx="7" cy="17.5" r="2" />
        <circle cx="17" cy="17.5" r="2" />
    </>
));

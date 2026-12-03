// Otomatik üretildi (scripts/build-icons.mjs) — elle düzenleme; değişiklik için betiği yeniden çalıştır.
// Kaynak: package.svg
import { createRbIcon } from '../createRbIcon';

/** Paket / koli (Paket servis). Lucide karşılığı: Package */
export const RbPackage = createRbIcon('RbPackage', 'package', (
    <>
        <g className="icon-fill" stroke="none" style={{ fill: 'var(--icon-fill, #C8A96E)', fillOpacity: 'var(--icon-fill-opacity, 0.3)' }}>
            <rect x="3.5" y="8" width="17" height="12" rx="1.5" />
        </g>
        <rect x="3.5" y="8" width="17" height="12" rx="1.5" />
        <path d="M3.5 8l2-4h13l2 4" />
        <path d="M10 4v7l2-1 2 1V4" />
    </>
));

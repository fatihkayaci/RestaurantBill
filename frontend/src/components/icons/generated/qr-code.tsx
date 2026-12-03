// Otomatik üretildi (scripts/build-icons.mjs) — elle düzenleme; değişiklik için betiği yeniden çalıştır.
// Kaynak: qr-code.svg
import { createRbIcon } from '../createRbIcon';

/** QR kod (Ödeme & kasa). Lucide karşılığı: QrCode */
export const RbQrCode = createRbIcon('RbQrCode', 'qr-code', (
    <>
        <g className="icon-fill" stroke="none" style={{ fill: 'var(--icon-fill, #C8A96E)', fillOpacity: 'var(--icon-fill-opacity, 0.3)' }}>
            <rect x="4" y="4" width="6" height="6" rx="1.5" />
            <rect x="14" y="4" width="6" height="6" rx="1.5" />
            <rect x="4" y="14" width="6" height="6" rx="1.5" />
        </g>
        <rect x="4" y="4" width="6" height="6" rx="1.5" />
        <rect x="14" y="4" width="6" height="6" rx="1.5" />
        <rect x="4" y="14" width="6" height="6" rx="1.5" />
        <path d="M14 14h2.5v2.5M20 14v.01M14 20h.01M17.5 20H20v-2.5" />
    </>
));

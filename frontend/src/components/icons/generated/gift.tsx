// Otomatik üretildi (scripts/build-icons.mjs) — elle düzenleme; değişiklik için betiği yeniden çalıştır.
// Kaynak: gift.svg
import { createRbIcon } from '../createRbIcon';

/** Hediye / kampanya (Ödeme & kasa). Lucide karşılığı: Gift */
export const RbGift = createRbIcon('RbGift', 'gift', (
    <>
        <g className="icon-fill" stroke="none" style={{ fill: 'var(--icon-fill, #C8A96E)', fillOpacity: 'var(--icon-fill-opacity, 0.3)' }}>
            <rect x="3" y="7.5" width="18" height="3.5" rx="1" />
        </g>
        <rect x="4" y="11" width="16" height="9.5" rx="1.5" />
        <rect x="3" y="7.5" width="18" height="3.5" rx="1" />
        <path d="M12 7.5v13" />
        <path d="M12 7.5C10.5 4 7 3.5 7 5.5s3 2 5 2zM12 7.5c1.5-3.5 5-4 5-2s-3 2-5 2z" />
    </>
));

// Otomatik üretildi (scripts/build-icons.mjs) — elle düzenleme; değişiklik için betiği yeniden çalıştır.
// Kaynak: banknote.svg
import { createRbIcon } from '../createRbIcon';

/** Nakit (Ödeme & kasa). Lucide karşılığı: Banknote. Not: ₺ işaretli */
export const RbBanknote = createRbIcon('RbBanknote', 'banknote', (
    <>
        <g className="icon-fill" stroke="none" style={{ fill: 'var(--icon-fill, #C8A96E)', fillOpacity: 'var(--icon-fill-opacity, 0.3)' }}>
            <rect x="2.5" y="6" width="19" height="12" rx="2" />
        </g>
        <rect x="2.5" y="6" width="19" height="12" rx="2" />
        <path d="M11 8.5v7a2.5 2.5 0 0 0 2.5-2.5M9 11.6l4-1.6M9 13.8l4-1.6" />
    </>
));

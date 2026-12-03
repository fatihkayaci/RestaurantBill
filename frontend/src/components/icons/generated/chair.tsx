// Otomatik üretildi (scripts/build-icons.mjs) — elle düzenleme; değişiklik için betiği yeniden çalıştır.
// Kaynak: chair.svg
import { createRbIcon } from '../createRbIcon';

/** Sandalye (Masa & salon). Lucide karşılığı: Armchair */
export const RbChair = createRbIcon('RbChair', 'chair', (
    <>
        <g className="icon-fill" stroke="none" style={{ fill: 'var(--icon-fill, #C8A96E)', fillOpacity: 'var(--icon-fill-opacity, 0.3)' }}>
            <rect x="6" y="4" width="12" height="8" rx="2" />
        </g>
        <rect x="6" y="4" width="12" height="8" rx="2" />
        <path d="M4 10.5a1.5 1.5 0 0 1 3 0V14h10v-3.5a1.5 1.5 0 0 1 3 0V16H4z" />
        <path d="M6 16v4M18 16v4" />
    </>
));

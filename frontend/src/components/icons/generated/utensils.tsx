// Otomatik üretildi (scripts/build-icons.mjs) — elle düzenleme; değişiklik için betiği yeniden çalıştır.
// Kaynak: utensils.svg
import { createRbIcon } from '../createRbIcon';

/** Menü / yemekler (Menü). Lucide karşılığı: UtensilsCrossed. Not: tabak + çatal bıçak */
export const RbUtensils = createRbIcon('RbUtensils', 'utensils', (
    <>
        <g className="icon-fill" stroke="none" style={{ fill: 'var(--icon-fill, #C8A96E)', fillOpacity: 'var(--icon-fill-opacity, 0.3)' }}>
            <circle cx="12.6" cy="12" r="3.6" />
        </g>
        <path d="M4 3.5V8a2 2 0 0 0 4 0V3.5M6 3.5v4M6 10v10.5" />
        <path d="M20 20.5V3.5c-1.7 1.2-2.8 3.5-2.8 6.5H20" />
        <circle cx="12.6" cy="12" r="3.6" />
    </>
));

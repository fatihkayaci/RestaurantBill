// Otomatik üretildi (scripts/build-icons.mjs) — elle düzenleme; değişiklik için betiği yeniden çalıştır.
// Kaynak: sliders.svg
import { createRbIcon } from '../createRbIcon';

/** Ayar / filtre (Genel işlemler). Lucide karşılığı: Settings2, SlidersHorizontal. Not: iki ad tek çizim */
export const RbSliders = createRbIcon('RbSliders', 'sliders', (
    <>
        <g className="icon-fill" stroke="none" style={{ fill: 'var(--icon-fill, #C8A96E)', fillOpacity: 'var(--icon-fill-opacity, 0.3)' }}>
            <circle cx="15" cy="7" r="2" />
            <circle cx="9" cy="17" r="2" />
        </g>
        <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
        <circle cx="15" cy="7" r="2" />
        <circle cx="9" cy="17" r="2" />
    </>
));

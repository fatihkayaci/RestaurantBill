// Otomatik üretildi (scripts/build-icons.mjs) — elle düzenleme; değişiklik için betiği yeniden çalıştır.
// Kaynak: plus.svg
import { createRbIcon } from '../createRbIcon';

/** Ekle (Genel işlemler). Lucide karşılığı: Plus. Not: dolgu: arka daire */
export const RbPlus = createRbIcon('RbPlus', 'plus', (
    <>
        <g className="icon-fill" stroke="none" style={{ fill: 'var(--icon-fill, #C8A96E)', fillOpacity: 'var(--icon-fill-opacity, 0.3)' }}>
            <circle cx="12" cy="12" r="8.5" />
        </g>
        <path d="M12 5v14M5 12h14" />
    </>
));

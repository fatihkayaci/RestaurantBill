// Otomatik üretildi (scripts/build-icons.mjs) — elle düzenleme; değişiklik için betiği yeniden çalıştır.
// Kaynak: pencil.svg
import { createRbIcon } from '../createRbIcon';

/** Düzenle (Genel işlemler). Lucide karşılığı: Pencil, SquarePen. Not: iki ad tek çizim */
export const RbPencil = createRbIcon('RbPencil', 'pencil', (
    <>
        <g className="icon-fill" stroke="none" style={{ fill: 'var(--icon-fill, #C8A96E)', fillOpacity: 'var(--icon-fill-opacity, 0.3)' }}>
            <path d="M4.5 19.5l.9-4.1L15.3 5.5a2.1 2.1 0 0 1 3 3L8.6 18.4z" />
        </g>
        <path d="M4.5 19.5l.9-4.1L15.3 5.5a2.1 2.1 0 0 1 3 3L8.6 18.4z" />
        <path d="M13.5 7.3l3 3M13 20h7" />
    </>
));

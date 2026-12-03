// Otomatik üretildi (scripts/build-icons.mjs) — elle düzenleme; değişiklik için betiği yeniden çalıştır.
// Kaynak: order-note.svg
import { createRbIcon } from '../createRbIcon';

/** Sipariş notu (Sipariş & mutfak). Lucide karşılığı: NotebookPen, ScrollText. Not: iki ad tek çizim */
export const RbOrderNote = createRbIcon('RbOrderNote', 'order-note', (
    <>
        <g className="icon-fill" stroke="none" style={{ fill: 'var(--icon-fill, #C8A96E)', fillOpacity: 'var(--icon-fill-opacity, 0.3)' }}>
            <rect x="4.5" y="3.5" width="11" height="17" rx="1.5" />
        </g>
        <rect x="4.5" y="3.5" width="11" height="17" rx="1.5" />
        <path d="M7.5 8h5M7.5 11.5h5M7.5 15h3" />
        <path d="M18.5 7v10.5l-1 2-1-2V7a1 1 0 0 1 2 0z" />
    </>
));

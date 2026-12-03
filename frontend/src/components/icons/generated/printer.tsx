// Otomatik üretildi (scripts/build-icons.mjs) — elle düzenleme; değişiklik için betiği yeniden çalıştır.
// Kaynak: printer.svg
import { createRbIcon } from '../createRbIcon';

/** Yazıcı (Sipariş & mutfak). Lucide karşılığı: Printer */
export const RbPrinter = createRbIcon('RbPrinter', 'printer', (
    <>
        <g className="icon-fill" stroke="none" style={{ fill: 'var(--icon-fill, #C8A96E)', fillOpacity: 'var(--icon-fill-opacity, 0.3)' }}>
            <rect x="3.5" y="8" width="17" height="8.5" rx="2" />
        </g>
        <path d="M7 8V3.5h10V8" />
        <rect x="3.5" y="8" width="17" height="8.5" rx="2" />
        <path d="M7 13.5h10v7H7z" />
        <path d="M17 11h.01" />
    </>
));

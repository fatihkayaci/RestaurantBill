// Otomatik üretildi (scripts/build-icons.mjs) — elle düzenleme; değişiklik için betiği yeniden çalıştır.
// Kaynak: receipt.svg
import { createRbIcon } from '../createRbIcon';

/** Adisyon (Sipariş & mutfak). Lucide karşılığı: Receipt, ReceiptText. Not: iki ad tek çizim */
export const RbReceipt = createRbIcon('RbReceipt', 'receipt', (
    <>
        <g className="icon-fill" stroke="none" style={{ fill: 'var(--icon-fill, #C8A96E)', fillOpacity: 'var(--icon-fill-opacity, 0.3)' }}>
            <path d="M7.5 3h9A1.5 1.5 0 0 1 18 4.5V21l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5-2 1.5V4.5A1.5 1.5 0 0 1 7.5 3z" />
        </g>
        <path d="M7.5 3h9A1.5 1.5 0 0 1 18 4.5V21l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5-2 1.5V4.5A1.5 1.5 0 0 1 7.5 3z" />
        <path d="M9.5 8h5M9.5 11.5h5M9.5 15h3" />
    </>
));

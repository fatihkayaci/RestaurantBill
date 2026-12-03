// Otomatik üretildi (scripts/build-icons.mjs) — elle düzenleme; değişiklik için betiği yeniden çalıştır.
// Kaynak: cart.svg
import { createRbIcon } from '../createRbIcon';

/** Sepet (araba) (Paket servis). Lucide karşılığı: ShoppingCart */
export const RbCart = createRbIcon('RbCart', 'cart', (
    <>
        <g className="icon-fill" stroke="none" style={{ fill: 'var(--icon-fill, #C8A96E)', fillOpacity: 'var(--icon-fill-opacity, 0.3)' }}>
            <path d="M6.3 8h14.2l-1.75 6.6a1.5 1.5 0 0 1-1.45 1.1H8.9a1.5 1.5 0 0 1-1.5-1.2z" />
        </g>
        <path d="M3 4h2.2l2.2 10.5a1.5 1.5 0 0 0 1.5 1.2h8.4a1.5 1.5 0 0 0 1.45-1.1L20.5 8H6.3" />
        <circle cx="9.5" cy="19.5" r="1.3" />
        <circle cx="17" cy="19.5" r="1.3" />
    </>
));

// Otomatik üretildi (scripts/build-icons.mjs) — elle düzenleme; değişiklik için betiği yeniden çalıştır.
// Kaynak: basket.svg
import { createRbIcon } from '../createRbIcon';

/** Sepet (Paket servis). Lucide karşılığı: ShoppingBasket */
export const RbBasket = createRbIcon('RbBasket', 'basket', (
    <>
        <g className="icon-fill" stroke="none" style={{ fill: 'var(--icon-fill, #C8A96E)', fillOpacity: 'var(--icon-fill-opacity, 0.3)' }}>
            <path d="M3.5 10h17l-1.6 8.8a1.5 1.5 0 0 1-1.5 1.2H6.6a1.5 1.5 0 0 1-1.5-1.2z" />
        </g>
        <path d="M3.5 10h17l-1.6 8.8a1.5 1.5 0 0 1-1.5 1.2H6.6a1.5 1.5 0 0 1-1.5-1.2z" />
        <path d="M8 10l3-6M16 10l-3-6" />
        <path d="M9 13.5V17M12 13.5V17M15 13.5V17" />
    </>
));

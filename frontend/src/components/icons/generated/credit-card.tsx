// Otomatik üretildi (scripts/build-icons.mjs) — elle düzenleme; değişiklik için betiği yeniden çalıştır.
// Kaynak: credit-card.svg
import { createRbIcon } from '../createRbIcon';

/** Kart (Ödeme & kasa). Lucide karşılığı: CreditCard */
export const RbCreditCard = createRbIcon('RbCreditCard', 'credit-card', (
    <>
        <g className="icon-fill" stroke="none" style={{ fill: 'var(--icon-fill, #C8A96E)', fillOpacity: 'var(--icon-fill-opacity, 0.3)' }}>
            <path d="M2.5 8A2.5 2.5 0 0 1 5 5.5h14A2.5 2.5 0 0 1 21.5 8v2h-19z" />
        </g>
        <rect x="2.5" y="5.5" width="19" height="13" rx="2.5" />
        <path d="M2.5 10h19M6 14.5h4" />
    </>
));

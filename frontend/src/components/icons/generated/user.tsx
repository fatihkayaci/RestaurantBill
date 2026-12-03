// Otomatik üretildi (scripts/build-icons.mjs) — elle düzenleme; değişiklik için betiği yeniden çalıştır.
// Kaynak: user.svg
import { createRbIcon } from '../createRbIcon';

/** Kişi / müşteri (Kişiler). Lucide karşılığı: UserRound */
export const RbUser = createRbIcon('RbUser', 'user', (
    <>
        <g className="icon-fill" stroke="none" style={{ fill: 'var(--icon-fill, #C8A96E)', fillOpacity: 'var(--icon-fill-opacity, 0.3)' }}>
            <circle cx="12" cy="8" r="3.7" />
            <path d="M5 20.5V20a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v.5z" />
        </g>
        <circle cx="12" cy="8" r="3.7" />
        <path d="M5 20.5V20a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v.5" />
    </>
));

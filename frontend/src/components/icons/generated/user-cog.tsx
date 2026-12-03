// Otomatik üretildi (scripts/build-icons.mjs) — elle düzenleme; değişiklik için betiği yeniden çalıştır.
// Kaynak: user-cog.svg
import { createRbIcon } from '../createRbIcon';

/** Yönetici (Kişiler). Lucide karşılığı: UserCog. Not: ortak kişi gövdesi + dişli rozet */
export const RbUserCog = createRbIcon('RbUserCog', 'user-cog', (
    <>
        <g className="icon-fill" stroke="none" style={{ fill: 'var(--icon-fill, #C8A96E)', fillOpacity: 'var(--icon-fill-opacity, 0.3)' }}>
            <circle cx="9.5" cy="8" r="3.2" />
            <circle cx="18" cy="16.5" r="2" />
        </g>
        <circle cx="9.5" cy="8" r="3.2" />
        <path d="M3.5 20v-.5A5.5 5.5 0 0 1 9 14h1a5.5 5.5 0 0 1 3.3 1.1" />
        <circle cx="18" cy="16.5" r="2" />
        <path d="M18 13.2v1.3M18 18.5v1.3M14.7 16.5H16M20 16.5h1.3" />
    </>
));

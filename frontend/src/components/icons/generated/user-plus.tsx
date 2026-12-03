// Otomatik üretildi (scripts/build-icons.mjs) — elle düzenleme; değişiklik için betiği yeniden çalıştır.
// Kaynak: user-plus.svg
import { createRbIcon } from '../createRbIcon';

/** Çalışan ekle (Kişiler). Lucide karşılığı: UserPlus. Not: ortak kişi gövdesi + artı */
export const RbUserPlus = createRbIcon('RbUserPlus', 'user-plus', (
    <>
        <g className="icon-fill" stroke="none" style={{ fill: 'var(--icon-fill, #C8A96E)', fillOpacity: 'var(--icon-fill-opacity, 0.3)' }}>
            <circle cx="9.5" cy="8" r="3.2" />
            <path d="M3.5 20v-.5A5.5 5.5 0 0 1 9 14h1a5.5 5.5 0 0 1 5.5 5.5v.5z" />
        </g>
        <circle cx="9.5" cy="8" r="3.2" />
        <path d="M3.5 20v-.5A5.5 5.5 0 0 1 9 14h1a5.5 5.5 0 0 1 5.5 5.5v.5" />
        <path d="M19 8v5M16.5 10.5h5" />
    </>
));

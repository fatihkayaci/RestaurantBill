// Otomatik üretildi (scripts/build-icons.mjs) — elle düzenleme; değişiklik için betiği yeniden çalıştır.
// Kaynak: user-minus.svg
import { createRbIcon } from '../createRbIcon';

/** Çalışan çıkar (Kişiler). Lucide karşılığı: UserMinus. Not: ortak kişi gövdesi + eksi */
export const RbUserMinus = createRbIcon('RbUserMinus', 'user-minus', (
    <>
        <g className="icon-fill" stroke="none" style={{ fill: 'var(--icon-fill, #C8A96E)', fillOpacity: 'var(--icon-fill-opacity, 0.3)' }}>
            <circle cx="9.5" cy="8" r="3.2" />
            <path d="M3.5 20v-.5A5.5 5.5 0 0 1 9 14h1a5.5 5.5 0 0 1 5.5 5.5v.5z" />
        </g>
        <circle cx="9.5" cy="8" r="3.2" />
        <path d="M3.5 20v-.5A5.5 5.5 0 0 1 9 14h1a5.5 5.5 0 0 1 5.5 5.5v.5" />
        <path d="M16.5 10.5h5" />
    </>
));

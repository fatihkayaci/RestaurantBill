// Otomatik üretildi (scripts/build-icons.mjs) — elle düzenleme; değişiklik için betiği yeniden çalıştır.
// Kaynak: coffee.svg
import { createRbIcon } from '../createRbIcon';

/** İçecek (Menü). Lucide karşılığı: Coffee. Not: buhar kıvrımı logodan */
export const RbCoffee = createRbIcon('RbCoffee', 'coffee', (
    <>
        <g className="icon-fill" stroke="none" style={{ fill: 'var(--icon-fill, #C8A96E)', fillOpacity: 'var(--icon-fill-opacity, 0.3)' }}>
            <path d="M5 9h11v6a4.5 4.5 0 0 1-4.5 4.5h-2A4.5 4.5 0 0 1 5 15z" />
        </g>
        <path d="M5 9h11v6a4.5 4.5 0 0 1-4.5 4.5h-2A4.5 4.5 0 0 1 5 15z" />
        <path d="M16 10.5h1.5a2.5 2.5 0 0 1 0 5H16" />
        <path d="M8.5 3.5c-.7.8-.7 1.7 0 2.5M12.5 3.5c-.7.8-.7 1.7 0 2.5" />
    </>
));

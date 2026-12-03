// Otomatik üretildi (scripts/build-icons.mjs) — elle düzenleme; değişiklik için betiği yeniden çalıştır.
// Kaynak: bank.svg
import { createRbIcon } from '../createRbIcon';

/** Banka / IBAN (Ödeme & kasa). Lucide karşılığı: Landmark. Not: kubbe çatı (cloche) */
export const RbBank = createRbIcon('RbBank', 'bank', (
    <>
        <g className="icon-fill" stroke="none" style={{ fill: 'var(--icon-fill, #C8A96E)', fillOpacity: 'var(--icon-fill-opacity, 0.3)' }}>
            <path d="M3.5 9.5a8.5 5.5 0 0 1 17 0z" />
        </g>
        <path d="M3.5 9.5a8.5 5.5 0 0 1 17 0z" />
        <path d="M6.5 12.5v5M10.5 12.5v5M13.5 12.5v5M17.5 12.5v5M3.5 20.5h17" />
    </>
));

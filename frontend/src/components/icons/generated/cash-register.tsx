// Otomatik üretildi (scripts/build-icons.mjs) — elle düzenleme; değişiklik için betiği yeniden çalıştır.
// Kaynak: cash-register.svg
import { createRbIcon } from '../createRbIcon';

/** Kasa (Ödeme & kasa). Lucide karşılığı: Wallet (Kasalar menüsü). Not: menüdeki "Kasalar" Wallet yerine */
export const RbCashRegister = createRbIcon('RbCashRegister', 'cash-register', (
    <>
        <g className="icon-fill" stroke="none" style={{ fill: 'var(--icon-fill, #C8A96E)', fillOpacity: 'var(--icon-fill-opacity, 0.3)' }}>
            <path d="M5.5 11h13l2 4v4a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1v-4z" />
        </g>
        <rect x="8" y="3.5" width="8" height="4.5" rx="1.25" />
        <path d="M12 8v3" />
        <path d="M5.5 11h13l2 4v4a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1v-4z" />
        <path d="M3.5 15h17M8 17.5h.01M12 17.5h.01M16 17.5h.01" />
    </>
));

// Otomatik üretildi (scripts/build-icons.mjs) — elle düzenleme; değişiklik için betiği yeniden çalıştır.
// Kaynak: wallet.svg
import { createRbIcon } from '../createRbIcon';

/** Cüzdan / ödeme (Ödeme & kasa). Lucide karşılığı: Wallet. Not: ödeme bağlamındaki Wallet */
export const RbWallet = createRbIcon('RbWallet', 'wallet', (
    <>
        <g className="icon-fill" stroke="none" style={{ fill: 'var(--icon-fill, #C8A96E)', fillOpacity: 'var(--icon-fill-opacity, 0.3)' }}>
            <rect x="4" y="7.5" width="16.5" height="12" rx="2.5" />
        </g>
        <path d="M4 9.5V7.5A2.5 2.5 0 0 1 6.5 5H17v2.5" />
        <rect x="4" y="7.5" width="16.5" height="12" rx="2.5" />
        <path d="M20.5 11.5h-4a2 2 0 0 0 0 4h4" />
    </>
));

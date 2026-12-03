// Otomatik üretildi (scripts/build-icons.mjs) — elle düzenleme; değişiklik için betiği yeniden çalıştır.
// Kaynak: message-circle.svg
import { createRbIcon } from '../createRbIcon';

/** Mesaj / sohbet (İletişim). Lucide karşılığı: MessageCircle */
export const RbMessageCircle = createRbIcon('RbMessageCircle', 'message-circle', (
    <>
        <g className="icon-fill" stroke="none" style={{ fill: 'var(--icon-fill, #C8A96E)', fillOpacity: 'var(--icon-fill-opacity, 0.3)' }}>
            <path d="M12 3.5a8.5 8.5 0 1 1-4 16l-4 1 1.2-3.6A8.5 8.5 0 0 1 12 3.5z" />
        </g>
        <path d="M12 3.5a8.5 8.5 0 1 1-4 16l-4 1 1.2-3.6A8.5 8.5 0 0 1 12 3.5z" />
        <path d="M8.5 12h.01M12 12h.01M15.5 12h.01" />
    </>
));

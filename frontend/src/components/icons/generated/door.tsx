// Otomatik üretildi (scripts/build-icons.mjs) — elle düzenleme; değişiklik için betiği yeniden çalıştır.
// Kaynak: door.svg
import { createRbIcon } from '../createRbIcon';

/** Giriş / kapı (Masa & salon). Lucide karşılığı: DoorOpen */
export const RbDoor = createRbIcon('RbDoor', 'door', (
    <>
        <g className="icon-fill" stroke="none" style={{ fill: 'var(--icon-fill, #C8A96E)', fillOpacity: 'var(--icon-fill-opacity, 0.3)' }}>
            <path d="M6 4l7 2v14.5H6z" />
        </g>
        <path d="M3.5 20.5h17" />
        <path d="M6 20.5V5a1.5 1.5 0 0 1 1.5-1.5h9A1.5 1.5 0 0 1 18 5v15.5" />
        <path d="M6 4l7 2v14.5" />
        <path d="M10.5 13h.01" />
    </>
));

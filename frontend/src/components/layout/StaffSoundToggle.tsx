import { useSyncExternalStore } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { staffAlertSound } from '@/lib/staffAlerts';
import { cn } from '@/lib/utils';
import { darkBarButton, darkBarButtonWarning } from './darkBar';

// Yönetici ve kasiyer başlığındaki bildirim sesi düğmesi (QR sipariş, garson çağrısı, hesap isteği, rezervasyon…).
// "locked": tercih açık ama tarayıcı henüz dokunuş görmedi; ekrana ilk dokunuş ya da bu düğme sesi açar.
export default function StaffSoundToggle({ labelClassName = 'hidden xl:inline' }: { labelClassName?: string }) {
    const state = useSyncExternalStore(staffAlertSound.subscribe, staffAlertSound.getState);
    const muted = state === 'off';

    return (
        <Button
            variant="ghost"
            size="lg"
            data-staff-alert-sound-toggle
            onClick={staffAlertSound.toggle}
            aria-pressed={!muted}
            aria-label="Bildirim sesi"
            title={state === 'locked' ? 'Tarayıcı sesi bekletiyor; açmak için dokunun' : muted ? 'Bildirim sesini aç' : 'Bildirim sesini kapat'}
            className={cn('min-w-10 px-2 font-semibold', muted ? darkBarButtonWarning : darkBarButton)}
        >
            {muted ? <VolumeX className="size-4.5" aria-hidden="true" /> : <Volume2 className="size-4.5" aria-hidden="true" />}
            <span className={cn('whitespace-nowrap', labelClassName)}>{muted ? 'Ses kapalı' : 'Ses açık'}</span>
        </Button>
    );
}

import { useEffect, useSyncExternalStore } from 'react';
import { Outlet } from 'react-router-dom';
import { useTheme } from 'next-themes';
import { Volume2, VolumeX } from 'lucide-react';
import RoleShell from '@/components/layout/RoleShell';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { getKitchenSoundState, subscribeKitchenSound, toggleKitchenSound } from './kitchenSound';

// Başlıktaki ses düğmesi. "locked": tercih açık ama tarayıcı henüz dokunuş görmedi; dokununca ses açılır.
function KitchenSoundToggle() {
    const state = useSyncExternalStore(subscribeKitchenSound, getKitchenSoundState);
    const on = state === 'on';
    const label = on ? 'Sesi kapat' : 'Sesi aç';

    return (
        <Button
            variant="ghost"
            data-kitchen-sound-toggle
            onClick={toggleKitchenSound}
            aria-pressed={on}
            aria-label={label}
            title={state === 'locked' ? 'Tarayıcı sesi bekletiyor; açmak için dokunun' : label}
            // Üst çubuk her temada koyu: ghost'un açık hover zemini yerine çubuğun kendi tonları.
            className={cn(
                'h-11 min-w-11 gap-1.5 rounded-lg border px-2.5 text-label font-semibold sm:px-3',
                on
                    ? 'border-sidebar-foreground/10 bg-sidebar-foreground/5 text-sidebar-foreground/75 hover:bg-sidebar-foreground/10 hover:text-sidebar-foreground dark:hover:bg-sidebar-foreground/10'
                    : 'border-rb-gold/45 bg-rb-gold/15 text-rb-gold hover:bg-rb-gold/25 hover:text-rb-gold dark:hover:bg-rb-gold/25'
            )}
        >
            {on ? <Volume2 aria-hidden="true" /> : <VolumeX aria-hidden="true" />}
            <span className="hidden whitespace-nowrap sm:inline">{label}</span>
        </Button>
    );
}

export default function KitchenLayout() {
    const { setTheme } = useTheme();

    // Mutfak ekranı koyu tasarlandı (parlak mutfakta da uzaktan okunur, ekran gece göz almaz). Bu cihazda daha önce
    // tema seçilmediyse koyu başlar; başlıktaki tema anahtarı yine çalışır ve seçim kalıcıdır.
    useEffect(() => {
        try {
            if (!localStorage.getItem('theme')) setTheme('dark');
        } catch {
            // depolama kapalı: varsayılan tema kalır
        }
    }, [setTheme]);

    return (
        <RoleShell
            roleLabel="Mutfak"
            statsSlotId="kitchen-stats-slot"
            statsSlotClassName="hidden lg:flex"
            actions={<KitchenSoundToggle />}
            className="kitchen-screen h-dvh min-h-0 overflow-hidden"
            bodyClassName="min-h-0 overflow-hidden flex flex-col"
        >
            <Outlet />
        </RoleShell>
    );
}

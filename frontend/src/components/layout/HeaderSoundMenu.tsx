import { useSyncExternalStore, type ReactNode } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { RbBag, RbServiceBell } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { SwitchTrack } from '@/components/ui/switch';
import { onlineOrderSound } from '@/features/delivery/onlineOrderSound';
import type { SoundToggle } from '@/lib/soundToggle';
import { staffAlertSound } from '@/lib/staffAlerts';
import { cn } from '@/lib/utils';
import { darkBarButtonWarning, darkMenuContent, darkMenuItem, darkMenuLabel } from './darkBar';

// Başlıktaki tek ses düğmesi. İki ayrı ses var: masa bildirimleri (QR sipariş, garson çağrısı, hesap, rezervasyon)
// ve paket siparişler. Yan yana iki aynı ikon hangisinin ne olduğunu söylemiyordu; düğme bir menü açar, her ses
// kendi anahtarıyla. Seslerden biri kapalıysa ya da tarayıcı bekletiyorsa düğme uyarı (amber) renginde durur.
export default function HeaderSoundMenu({ includeOnline = true, labelClassName = 'hidden xl:inline' }: {
    /** Paket sipariş sesi anahtarı gösterilsin mi (kasiyerde paket yetkisi yoksa gizli). */
    includeOnline?: boolean;
    labelClassName?: string;
}) {
    const staff = useSyncExternalStore(staffAlertSound.subscribe, staffAlertSound.getState);
    const online = useSyncExternalStore(onlineOrderSound.subscribe, onlineOrderSound.getState);
    const states = includeOnline ? [staff, online] : [staff];
    const allOn = states.every(s => s === 'on');
    const anyOff = states.some(s => s === 'off');
    const label = allOn ? 'Ses açık' : anyOff ? (states.every(s => s === 'off') ? 'Ses kapalı' : 'Ses kısmen kapalı') : 'Ses bekliyor';

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button
                    variant="on-dark"
                    size="lg"
                    aria-label={`Sesler: ${label}`}
                    title="Bildirim ve paket sipariş sesleri"
                    className={cn('min-w-10 px-2 font-semibold', !allOn && darkBarButtonWarning)}
                >
                    {anyOff ? <VolumeX className="size-4.5" aria-hidden="true" /> : <Volume2 className="size-4.5" aria-hidden="true" />}
                    <span className={cn('whitespace-nowrap', labelClassName)}>{label}</span>
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" sideOffset={8} className={cn(darkMenuContent, 'w-72')}>
                <DropdownMenuLabel className={darkMenuLabel}>Sesler</DropdownMenuLabel>
                <SoundMenuItem
                    sound={staffAlertSound}
                    attribute="data-staff-alert-sound-toggle"
                    label="Masa bildirimleri"
                    hint="QR sipariş, garson çağrısı, hesap, rezervasyon"
                    icon={<RbServiceBell className="h-4 w-4 text-sidebar-foreground/60" aria-hidden="true" />}
                />
                {includeOnline && (
                    <SoundMenuItem
                        sound={onlineOrderSound}
                        attribute="data-online-order-sound-toggle"
                        label="Paket siparişler"
                        hint="Yeni online sipariş geldiğinde"
                        icon={<RbBag className="h-4 w-4 text-sidebar-foreground/60" aria-hidden="true" />}
                    />
                )}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

// Menü içindeki ses anahtarı; seçince menü kapanmaz. Veri özniteliği, "ilk dokunuşta sesin kilidini aç" dinleyicisinin
// bu dokunuşu atlaması için (karar toggle'da). Hesap menüsü (HeaderUserMenu) de bunu kullanır.
export function SoundMenuItem({ sound, attribute, label, hint, icon, className }: {
    sound: SoundToggle;
    attribute: string;
    label: string;
    hint?: string;
    icon: ReactNode;
    className?: string;
}) {
    const state = useSyncExternalStore(sound.subscribe, sound.getState);
    const on = state !== 'off';
    return (
        <DropdownMenuItem
            role="menuitemcheckbox"
            aria-checked={on}
            {...{ [attribute]: '' }}
            onSelect={e => { e.preventDefault(); sound.toggle(); }}
            title={state === 'locked' ? 'Tarayıcı sesi bekletiyor; açmak için dokunun' : undefined}
            className={cn(darkMenuItem, 'min-h-11', className)}
        >
            {on ? icon : <VolumeX className="h-4 w-4 text-rb-amber" aria-hidden="true" />}
            <span className="flex min-w-0 flex-1 flex-col leading-tight">
                <span>{label}</span>
                {state === 'locked'
                    ? <span className="text-xs text-rb-amber">Tarayıcı bekletiyor, dokunun</span>
                    : hint && <span className="text-xs text-sidebar-foreground/60">{hint}</span>}
            </span>
            <SwitchTrack checked={on} offClassName="bg-white/20" />
        </DropdownMenuItem>
    );
}

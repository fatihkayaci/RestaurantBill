import { useTheme } from 'next-themes';
import { Moon, Sun } from 'lucide-react';
import { SwitchTrack } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { onDarkFocus } from './darkBar';

// Koyu üst bardaki tema anahtarı. Anahtar rayı ortak görünümde (açıkken yeşil, DESIGN.md §2); mavi ray kalktı.
export default function HeaderThemeToggle({ large = false, labelClassName = 'hidden md:inline' }: { large?: boolean; labelClassName?: string }) {
    const { resolvedTheme, setTheme } = useTheme();
    const isDark = resolvedTheme === 'dark';
    const Icon = isDark ? Moon : Sun;

    return (
        <button
            type="button"
            role="switch"
            aria-checked={isDark}
            onClick={() => setTheme(isDark ? 'light' : 'dark')}
            aria-label="Koyu tema"
            className={cn(
                'flex items-center gap-2 rounded-lg bg-white/5 transition-colors hover:bg-white/10',
                onDarkFocus,
                large ? 'min-h-12 px-3' : 'min-h-10 px-2.5'
            )}
        >
            <Icon aria-hidden="true" className={cn('text-sidebar-foreground/60', large ? 'h-5 w-5' : 'h-4 w-4')} />
            <span className={cn('whitespace-nowrap font-medium text-sidebar-foreground/70', large ? 'text-body' : 'text-label', labelClassName)}>
                {isDark ? 'Koyu tema' : 'Açık tema'}
            </span>
            <SwitchTrack checked={isDark} offClassName="bg-white/20" />
        </button>
    );
}

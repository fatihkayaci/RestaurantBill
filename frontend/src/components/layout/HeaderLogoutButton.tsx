import { useState } from 'react';
import { LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import LogoutConfirmDialog from './LogoutConfirmDialog';
import { onDarkFocus } from './darkBar';

// Koyu üst bardaki Çıkış. Kırmızı yazı koyu zeminde parlak tona döner (index.css .bg-sidebar).
export default function HeaderLogoutButton({ onClick, large = false }: { onClick: () => void; large?: boolean }) {
    const [confirmOpen, setConfirmOpen] = useState(false);

    return (
        <>
            <Button
                variant="ghost"
                size={large ? 'touch' : 'default'}
                onClick={() => setConfirmOpen(true)}
                title="Çıkış yap"
                className={cn(
                    'border-rb-red/30 font-semibold text-rb-red hover:border-rb-red/50 hover:bg-rb-red/15 hover:text-rb-red',
                    onDarkFocus,
                    !large && 'px-3'
                )}
            >
                <LogOut aria-hidden="true" />
                Çıkış
            </Button>
            <LogoutConfirmDialog open={confirmOpen} onOpenChange={setConfirmOpen} onConfirm={onClick} />
        </>
    );
}

import { Outlet } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { shiftService } from '@/features/cashier/api/shiftService';
import { createHubConnection } from '@/lib/signalrConnection';
import ShiftStartGate from './components/ShiftStartGate';
import EndShiftModal from './components/EndShiftModal';
import RoleShell from '@/components/layout/RoleShell';
import BillRequestAlerts from '@/components/layout/BillRequestAlerts';
import OnlineOrderAlerts from '@/components/layout/OnlineOrderAlerts';
import HeaderSoundMenu from '@/components/layout/HeaderSoundMenu';
import { ActiveShiftProvider } from '@/features/cashier/context/ActiveShiftContext';
import { useActiveShift } from '@/features/cashier/context/activeShiftStore';
import { userService } from '@/features/users/api/userService';
import { Button } from '@/components/ui/button';

export default function CashierLayout() {
    return (
        <ActiveShiftProvider>
            <CashierLayoutContent />
        </ActiveShiftProvider>
    );
}

function CashierLayoutContent() {
    const { setShift } = useActiveShift();

    const [shiftGateResolved, setShiftGateResolved] = useState(false);
    const [showEndShiftModal, setShowEndShiftModal] = useState(false);
    // "Paket siparişler" yetkisi olmayan kasiyere paket uyarısı ve sesi gösterilmez (sunucu da listeyi vermez).
    const [canViewDelivery, setCanViewDelivery] = useState(false);

    useEffect(() => {
        userService.getCurrentUser()
            .then(user => setCanViewDelivery(user.canViewDelivery ?? true))
            .catch(() => {});
    }, []);

    // Gün sonu otomatik kapanışı (ya da yöneticinin yaptığı bir değişiklik) kasiyerin gününü kapattıysa
    // ekran "kasa atanmadı" kapısına döner; ödeme denemesi hata verene kadar beklenmez.
    useEffect(() => {
        if (!shiftGateResolved) return;
        const { connection, stop } = createHubConnection('/cashier-hub');
        const recheck = () => {
            shiftService.getMyCurrent()
                .then(setShift)
                .catch(() => {
                    setShift(null);
                    setShowEndShiftModal(false);
                    setShiftGateResolved(false);
                    toast.info('Gününüz kapatıldı. Yeni gün başlatıldığında devam edebilirsiniz.');
                });
        };
        connection.on('ShiftAutoClosed', recheck);
        connection.on('ShiftsChanged', recheck);
        let cancelled = false;
        connection.start().catch(err => { if (!cancelled) console.error('SignalR:', err); });
        return () => { cancelled = true; stop(); };
    }, [shiftGateResolved, setShift]);

    // Koyu üst çubukta: kırmızı çerçeveli, 44 px dokunma alanı (text-rb-red koyu zeminde parlak tona döner).
    const endShiftButton = shiftGateResolved && (
        <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowEndShiftModal(true)}
            aria-label="Günü kapat"
            className="h-11 rounded-full border-rb-red/40 bg-rb-red-bg px-3 text-label font-semibold text-rb-red hover:bg-rb-red-bg hover:text-rb-red hover:opacity-85"
        >
            <span className="sm:hidden">Kapat</span>
            <span className="hidden sm:inline">Günü kapat</span>
        </Button>
    );

    return (
        <RoleShell
            roleLabel="Kasiyer"
            statsSlotId="cashier-stats-slot"
            statsSlotClassName="hidden lg:flex"
            actions={shiftGateResolved && (
                <>
                    {/* Yeni online paket siparişi: kalıcı uyarı, tekrar eden ses ve rozet; pano kasiyer ekranının "Paket" sekmesi. */}
                    {canViewDelivery && <OnlineOrderAlerts boardPath="/cashier?sekme=paket" />}
                    {/* Sesler: masa bildirimleri (hesap isteği…) ve paket siparişler tek düğmede, ayrı anahtarlarla. */}
                    <HeaderSoundMenu includeOnline={canViewDelivery} />
                    {endShiftButton}
                </>
            )}
            bodyClassName="overflow-auto flex flex-col"
        >
            {shiftGateResolved && <BillRequestAlerts />}
            {shiftGateResolved
                ? <Outlet />
                : <ShiftStartGate onResolved={() => setShiftGateResolved(true)} />}

            {showEndShiftModal && (
                <EndShiftModal
                    onClose={() => setShowEndShiftModal(false)}
                    onShiftClosed={() => {
                        setShowEndShiftModal(false);
                        setShiftGateResolved(false);
                        setShift(null);
                    }}
                />
            )}
        </RoleShell>
    );
}

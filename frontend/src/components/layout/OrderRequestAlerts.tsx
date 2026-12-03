import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { RbQrCode, RbWaiter } from '@/components/icons';
import { createHubConnection } from '@/lib/signalrConnection';
import { notifyStaff, playStaffTone, setStaffAlertCount } from '@/lib/staffAlerts';
import { clearBlockingAlerts, pushBlockingAlert, useBlockingAlerts, type BlockingAlert, type BlockingAlertKind } from '@/lib/blockingAlerts';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Modal, ModalTitle } from '@/components/ui/modal';
import type { OrderRequestCreatedEvent } from '@/features/customerSite/types';
import { playOrderRequestSound } from '@/pages/waiter/waiterSound';
import { emitOpenTable } from '@/pages/waiter/waiterEvents';

interface Props {
    /**
     * waiter: masa hub'ı; sunucu olayı yalnızca masaya bakan garsonlara gönderir (garson çağrısı ile aynı kural).
     * manager: kasiyer hub'ının yönetici grubu (Admin/Owner paneli).
     */
    variant: 'waiter' | 'manager';
}

// Renkler rol tokenlarından (DESIGN.md §1): QR sipariş = uyarı (amber), garson çağrısı = tehlike (kırmızı).
const KIND_UI: Record<BlockingAlertKind, { label: string; ring: string; chip: string; text: string; button: string; outline: string }> = {
    order: {
        label: 'Yeni QR sipariş',
        ring: 'border-rb-amber',
        chip: 'bg-rb-amber text-rb-amber-foreground',
        text: 'text-rb-amber',
        button: 'bg-rb-amber text-rb-amber-foreground hover:bg-rb-amber/85',
        outline: 'border-2 border-rb-amber hover:bg-rb-amber-bg',
    },
    call: {
        label: 'Garson çağırıyor',
        ring: 'border-rb-red',
        chip: 'bg-rb-red text-rb-red-foreground',
        text: 'text-rb-red',
        button: 'bg-rb-red text-rb-red-foreground hover:bg-rb-red/85',
        outline: 'border-2 border-rb-red hover:bg-rb-red-bg',
    },
};

function KindIcon({ kind, className }: { kind: BlockingAlertKind; className?: string }) {
    return kind === 'call' ? <RbWaiter className={className} aria-hidden="true" /> : <RbQrCode className={className} aria-hidden="true" />;
}

// Müşteri masadaki QR menüden sipariş gönderince (ve WaiterCallAlerts'ten garson çağrısı gelince): ses + ekranın
// ortasında, arka planı kaplayan uyarı penceresi. Pencere "Tamam" (ya da "Masaya git") basılmadan kapanmaz; arka
// plana tıklamak ve Esc kapatmaz. Aynı anda birden çok uyarı gelirse hepsi tek pencerede listelenir. Kartın yanması
// masalar ekranlarında bekleyen talep listesinden gelir; onay/ret masanın panelinde yapılır.
export default function OrderRequestAlerts({ variant }: Props) {
    const navigate = useNavigate();
    const alerts = useBlockingAlerts();
    const okRef = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        const { connection, stop } = createHubConnection(variant === 'waiter' ? '/table-hub' : '/cashier-hub');

        connection.on('OrderRequestCreated', (event: OrderRequestCreatedEvent) => {
            if (!event?.tableId) return;
            if (variant === 'waiter') playOrderRequestSound();
            else playStaffTone('request');
            const takeaway = event.takeawayCount ? ` (${event.takeawayCount} paket)` : '';
            const items = event.itemCount > 0 ? `${event.itemCount} ürün${takeaway}` : 'Sipariş';
            // Yönetici panelinde ekranı kapatan pencere yerine sağ üstte bildirim (toast); garsonda pencere kalır.
            if (variant === 'manager') {
                notifyStaff({
                    id: `order-request-${event.tableId}`,
                    title: `${event.tableName} · yeni QR sipariş`,
                    description: `${items}${event.regionName ? ` · ${event.regionName}` : ''} · onay bekliyor`,
                    tone: 'gold',
                    icon: <RbQrCode aria-hidden="true" />,
                    durationMs: 60_000,
                    action: { label: 'Siparişi gör', onClick: () => navigate(`/admin/tables?table=${event.tableId}`) },
                });
                return;
            }
            pushBlockingAlert({
                kind: 'order',
                tableId: event.tableId,
                tableName: event.tableName,
                detail: `${items}${event.regionName ? ` · ${event.regionName}` : ''} · onayınızı bekliyor`,
            });
        });

        let cancelled = false;
        connection.start().catch(err => { if (!cancelled) console.error('OrderRequestCreated SignalR:', err); });
        return () => { cancelled = true; stop(); };
    }, [variant, navigate]);

    useEffect(() => {
        setStaffAlertCount('blocking-alerts', alerts.length);
        if (alerts.length > 0) okRef.current?.focus();
    }, [alerts.length]);

    useEffect(() => () => setStaffAlertCount('blocking-alerts', 0), []);

    if (alerts.length === 0) return null;

    const openTable = (tableId: string) => {
        clearBlockingAlerts();
        if (variant === 'waiter') {
            navigate('/waiter');
            emitOpenTable(tableId);
        } else {
            navigate(`/admin/tables?table=${tableId}`);
        }
    };
    const single: BlockingAlert | null = alerts.length === 1 ? alerts[0] : null;
    // Birden çok uyarıda çağrı varsa kırmızı, yoksa altın çerçeve.
    const frameKind: BlockingAlertKind = single ? single.kind : (alerts.some(a => a.kind === 'call') ? 'call' : 'order');
    const ui = KIND_UI[frameKind];

    // Ortak Modal kabuğu (odak tuzağı, kaydırma kilidi, ekran okuyucu). Arka plana tıklama ve Esc kapatmaz
    // (closeOnOverlay=false + dirty); yalnız düğmeler kapatır. Kutu role="alertdialog": Radix'in Content'i asChild ile
    // bu div'e geçer, başlığı ModalTitle bağlar. "Tamam" autoFocus ile açılışta odakta (Radix odak zaten içerideyse
    // taşımaz).
    return (
        <Modal
            onClose={clearBlockingAlerts}
            closeOnOverlay={false}
            dirty
            overlayClassName="z-[1000] bg-black/70 p-4 backdrop-blur-sm"
        >
            <div role="alertdialog" aria-describedby="staff-blocking-alert-desc"
                className={cn('w-full max-w-md rounded-2xl border-4 bg-card p-6 text-center text-card-foreground shadow-xl outline-none sm:p-8', ui.ring)}>
                <span className={cn('mx-auto flex h-20 w-20 items-center justify-center rounded-full motion-safe:animate-pulse', ui.chip)}>
                    <KindIcon kind={frameKind} className="h-10 w-10" />
                </span>
                <ModalTitle className="mt-5 font-serif text-display font-bold leading-tight">
                    {single ? single.tableName : `${alerts.length} yeni uyarı`}
                    {single && <span className={cn('mt-1 block font-sans text-title font-bold', ui.text)}>{single.label ?? ui.label}</span>}
                </ModalTitle>
                <div id="staff-blocking-alert-desc" className="mt-4">
                    {single ? (
                        <>
                            {single.warning && (
                                <Badge variant="warning" size="lg" className="mb-2 h-auto px-3 py-1 text-body font-bold">{single.warning}</Badge>
                            )}
                            <p className="m-0 text-title font-normal text-muted-foreground">{single.detail}</p>
                        </>
                    ) : (
                        <ul className="m-0 flex max-h-[45vh] list-none flex-col gap-2 overflow-y-auto p-0 text-left">
                            {alerts.map(a => (
                                <li key={`${a.kind}-${a.tableId}`}>
                                    <button type="button" onClick={() => openTable(a.tableId)}
                                        className="flex min-h-14 w-full items-center gap-3 rounded-xl bg-muted px-4 py-3 text-left transition-colors hover:bg-muted/70 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                                        <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-full', KIND_UI[a.kind].chip)}>
                                            <KindIcon kind={a.kind} className="h-5 w-5" />
                                        </span>
                                        <span className="min-w-0 flex-1">
                                            <span className="block text-title font-bold">{a.tableName}</span>
                                            <span className={cn('block text-label font-semibold', KIND_UI[a.kind].text)}>{a.label ?? KIND_UI[a.kind].label}</span>
                                            {a.warning && <span className="block text-label font-bold text-rb-amber">{a.warning}</span>}
                                        </span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
                <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                    {single && (
                        <Button variant="secondary" size="touch-lg" onClick={() => openTable(single.tableId)}
                            className={cn('flex-1 bg-card font-bold', ui.outline)}>
                            {single.kind === 'order' ? 'Siparişi gör' : 'Masaya git'}
                        </Button>
                    )}
                    <Button ref={okRef} size="touch-lg" onClick={clearBlockingAlerts} autoFocus
                        className={cn('flex-1 font-bold', ui.button)}>
                        Tamam
                    </Button>
                </div>
            </div>
        </Modal>
    );
}

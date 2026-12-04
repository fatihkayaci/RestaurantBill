import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { RbReceipt } from '@/components/icons';
import { ORDER_LOOKUP_PATH, trackingPath } from '@/features/delivery/trackingCode';
import { useActiveDeliveryOrder } from '@/features/delivery/useSiteCart';

// Sipariş sayfasının üstündeki ince şerit: bu cihazdan verilmiş, bitmemiş (son 2 gün) sipariş varsa "Son siparişiniz
// #41 · Takip et"; yoksa takip koduyla bulma sayfasına "Siparişimi takip et" bağlantısı.
export default function OrderTrackingStrip() {
    const active = useActiveDeliveryOrder(true);
    const focus = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--site-focus)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--site-bg)]';

    if (active) {
        return (
            <Link to={trackingPath(active.token)}
                className={`flex min-h-11 items-center gap-2.5 rounded-2xl bg-[var(--site-raised)] px-3 py-2 text-body text-[var(--site-text)] no-underline hover:opacity-90 ${focus}`}>
                <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-[var(--site-accent)] shadow-[0_0_0_4px_var(--site-accent-soft)]" />
                <span className="min-w-0 flex-1 truncate">
                    <span className="font-semibold">Son siparişiniz #{active.number}</span>
                    <span className="text-[var(--site-sub)]"> · {active.tracking.statusLabel}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1 font-bold">Takip et<ArrowRight className="h-4 w-4" aria-hidden="true" /></span>
            </Link>
        );
    }

    return (
        <Link to={ORDER_LOOKUP_PATH}
            className={`flex min-h-11 items-center gap-2 self-start rounded-full px-1 text-body font-semibold text-[var(--site-sub)] no-underline hover:text-[var(--site-text)] ${focus}`}>
            <RbReceipt className="h-4 w-4 shrink-0" aria-hidden="true" />Siparişimi takip et
        </Link>
    );
}

import { Badge } from '@/components/ui/badge';

/** "Gel al" rozeti: müşteri siparişi restorandan kendisi alır (kurye yok, adres yok). */
export default function PickupBadge({ className }: { className?: string }) {
    return (
        <Badge variant="brand" className={className}>
            Gel al
        </Badge>
    );
}

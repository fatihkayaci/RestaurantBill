import { RbPhone } from '@/components/icons';
import { Badge } from '@/components/ui/badge';

/** "Telefon" rozeti: siparişi personel telefonla girdi (müşteri sitesinden gelmedi). */
export default function PhoneOrderBadge({ className }: { className?: string }) {
    return (
        <Badge variant="neutral" className={className}>
            <RbPhone aria-hidden="true" />Telefon
        </Badge>
    );
}

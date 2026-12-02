import type { PaymentMethod } from '@/features/cashier/types';
import { Badge } from '@/components/ui/badge';

const LABELS: Record<PaymentMethod, string> = { 1: 'Kart', 2: 'Nakit', 3: 'QR', 4: 'IBAN' };
// Nakit kasadaki sayımı ilgilendirir, ayrı tonla öne çıkar; diğerleri nötr. Mavi yok (DESIGN.md).
const VARIANTS: Record<PaymentMethod, 'success' | 'neutral' | 'brand'> = { 1: 'neutral', 2: 'success', 3: 'neutral', 4: 'brand' };

/** Vardiya işlemlerinde ödeme yöntemi etiketi (kasa ana ekranı ve işlem detayı). */
export default function PaymentMethodBadge({ method, className }: { method: PaymentMethod; className?: string }) {
    return <Badge variant={VARIANTS[method]} className={className}>{LABELS[method]}</Badge>;
}

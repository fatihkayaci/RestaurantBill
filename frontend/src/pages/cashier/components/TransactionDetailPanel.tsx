import { X } from 'lucide-react';
import type { ShiftTransaction } from '@/features/cashier/types';
import { formatAmount, formatPrice, formatTime } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { ModalDescription, ModalTitle } from '@/components/ui/modal';
import PaymentMethodBadge from './PaymentMethodBadge';

interface Props {
    transaction: ShiftTransaction;
    onClose: () => void;
}

function formatShortName(fullName: string): string {
    const parts = fullName.trim().split(' ').filter(Boolean);
    if (parts.length === 0) return '';
    return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : parts[0];
}

// Kasa ana ekranında yandan açılan işlem detayı. Kabuk (Modal) DashboardPage'de; başlık pencerenin başlığıdır.
export default function TransactionDetailPanel({ transaction, onClose }: Props) {
    return (
        <div className="flex h-full flex-col">
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-6 pt-5 pb-4">
                <div className="min-w-0">
                    <ModalTitle className="font-serif text-heading font-bold text-foreground">
                        {transaction.tableName || 'Masa —'}
                    </ModalTitle>
                    <ModalDescription className="mt-1 text-label text-muted-foreground">
                        {[formatShortName(transaction.createdByUserName), `${transaction.itemCount} ürün`].filter(Boolean).join(' · ')}
                    </ModalDescription>
                </div>
                <Button variant="secondary" size="icon-touch" onClick={onClose} aria-label="Kapat" className="text-muted-foreground">
                    <X aria-hidden="true" />
                </Button>
            </div>

            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
                <section>
                    <h3 className="mb-2 text-label font-semibold text-muted-foreground">KDV kırılımı</h3>
                    <div className="flex items-center justify-between border-b border-dashed border-border pb-4 text-body">
                        <span className="font-medium text-foreground">Toplam KDV</span>
                        <span className="font-medium tabular-nums text-foreground">{formatAmount(transaction.taxAmount)} ₺</span>
                    </div>
                </section>

                <section>
                    <h3 className="mb-2 text-label font-semibold text-muted-foreground">Ödeme detayı</h3>
                    <ul className="space-y-2">
                        {transaction.details.map((d, i) => (
                            <li key={i} className="flex items-center gap-3 rounded-xl border border-border px-4 py-3">
                                <span className="shrink-0 rounded-md bg-muted px-2 py-1.5 text-xs font-medium tabular-nums text-muted-foreground">
                                    {formatTime(d.createdAt)}
                                </span>
                                <span className="flex-1 text-label text-muted-foreground">{d.itemCount} ürün</span>
                                <PaymentMethodBadge method={d.method} />
                                <span className="w-20 text-right font-serif text-body font-bold tabular-nums text-foreground">
                                    {formatPrice(d.amount)} ₺
                                </span>
                            </li>
                        ))}
                    </ul>
                </section>
            </div>

            <div className="flex shrink-0 items-center justify-between border-t border-dashed border-border px-6 py-5">
                <span className="font-semibold text-foreground">Toplam</span>
                <span className="font-serif text-heading font-bold tabular-nums text-foreground">
                    {formatPrice(transaction.amount)} ₺
                </span>
            </div>
        </div>
    );
}

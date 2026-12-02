import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { PaymentShellProps } from '@/pages/cashier/components/PaymentDialog';
import BottomSheet from './BottomSheet';

/**
 * Garson ödeme ekranının alttan açılan sayfası. Kasiyer ekranındaki ödeme penceresiyle (PaymentDialog) aynı
 * arayüzü taşır; Hesabı böl ve İndirim / İkram içerikleri ikisinde de aynı bileşendir.
 */
export default function PaymentSheet({ title, description, onClose, children, footer }: PaymentShellProps) {
    return (
        <BottomSheet label={title} onClose={onClose} footer={footer}>
            <div className="flex items-start justify-between gap-3 px-1 pb-2">
                <div className="min-w-0">
                    <h2 className="font-serif text-heading font-bold text-foreground">{title}</h2>
                    {description && <p className="mt-0.5 text-label text-muted-foreground">{description}</p>}
                </div>
                <Button variant="ghost" size="icon-touch" onClick={onClose} aria-label="Kapat" className="-mr-1 rounded-full text-muted-foreground">
                    <X aria-hidden="true" />
                </Button>
            </div>
            <div className="px-1 pb-2">{children}</div>
        </BottomSheet>
    );
}

import type { ReactNode } from 'react';
import { Modal, ModalHeader } from '@/components/ui/modal';

export interface PaymentShellProps {
    title: string;
    description?: string;
    onClose: () => void;
    children: ReactNode;
    /** Pencerenin altında sabit kalan düğmeler (Vazgeç / Uygula). */
    footer?: ReactNode;
}

/**
 * Ödeme ekranının ara pencereleri (İndirim / İkram Ekle, Hesabı Böl). Ödeme paneli z-80 katmanda açıldığı için
 * pencere onun üstünde (z-90) durur. Odak tuzağı, Escape ve ekran okuyucu davranışı ortak Modal'dan gelir.
 * Telefonda tam ekran, geniş ekranda ortada kart. Taslak kaybolmasın diye dışarı dokunma kapatmaz.
 */
export default function PaymentDialog({ title, description, onClose, children, footer }: PaymentShellProps) {
    return (
        <Modal onClose={onClose} closeOnOverlay={false} overlayClassName="z-90 bg-black/50 backdrop-blur-xs sm:p-4">
            <div className="flex h-dvh w-full max-w-lg flex-col bg-card text-card-foreground shadow-xl outline-none sm:h-auto sm:max-h-[90dvh] sm:rounded-2xl sm:border sm:border-border">
                <ModalHeader title={title} description={description} onClose={onClose} />
                <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
                {footer && <div className="shrink-0 border-t border-border px-6 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</div>}
            </div>
        </Modal>
    );
}

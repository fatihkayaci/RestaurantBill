import type { ReactElement, ReactNode } from 'react';
import { Dialog as DialogPrimitive } from 'radix-ui';
import { X } from 'lucide-react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { isToastTarget } from '@/lib/toastTarget';

interface ModalProps {
    open?: boolean;
    onClose: () => void;
    /** Arka plana tıklayınca kapansın mı (form kaybı riski olan pencerelerde false). */
    closeOnOverlay?: boolean;
    /**
     * Kaydedilmemiş değişiklik var: dışarı tıklama ve Escape kapatmaz, yalnız pencerenin Kapat / İptal düğmesi kapatır.
     * Form pencerelerinde `dirty={formDegisti}` verin (DESIGN.md "Pencere").
     */
    dirty?: boolean;
    /** Karartma katmanı: z-index, hizalama ve iç boşluk. Varsayılan bg-black/50, ortalanmış. */
    overlayClassName?: string;
    /**
     * `sheet`: sağdan açılan tam yükseklik panel (masa paneli, ödeme, işlem ayrıntısı). Kutuya da
     * `<ModalPanel variant="sheet">` verin; genişliği `className` ile (ör. `w-full md:w-190`).
     */
    variant?: 'center' | 'sheet';
    /** Tek bir öğe: pencerenin kutusu (tercihen <ModalPanel>). Radix içeriği olur (odak tuzağı, role="dialog", kaydırma kilidi). */
    children: ReactElement;
}

// Tüm pencerelerin ortak kabuğu. Davranış (Escape, odak, ekran okuyucu, dışarı tıklama) buradan gelir.
// Kutu için <ModalPanel> + <ModalHeader> + <ModalBody> + <ModalFooter> kullanın; elle "bg-white dark:bg-[#26221e]" kutusu yazmayın.
export function Modal({ open = true, onClose, closeOnOverlay = true, dirty = false, overlayClassName, variant = 'center', children }: ModalProps) {
    return (
        <DialogPrimitive.Root open={open} onOpenChange={next => { if (!next) onClose(); }}>
            <DialogPrimitive.Portal>
                <DialogPrimitive.Overlay
                    className={cn('fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50', variant === 'sheet' && SHEET_OVERLAY, overlayClassName)}
                >
                    <DialogPrimitive.Content
                        asChild
                        aria-describedby={undefined}
                        onInteractOutside={event => { if (!closeOnOverlay || dirty || isToastTarget(event.target)) event.preventDefault(); }}
                        onEscapeKeyDown={event => { if (dirty) event.preventDefault(); }}
                    >
                        {children}
                    </DialogPrimitive.Content>
                </DialogPrimitive.Overlay>
            </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
    );
}

// Sağdan açılan panel: karartma sağa yaslar, kutu tam yükseklik, köşesiz, sağdan kayarak gelir.
const SHEET_OVERLAY = 'items-stretch justify-end overflow-hidden bg-black/55 backdrop-blur-sm animate-in fade-in duration-200';
const SHEET_PANEL = 'm-0 h-dvh max-h-dvh max-w-full rounded-none border-y-0 border-r-0 animate-in slide-in-from-right duration-300';

export const ModalTitle = DialogPrimitive.Title;
export const ModalDescription = DialogPrimitive.Description;

const modalPanelVariants = cva(
    'relative mx-4 my-4 flex max-h-[calc(100dvh-2rem)] w-full flex-col overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-xl outline-none',
    {
        variants: {
            size: {
                sm: 'max-w-sm',
                md: 'max-w-md',
                lg: 'max-w-lg',
                xl: 'max-w-2xl',
            },
        },
        defaultVariants: { size: 'md' },
    }
);

interface ModalPanelProps extends VariantProps<typeof modalPanelVariants> {
    /** `sheet`: sağdan açılan panel (`<Modal variant="sheet">` ile birlikte). `size` yok sayılır; genişlik className'den. */
    variant?: 'center' | 'sheet';
    className?: string;
    children: ReactNode;
}

// Pencerenin kutusu: bg-card, rounded-2xl, gölge, ekrandan taşmaz (gövde kaydırılır).
export function ModalPanel({ size, variant = 'center', className, children, ...props }: ModalPanelProps) {
    // Radix Content asChild ile props (ref, role, aria-*) buraya iletir; hepsi kutuya geçer.
    return (
        <div {...props} className={cn(modalPanelVariants({ size }), variant === 'sheet' && SHEET_PANEL, className)}>
            {children}
        </div>
    );
}

interface ModalHeaderProps {
    title: ReactNode;
    description?: ReactNode;
    /** Verilirse sağ üstte 44 px "Kapat" düğmesi çizilir. */
    onClose?: () => void;
    /** Kaydederken kapatma kilitlenir. */
    closeDisabled?: boolean;
    className?: string;
}

export function ModalHeader({ title, description, onClose, closeDisabled, className }: ModalHeaderProps) {
    return (
        <div className={cn('flex shrink-0 items-start justify-between gap-3 border-b border-border px-6 pt-5 pb-4', className)}>
            <div className="min-w-0">
                <ModalTitle className="text-title font-semibold text-foreground">{title}</ModalTitle>
                {description && <ModalDescription className="mt-1 text-label text-muted-foreground">{description}</ModalDescription>}
            </div>
            {onClose && (
                <Button
                    variant="ghost"
                    size="icon-touch"
                    onClick={onClose}
                    disabled={closeDisabled}
                    aria-label="Kapat"
                    className="-mt-1.5 -mr-3 text-muted-foreground"
                >
                    <X aria-hidden="true" />
                </Button>
            )}
        </div>
    );
}

export function ModalBody({ className, children }: { className?: string; children: ReactNode }) {
    return <div className={cn('min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5', className)}>{children}</div>;
}

// Alt düğme satırı: sağda, ana eylem en sağda. Telefonda düğmeler tam genişlik alt alta (ana eylem üstte).
export function ModalFooter({ className, children }: { className?: string; children: ReactNode }) {
    return (
        <div className={cn('flex shrink-0 flex-col-reverse gap-2 border-t border-border px-6 py-4 sm:flex-row sm:items-center sm:justify-end sm:gap-3', className)}>
            {children}
        </div>
    );
}

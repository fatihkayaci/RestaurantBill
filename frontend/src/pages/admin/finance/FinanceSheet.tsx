import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Modal, ModalFooter, ModalPanel } from '@/components/ui/modal';

// Gelir & Gider formlarının sağdan açılan paneli (DESIGN.md "Sağdan açılan panel"): masaüstünde 440 px, telefonda tam ekran.
// Odak tuzağı, Escape, aria başlığı ve karartma Modal'dan gelir. Panel sayfada tek kabuk olarak durur; içerik değişince
// (ör. gider formundan tekrarlayan kalem formuna geçiş) yeniden kaymaz.

interface FinanceSheetProps {
    onClose: () => void;
    /** Kaydedilmemiş değişiklik: dışarı tıklama ve Escape kapatmaz, yalnız Kapat / Vazgeç kapatır. */
    dirty?: boolean;
    /** Başlık + gövde + alt düğmeler (ModalHeader, form gövdesi, FinanceSheetFooter). */
    children: ReactNode;
}

export function FinanceSheet({ onClose, dirty, children }: FinanceSheetProps) {
    return (
        <Modal variant="sheet" onClose={onClose} dirty={dirty}>
            <ModalPanel variant="sheet" className="w-full bg-background sm:w-110">
                {children}
            </ModalPanel>
        </Modal>
    );
}

/** Panel gövdesinin ortak sınıfı (form elemanına verilir; gövde kayar, başlık ve alt düğmeler sabit kalır). */
export const sheetBodyClass = 'min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5';

interface FinanceSheetFooterProps {
    /** Ana eylemin bağlı olduğu form (type="submit" form=…). */
    formId: string;
    submitLabel: ReactNode;
    saving?: boolean;
    /** Vazgeç düğmesi; `secondary` verilirse onun yerine o çizilir. */
    onCancel?: () => void;
    /** Vazgeç yerine ikincil eylem (ör. "Bu dönemi atla"); aynı boyutta çizilir. */
    secondary?: { label: ReactNode; onClick: () => void };
}

const footerButton = 'flex-1 max-sm:h-12 sm:flex-none';

// Alt düğmeler: telefonda yan yana, büyük (48 px) ve tam genişlik; masaüstünde sağa yaslı, ana eylem en sağda.
export function FinanceSheetFooter({ formId, submitLabel, saving, onCancel, secondary }: FinanceSheetFooterProps) {
    const second = secondary ?? (onCancel ? { label: 'Vazgeç', onClick: onCancel } : null);
    return (
        <ModalFooter className="flex-row gap-2 max-sm:pb-[max(1rem,env(safe-area-inset-bottom))]">
            {second && (
                <Button variant="secondary" size="lg" onClick={second.onClick} disabled={saving} className={footerButton}>
                    {second.label}
                </Button>
            )}
            <Button variant="primary" size="lg" type="submit" form={formId} loading={saving} className={footerButton}>
                {submitLabel}
            </Button>
        </ModalFooter>
    );
}

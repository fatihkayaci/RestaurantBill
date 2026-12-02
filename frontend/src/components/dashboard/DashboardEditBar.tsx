import type { ReactNode } from 'react';
import { Check, Move, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface Props {
    editing: boolean;
    onEditingChange: (editing: boolean) => void;
    onReset: () => void;
    disabled?: boolean;
    resetting?: boolean;
    /** Düzenleme açıkken "Varsayılana dön"ün önüne eklenen düğmeler. */
    extra?: ReactNode;
    size?: 'sm' | 'md';
}

// Panel başlığındaki düzen düğmeleri: "Düzenle" kartları sürüklenebilir yapar; açıkken sıfırlama ve "Bitti" görünür.
export default function DashboardEditBar({ editing, onEditingChange, onReset, disabled, resetting, extra, size = 'md' }: Props) {
    const buttonSize = size === 'md' ? 'lg' : 'default';

    if (!editing) {
        return (
            <Button variant="secondary" size={buttonSize} onClick={() => onEditingChange(true)} disabled={disabled}>
                <Move aria-hidden="true" />
                Düzenle
            </Button>
        );
    }

    return (
        <div className="flex flex-wrap items-center gap-2">
            <span role="status" className="text-xs text-muted-foreground">Kartları sürükleyerek sıralayın · dokunmatikte basılı tutun</span>
            {extra}
            <Button variant="secondary" size={buttonSize} onClick={onReset} loading={resetting}>
                {!resetting && <RotateCcw aria-hidden="true" />}
                {resetting ? 'Sıfırlanıyor…' : 'Varsayılana dön'}
            </Button>
            <Button variant="primary" size={buttonSize} onClick={() => onEditingChange(false)}>
                <Check aria-hidden="true" />
                Bitti
            </Button>
        </div>
    );
}

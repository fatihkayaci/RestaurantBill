import { Check, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { NativeSelect } from '@/components/ui/input';

// Haftalık saat formlarının (rezervasyon, online sipariş) ortak parçaları: 24 saat düğmesi, saat seçici, kopyala bağlantısı.

/** Günün "24 saat" düğmesi; açıkken seçili (koyu) çip. */
export function AllDayPill({ on, onToggle, ariaLabel }: { on: boolean; onToggle: (on: boolean) => void; ariaLabel: string }) {
    return (
        <Chip size="sm" selected={on} aria-label={ariaLabel} onClick={() => onToggle(!on)}>
            {on && <Check aria-hidden="true" />}
            24 saat
        </Chip>
    );
}

interface TimeSelectProps {
    label: string;
    ariaLabel: string;
    value: string;
    options: string[];
    onChange: (value: string) => void;
    /** Seçilemeyen saatler (ör. ilk saatten önceki son saatler). */
    isDisabled?: (time: string) => boolean;
    error?: boolean;
    errorId?: string;
}

/** Etiketli 24 saatlik saat listesi (tarayıcının ÖÖ/ÖS saat kutusu yerine). */
export function TimeSelect({ label, ariaLabel, value, options, onChange, isDisabled, error, errorId }: TimeSelectProps) {
    return (
        <label className="flex flex-col gap-1 sm:w-40">
            <span className="text-xs font-semibold text-muted-foreground">{label}</span>
            <NativeSelect
                size="sm"
                aria-label={ariaLabel}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? errorId : undefined}
                value={value}
                onChange={e => onChange(e.target.value)}
                className="tabular-nums"
            >
                {options.map(t => <option key={t} value={t} disabled={isDisabled?.(t)}>{t}</option>)}
            </NativeSelect>
        </label>
    );
}

/** Satırın sağındaki "Tüm günlere kopyala" bağlantısı. */
export function CopyToAllButton({ onClick }: { onClick: () => void }) {
    return (
        <Button variant="link" size="sm" onClick={onClick} className="ml-auto text-label font-semibold">
            <Copy aria-hidden="true" />
            Tüm günlere kopyala
        </Button>
    );
}

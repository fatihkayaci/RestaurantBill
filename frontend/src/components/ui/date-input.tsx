import { RbCalendar } from '@/components/icons';
import type { VariantProps } from 'class-variance-authority';
import { fieldControlVariants } from '@/components/ui/input';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

interface DateInputProps {
    /** YYYY-MM-DD (boş metin: seçilmedi). */
    value: string;
    onChange: (value: string) => void;
    min?: string;
    max?: string;
    /** Input ile aynı basamaklar: sm 36 (filtre çubuğu), default 40, touch 48. */
    size?: VariantProps<typeof fieldControlVariants>['size'];
    placeholder?: string;
    disabled?: boolean;
    name?: string;
    id?: string;
    'aria-invalid'?: boolean;
    'aria-describedby'?: string;
    'aria-label'?: string;
    required?: boolean;
    className?: string;
}

// Tarih alanı (DESIGN.md §6 Form, §7): tarayıcının <input type="date">'i ABD biçimi (12/02/2026) gösterebiliyor.
// Görünen metin formatDate ile Türkçe (02.12.2026); seçim yine tarayıcının kendi takvimiyle yapılır.
// Gerçek input görünmez halde üstte durur: tıklama/odak/klavye ona gider; Field'ın id ve aria'ları ona bağlanır.
export function DateInput({ value, onChange, min, max, size, placeholder = 'Tarih seçin', className, ...inputProps }: DateInputProps) {
    return (
        <div
            data-slot="date-input"
            className={cn(
                fieldControlVariants({ size }),
                'relative flex w-auto min-w-36 items-center gap-2 tabular-nums',
                'has-[input:focus-visible]:border-ring has-[input:focus-visible]:ring-3 has-[input:focus-visible]:ring-ring/30',
                'has-[input:disabled]:cursor-not-allowed has-[input:disabled]:opacity-50',
                'has-[input[aria-invalid=true]]:border-destructive has-[input[aria-invalid=true]]:ring-3 has-[input[aria-invalid=true]]:ring-destructive/20',
                className,
            )}
        >
            <RbCalendar className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span aria-hidden="true" className={cn(!value && 'text-muted-foreground')}>{value ? formatDate(value) : placeholder}</span>
            <input
                type="date"
                value={value}
                min={min}
                max={max}
                onChange={e => onChange(e.target.value)}
                onClick={e => {
                    try { e.currentTarget.showPicker?.(); } catch { /* eski tarayıcı: odak yeter */ }
                }}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
                {...inputProps}
            />
        </div>
    );
}

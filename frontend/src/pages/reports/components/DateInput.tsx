import { Calendar } from 'lucide-react';
import { fieldControlVariants } from '@/components/ui/input';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

interface DateInputProps {
    /** YYYY-MM-DD */
    value: string;
    onChange: (value: string) => void;
    min?: string;
    max?: string;
    id?: string;
    'aria-invalid'?: boolean;
    'aria-describedby'?: string;
    required?: boolean;
    className?: string;
}

// Tarih alanı: tarayıcının <input type="date">'i ABD biçimi (12/02/2026) gösterebiliyor (DESIGN.md §7).
// Görünen metin formatDate ile Türkçe (02.12.2026); seçim yine tarayıcının kendi takvimiyle yapılır.
// Gerçek input görünmez halde üstte durur: tıklama/odak/klavye ona gider, Field'ın id ve aria'ları ona bağlanır.
// Ortak bileşene alınması önerildi (rapor); şimdilik Raporlar'a özel.
export function DateInput({ value, onChange, min, max, className, ...inputProps }: DateInputProps) {
    return (
        <div
            className={cn(
                fieldControlVariants({ size: 'sm' }),
                'relative flex w-auto min-w-36 items-center gap-2 tabular-nums',
                'has-[input:focus-visible]:border-ring has-[input:focus-visible]:ring-3 has-[input:focus-visible]:ring-ring/30',
                className,
            )}
        >
            <Calendar className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span aria-hidden="true">{value ? formatDate(`${value}T00:00:00`) : 'Tarih seçin'}</span>
            <input
                type="date"
                value={value}
                min={min}
                max={max}
                onChange={e => onChange(e.target.value)}
                onClick={e => {
                    try { e.currentTarget.showPicker?.(); } catch { /* eski tarayıcı: odak yeter */ }
                }}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                {...inputProps}
            />
        </div>
    );
}

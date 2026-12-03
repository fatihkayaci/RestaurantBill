import { useId, type ReactNode } from 'react';
import { cardVariants, CardDescription, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

// Ayarlar sekmelerinin ortak kart/satır parçaları (önceden Online sipariş sayfasının içindeydi).

export function SettingsSkeleton() {
    return <Skeleton role="status" aria-label="Yükleniyor" className="h-64 rounded-xl" />;
}

// Form kartı: başlık form etiketi görünümünde (Field ile aynı), içerik satırlar.
export function SettingsCard({ title, children }: { title: string; children: ReactNode }) {
    return (
        <section className={cn(cardVariants({ padding: 'lg' }), 'gap-3')}>
            <h2 className="text-xs font-semibold tracking-widest uppercase text-muted-foreground">{title}</h2>
            {children}
        </section>
    );
}

// Başlıklı bölüm kartı (Restoranım, Marka ve site adresi): CardTitle + isteğe bağlı açıklama, altında alanlar.
export function SettingsSection({ title, description, children, className }: { title: string; description?: string; children: ReactNode; className?: string }) {
    return (
        <section className={cn(cardVariants({ padding: 'none' }), 'gap-4 p-4 sm:p-5', className)}>
            <div>
                <CardTitle>{title}</CardTitle>
                {description && <CardDescription className="mt-0.5">{description}</CardDescription>}
            </div>
            <div className="grid gap-4">{children}</div>
        </section>
    );
}

export function SettingsRow({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
    return (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3 first-of-type:border-t-0 first-of-type:pt-0">
            <div className="min-w-0 max-w-md">
                <p className="text-body font-semibold text-foreground">{label}</p>
                {hint && <p className="text-label text-muted-foreground">{hint}</p>}
            </div>
            {children}
        </div>
    );
}

export function NumberField({ label, hint, value, min, max, disabled, error, onChange }: {
    label: string; hint?: string; value: number; min: number; max: number; disabled?: boolean;
    /** Alanın altında kırmızı yazı (doğrulama yalnız toast'la yapılmaz). */
    error?: string;
    onChange: (value: number) => void;
}) {
    const errorId = useId();
    return (
        <SettingsRow label={label} hint={hint}>
            <div className="flex flex-col items-end gap-1">
                <Input
                    type="number"
                    inputMode="numeric"
                    size="sm"
                    min={min}
                    max={max}
                    value={Number.isFinite(value) ? value : ''}
                    disabled={disabled}
                    onChange={e => onChange(e.target.value === '' ? NaN : Number(e.target.value))}
                    aria-label={label}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? errorId : undefined}
                    className="w-28 tabular-nums"
                />
                {error && <p id={errorId} role="alert" className="max-w-56 text-right text-label text-rb-red">{error}</p>}
            </div>
        </SettingsRow>
    );
}

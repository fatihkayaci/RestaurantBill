import { AlertCircle, RotateCw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

// Ortak yükleniyor / hata durumları. Boş durum: ui/empty-state. Dördünü birlikte yöneten kalıp: ui/query-state (QueryState).
// Kural (DESIGN.md "Durumlar"): hata asla boş durum gibi görünmez. Hata kırmızı kenarlı kutu + "Tekrar dene";
// boş durum altın kesikli kart + "ekle" eylemi.
// size: "default" yönetim paneli (fare), "touch" garson / kasa / kurye / müşteri ekranı ("Tekrar dene" en az 44 px).

export type PageStateSize = 'default' | 'touch';

export function PageLoading({ label = 'Yükleniyor...', className }: { label?: string; className?: string }) {
    return (
        <div role="status" aria-live="polite" className={cn('flex h-64 items-center justify-center text-body text-muted-foreground', className)}>
            {label}
        </div>
    );
}

interface PageErrorProps {
    title?: string;
    message?: string;
    onRetry?: () => void;
    /** Tekrar denerken düğme kilitlenir. */
    retrying?: boolean;
    /** "touch": Tekrar dene 48 px (garson, kasa, müşteri). Varsayılan panel boyu 40 px. */
    size?: PageStateSize;
    className?: string;
}

// Yükleme hatasını "veri yok" boş durumundan ayırır: başlık, açıklama ve Tekrar dene.
export function PageError({
    title = 'Veriler yüklenemedi',
    message = 'Bağlantınızı kontrol edip tekrar deneyin.',
    onRetry,
    retrying,
    size = 'default',
    className,
}: PageErrorProps) {
    return (
        <div role="alert" className={cn('flex flex-col items-center justify-center gap-3 rounded-xl border border-rb-red/30 bg-rb-red-bg px-6 py-10 text-center', className)}>
            <AlertCircle className="h-6 w-6 text-rb-red" aria-hidden="true" />
            <div>
                <p className="text-body font-semibold text-foreground">{title}</p>
                <p className="mt-1 text-label text-muted-foreground">{message}</p>
            </div>
            {onRetry && (
                <Button variant="secondary" size={size === 'touch' ? 'touch' : 'lg'} onClick={onRetry} loading={retrying} className="mt-1">
                    {!retrying && <RotateCw aria-hidden="true" />}
                    Tekrar dene
                </Button>
            )}
        </div>
    );
}

/** Yeni adı: ErrorState. PageError ile aynı bileşen; ikisi de kullanılabilir. */
export const ErrorState = PageError;

interface InlineErrorProps {
    message?: string;
    onRetry?: () => void;
    retrying?: boolean;
    /** "touch": Tekrar dene 44 px (garson, kasa, kurye). Varsayılan panel boyu 32 px. */
    size?: PageStateSize;
    className?: string;
}

// Ekranda veri varken yenileme başarısız oldu (ya da sayfanın bir bölümü yüklenemedi): eski veri kalır, üstte ince şerit.
// "Yenilenemedi · Tekrar dene". Kasa özeti, garson masa detayı gibi canlı ekranlarda.
export function InlineError({ message = 'Son veriler alınamadı; gördüğünüz bilgi eski olabilir.', onRetry, retrying, size = 'default', className }: InlineErrorProps) {
    const touch = size === 'touch';
    return (
        <div role="alert" className={cn('flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-xl border border-rb-red/30 bg-rb-red-bg px-4', touch ? 'py-2' : 'py-2.5', className)}>
            <p className="flex min-w-0 items-center gap-2 text-body text-foreground">
                <AlertCircle className="size-4 shrink-0 text-rb-red" aria-hidden="true" />
                {message}
            </p>
            {onRetry && (
                <Button variant="secondary" size={touch ? 'default' : 'sm'} onClick={onRetry} loading={retrying} className={cn(touch && 'h-11 rounded-xl px-3.5')}>
                    {!retrying && <RotateCw aria-hidden="true" />}
                    Tekrar dene
                </Button>
            )}
        </div>
    );
}

import { AlertCircle, RotateCw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

// Ortak yükleniyor / hata durumları. Boş durum: ui/empty-state. Dördünü birlikte yöneten kalıp: ui/query-state (QueryState).
// Kural (DESIGN.md "Durumlar"): hata asla boş durum gibi görünmez. Hata kırmızı kenarlı kutu + "Tekrar dene";
// boş durum altın kesikli kart + "ekle" eylemi.

export function PageLoading({ label = 'Yükleniyor...', className }: { label?: string; className?: string }) {
    return (
        <div role="status" aria-live="polite" className={cn('flex h-64 items-center justify-center text-sm text-muted-foreground', className)}>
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
    className?: string;
}

// Yükleme hatasını "veri yok" boş durumundan ayırır: başlık, açıklama ve Tekrar dene.
export function PageError({
    title = 'Veriler yüklenemedi',
    message = 'Bağlantınızı kontrol edip tekrar deneyin.',
    onRetry,
    retrying,
    className,
}: PageErrorProps) {
    return (
        <div role="alert" className={cn('flex flex-col items-center justify-center gap-3 rounded-xl border border-rb-red/30 bg-rb-red-bg px-6 py-10 text-center', className)}>
            <AlertCircle className="h-6 w-6 text-rb-red" aria-hidden="true" />
            <div>
                <p className="text-sm font-semibold text-foreground">{title}</p>
                <p className="mt-1 text-sm text-rb-text-sub">{message}</p>
            </div>
            {onRetry && (
                <Button variant="secondary" size="touch" onClick={onRetry} loading={retrying} className="mt-1">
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
    className?: string;
}

// Ekranda veri varken yenileme başarısız oldu (ya da sayfanın bir bölümü yüklenemedi): eski veri kalır, üstte ince şerit.
// "Yenilenemedi · Tekrar dene". Kasa özeti, garson masa detayı gibi canlı ekranlarda.
export function InlineError({ message = 'Son veriler alınamadı; gördüğünüz bilgi eski olabilir.', onRetry, retrying, className }: InlineErrorProps) {
    return (
        <div role="alert" className={cn('flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-xl border border-rb-red/30 bg-rb-red-bg px-4 py-2.5', className)}>
            <p className="flex items-center gap-2 text-body text-foreground">
                <AlertCircle className="size-4 shrink-0 text-rb-red" aria-hidden="true" />
                {message}
            </p>
            {onRetry && (
                <Button variant="secondary" size="sm" onClick={onRetry} loading={retrying}>
                    {!retrying && <RotateCw aria-hidden="true" />}
                    Tekrar dene
                </Button>
            )}
        </div>
    );
}

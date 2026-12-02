import type { ReactNode } from 'react';
import { getApiErrorMessage } from '@/lib/apiError';
import type { LoaderState } from '@/lib/useLoader';
import { InlineError, PageError, type PageStateSize } from '@/components/ui/page-state';
import { SkeletonCards } from '@/components/ui/skeleton';

interface QueryStateProps {
    /** useLoader'ın döndürdüğü durum. Elle de verilebilir: { status, error, reload }. */
    state: Pick<LoaderState, 'status' | 'error' | 'reload'> & { refreshing?: boolean };
    /** Veri geldi ama liste boş mu? Boşsa `empty` çizilir. */
    isEmpty?: boolean;
    /** Boş durum (ui/empty-state EmptyState). Verilmezse boş listede de children çizilir. */
    empty?: ReactNode;
    /** Yükleme iskeleti; verilmezse kart ızgarası iskeleti. Sayfanın gerçek düzenine benzeyen iskelet verin. */
    loading?: ReactNode;
    /** Hata kutusunun başlığı: "Menü yüklenemedi". */
    errorTitle?: string;
    /** Garson / kasa / kurye ekranında "touch": Tekrar dene düğmeleri en az 44 px. */
    size?: PageStateSize;
    /** Veri: fonksiyon verilirse yalnız hazır olduğunda çalışır (henüz gelmemiş veriye dokunmaz). */
    children: ReactNode | (() => ReactNode);
}

/**
 * Yükleniyor / hata + tekrar dene / boş / veri: dört durumu tek yerde ayırır (DESIGN.md "Durumlar").
 * Hata ASLA boş durum gibi görünmez: istek başarısızsa "Henüz ürün yok" değil, kırmızı kutu + "Tekrar dene" çıkar.
 * Veri ekrandayken yenileme başarısız olursa veri kalır, üstüne ince hata şeridi gelir.
 */
export function QueryState({ state, isEmpty = false, empty, loading, errorTitle, size, children }: QueryStateProps) {
    const { status, error, reload, refreshing } = state;
    const render = () => (typeof children === 'function' ? (children as () => ReactNode)() : children);

    if (status === 'loading') return <>{loading ?? <SkeletonCards />}</>;

    if (status === 'error') {
        return (
            <PageError
                title={errorTitle ?? 'Veriler yüklenemedi'}
                message={getApiErrorMessage(error, 'Bağlantınızı kontrol edip tekrar deneyin.')}
                onRetry={() => void reload()}
                retrying={refreshing}
                size={size}
            />
        );
    }

    return (
        <>
            {error != null && <InlineError onRetry={() => void reload()} retrying={refreshing} size={size} />}
            {isEmpty && empty !== undefined ? empty : render()}
        </>
    );
}

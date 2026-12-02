import { useCallback, useEffect, useRef, useState } from 'react';

export type LoadStatus = 'loading' | 'error' | 'ready';

export interface LoaderState {
    /** loading: ilk yükleme (ya da hatadan sonra tekrar) · error: istek başarısız · ready: veri geldi (boş olabilir). */
    status: LoadStatus;
    /** Son hatanın kendisi (getApiErrorMessage ile metne çevrilebilir). */
    error: unknown;
    /** Veri ekrandayken arka planda yenileniyor. */
    refreshing: boolean;
    /** Yeniden yükler. Veri ekrandaysa onu silmez (refreshing), hatadaysa "loading"e döner. */
    reload: () => Promise<void>;
}

/**
 * Sayfa verisini yükleyen tek kalıp: yükleniyor / hata / hazır ayrımını tutar, "Tekrar dene" için reload verir.
 * Yükleyici veriyi kendi state'ine yazar (setProducts gibi); kanca yalnız durumu yönetir. Böylece sayfanın mevcut
 * state'i ve sonradan yaptığı güncellemeler (ekle/sil) olduğu gibi kalır.
 *
 *   const load = useLoader(async () => {
 *       const [p, c] = await Promise.all([productService.getAll(), categoryService.getAll()]);
 *       setProducts(p); setCategories(c);
 *   });
 *   <QueryState state={load} isEmpty={products.length === 0} empty={<EmptyState … />}>…</QueryState>
 *
 * `key` değişince (ör. şube ya da tarih aralığı) yeniden yükler. Hatalar yutulmaz: console'a da yazılır.
 */
export function useLoader(loader: () => Promise<unknown>, key: string | number = ''): LoaderState {
    const [status, setStatus] = useState<LoadStatus>('loading');
    const [error, setError] = useState<unknown>(null);
    const [refreshing, setRefreshing] = useState(false);
    const loaderRef = useRef(loader);
    const statusRef = useRef<LoadStatus>('loading');
    // Son başlatılan isteğin bileti: yenisi başlayınca ya da sayfadan çıkınca eskisinin sonucu yok sayılır.
    const ticketRef = useRef<{ cancelled: boolean } | null>(null);

    useEffect(() => { loaderRef.current = loader; });

    // Yalnız await'ten sonra state yazar (effect içinde eşzamanlı setState yok).
    const execute = useCallback(async (ticket: { cancelled: boolean }) => {
        if (ticketRef.current) ticketRef.current.cancelled = true;
        ticketRef.current = ticket;
        try {
            await loaderRef.current();
            if (ticket.cancelled) return;
            statusRef.current = 'ready';
            setStatus('ready');
            setError(null);
        } catch (err) {
            if (ticket.cancelled) return;
            console.error(err);
            setError(err);
            // Veri ekrandayken yenileme hatası: veri kalır, durum "ready" + error (QueryState ince şerit gösterir).
            if (statusRef.current !== 'ready') { statusRef.current = 'error'; setStatus('error'); }
        } finally {
            if (!ticket.cancelled) setRefreshing(false);
        }
    }, []);

    const reload = useCallback(async () => {
        if (statusRef.current === 'ready') setRefreshing(true);
        else { statusRef.current = 'loading'; setStatus('loading'); }
        await execute({ cancelled: false });
    }, [execute]);

    useEffect(() => {
        const ticket = { cancelled: false };
        // execute state'i yalnız await'ten sonra yazar; kural bunu ayırt edemiyor.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        void execute(ticket);
        return () => { ticket.cancelled = true; };
    }, [execute, key]);

    return { status, error, refreshing, reload };
}

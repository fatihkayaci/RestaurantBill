import { useCallback, useEffect, useRef, useState } from 'react';
import type { LoadStatus } from '@/lib/useLoader';
import type { ReportFilterParams } from '../types';

/**
 * Bir Raporlar sekmesinin verisini yönetir: sekme aktifken lazy çeker, aynı filtre
 * (tarih aralığı + şube) için tekrar sekmeye dönüldüğünde yeniden istek atmaz.
 *
 * Durum ayrımı (DESIGN.md "Durumlar"): istek başarısızsa sekme "0 ₺" değil hata gösterir.
 * Veri hangi filtreye aitse onunla birlikte tutulur; başka filtrenin verisi yeni aralığın rakamı gibi görünmez.
 * `state` doğrudan <QueryState state={…}> ile kullanılır.
 */
export function useReportTabData<T>(
    tabName: string,
    activeTab: string,
    filter: ReportFilterParams,
    fetchFn: (filter: ReportFilterParams) => Promise<T>,
) {
    const [result, setResult] = useState<{ key: string; data: T; updatedAt: Date } | null>(null);
    const [failure, setFailure] = useState<{ key: string; error: unknown } | null>(null);
    const [pendingKey, setPendingKey] = useState<string | null>(null);
    const filterKey = `${filter.from}|${filter.to}|${filter.branchId ?? ''}`;
    const loadedKeyRef = useRef<string | null>(null);
    // Son başlatılan isteğin numarası: filtre hızlı değişirse eski yanıt yenisinin üstüne yazılmaz.
    const requestRef = useRef(0);

    const load = useCallback((force: boolean) => {
        if (!force && loadedKeyRef.current === filterKey) return Promise.resolve();
        const requestId = ++requestRef.current;
        const key = filterKey;
        setPendingKey(key);
        return fetchFn(filter)
            .then(data => {
                if (requestId !== requestRef.current) return;
                setResult({ key, data, updatedAt: new Date() });
                setFailure(null);
                loadedKeyRef.current = key;
            })
            .catch(error => {
                if (requestId !== requestRef.current) return;
                console.error(error);
                setFailure({ key, error });
            })
            .finally(() => {
                if (requestId === requestRef.current) setPendingKey(null);
            });
        // eslint-disable-next-line react-hooks/exhaustive-deps -- filterKey already encodes filter's fields
    }, [filterKey, fetchFn]);

    useEffect(() => {
        if (activeTab === tabName) load(false);
    }, [activeTab, tabName, load]);

    const current = result?.key === filterKey ? result : null;
    const error = failure?.key === filterKey ? failure.error : null;
    const status: LoadStatus = current ? 'ready' : error != null && pendingKey !== filterKey ? 'error' : 'loading';

    const reload = useCallback(() => load(true), [load]);

    return {
        /** Yalnız geçerli filtrenin verisi; başka aralığın verisi döndürülmez. */
        data: current?.data ?? null,
        updatedAt: current?.updatedAt ?? null,
        load,
        /** QueryState için: yükleniyor / hata / hazır (+ yenileme hatası). */
        state: {
            status,
            error,
            refreshing: current !== null && pendingKey === filterKey,
            reload,
        },
    };
}

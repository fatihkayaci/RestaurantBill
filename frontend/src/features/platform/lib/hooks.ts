import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

/** Değer `delay` ms boyunca değişmezse güncellenir (arama kutuları). */
export function useDebouncedValue<T>(value: T, delay = 350): T {
    const [debounced, setDebounced] = useState(value);
    useEffect(() => {
        const handle = setTimeout(() => setDebounced(value), delay);
        return () => clearTimeout(handle);
    }, [value, delay]);
    return debounced;
}

export interface AsyncState<T> {
    data: T | undefined;
    error: unknown;
    /** Bu anahtar için yanıt henüz gelmedi (eski veri `data`'da durabilir). */
    loading: boolean;
    /** Yükleme durumuna geçerek yeniden çeker. */
    reload: () => void;
    /** Ekranı "yükleniyor"a çevirmeden arka planda yeniler (periyodik yenileme). */
    refresh: () => Promise<void>;
}

/**
 * Anahtar değişince `load`'u çağırır. Geç dönen eski yanıt yenisinin üstüne yazmaz.
 * Yükleniyor durumu state'te tutulmaz; "son tamamlanan istek bu anahtar mı?" sorusundan türetilir.
 */
export function useAsync<T>(key: string, load: () => Promise<T>): AsyncState<T> {
    const loadRef = useRef(load);
    useEffect(() => { loadRef.current = load; });

    const [tick, setTick] = useState(0);
    const fullKey = `${key}#${tick}`;
    const [data, setData] = useState<T | undefined>(undefined);
    const [done, setDone] = useState<{ key: string; error: unknown }>({ key: '', error: undefined });

    useEffect(() => {
        let ignore = false;
        loadRef.current().then(
            result => {
                if (ignore) return;
                setData(result);
                setDone({ key: fullKey, error: undefined });
            },
            error => {
                if (!ignore) setDone({ key: fullKey, error });
            },
        );
        return () => { ignore = true; };
    }, [fullKey]);

    const reload = useCallback(() => setTick(t => t + 1), []);
    const refresh = useCallback(async () => {
        try {
            setData(await loadRef.current());
        } catch {
            // Arka plan yenilemesi sessiz: ekrandaki veri kalır.
        }
    }, []);

    const loading = done.key !== fullKey;
    return { data, error: loading ? undefined : done.error, loading, reload, refresh };
}

/** Saniyede bir değil, verilen aralıkta güncellenen "şimdi" (göreli zamanlar için). */
export function useNow(intervalMs = 60000): number {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const id = setInterval(() => setNow(Date.now()), intervalMs);
        return () => clearInterval(id);
    }, [intervalMs]);
    return now;
}

// Hata grubu çözüldü/yeniden açıldı: kenar menüsündeki açık hata sayacı yenilensin.
export const ERRORS_CHANGED_EVENT = 'platform:errors-changed';
export const notifyErrorsChanged = () => window.dispatchEvent(new Event(ERRORS_CHANGED_EVENT));

/**
 * Liste filtreleri ve sayfa adreste (?q=&sayfa=) durur: detaydan geri dönünce liste aynı yerde açılır.
 * Değerler `replace` ile yazılır, tarayıcı geçmişi dolmaz.
 */
export function useUrlParams() {
    const [params, setParams] = useSearchParams();
    const get = useCallback((key: string, fallback = '') => params.get(key) ?? fallback, [params]);
    const set = useCallback((updates: Record<string, string | number | null | undefined>) => {
        setParams(prev => {
            const next = new URLSearchParams(prev);
            for (const [key, value] of Object.entries(updates)) {
                if (value === null || value === undefined || value === '') next.delete(key);
                else next.set(key, String(value));
            }
            return next;
        }, { replace: true });
    }, [setParams]);
    return { get, set };
}

export const PAGE_SIZE_DEFAULT = 25;

/** sayfa / adet parametrelerini sayı olarak okur. */
export function readPaging(get: (key: string, fallback?: string) => string) {
    const page = Math.max(1, Number(get('page', '1')) || 1);
    const pageSize = [25, 50, 100].includes(Number(get('size'))) ? Number(get('size')) : PAGE_SIZE_DEFAULT;
    return { page, pageSize };
}

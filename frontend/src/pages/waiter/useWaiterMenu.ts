import { useCallback, useEffect, useState } from 'react';
import { loadWaiterMenu, peekWaiterMenu, type WaiterMenu } from '@/features/products/api/waiterMenuCache';

const EMPTY_MENU: WaiterMenu = { categories: [], products: [], setMenus: [] };

export interface WaiterMenuState {
    menu: WaiterMenu;
    /** Önbellek boşken ilk yükleme (ya da hatadan sonra tekrar deneme) sürüyor. */
    loading: boolean;
    /** Hiç menü yokken yükleme başarısız: ekran "ürün yok" değil, hata + Tekrar dene gösterir. */
    error: unknown;
    reload: () => void;
}

/**
 * Menüyü önbellekten hemen verir, arkada tazeler.
 * loading yalnızca önbellek boşken ilk yüklemede true olur. Eski menü ekrandayken tazeleme hatası garsonu rahatsız etmez.
 */
export function useWaiterMenu(): WaiterMenuState {
    const [menu, setMenu] = useState<WaiterMenu | null>(peekWaiterMenu);
    const [error, setError] = useState<unknown>(null);
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        let alive = true;
        loadWaiterMenu()
            .then(fresh => { if (alive) { setMenu(fresh); setError(null); } })
            .catch(err => {
                if (!alive) return;
                console.error(err);
                // Eski menü ekrandaysa garsonu rahatsız etme; hiç menü yoksa hata durumu gösterilir.
                if (!peekWaiterMenu()) setError(err);
            });
        return () => { alive = false; };
    }, [attempt]);

    const reload = useCallback(() => {
        setError(null);
        setAttempt(a => a + 1);
    }, []);

    return { menu: menu ?? EMPTY_MENU, loading: menu === null && error == null, error, reload };
}

import { useEffect, useMemo, useState } from 'react';
import { loadWaiterMenu, peekWaiterMenu, type WaiterMenu } from '@/features/products/api/waiterMenuCache';
import type { DeliveryLine } from './types';

// Paket sipariş satırlarının görseli. Sipariş satırı (DeliveryLine) görsel taşımıyor; masalar ekranındaki gibi
// productId / setMenuId yüklü menüden eşlenir (garson menü önbelleği: doluysa hemen, boşsa bir kez çekilir).
// Menü alınamazsa ya da ürün artık satışta değilse görsel yok: çağıran nötr bir kutu gösterir.
export function useMenuImages(): (line: DeliveryLine) => string | undefined {
    const [menu, setMenu] = useState<WaiterMenu | null>(() => peekWaiterMenu());

    useEffect(() => {
        if (menu) return;
        let cancelled = false;
        loadWaiterMenu()
            .then(m => { if (!cancelled) setMenu(m); })
            .catch(() => { /* görsel yalnız süs; hata gösterilmez */ });
        return () => { cancelled = true; };
    }, [menu]);

    return useMemo(() => {
        const products = new Map<string, string>();
        const setMenus = new Map<string, string>();
        for (const p of menu?.products ?? []) if (p.imageUrl) products.set(p.id, p.imageUrl);
        for (const s of menu?.setMenus ?? []) if (s.imageUrl) setMenus.set(s.id, s.imageUrl);
        return (line: DeliveryLine) => line.setMenuId
            ? setMenus.get(line.setMenuId)
            : line.productId ? products.get(line.productId) : undefined;
    }, [menu]);
}

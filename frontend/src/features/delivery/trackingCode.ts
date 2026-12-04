// Paket siparişin takip kodu ("K7QM-2XRP"): onay/takip sayfası, "Siparişimi takip et" sayfası ve personel ekranı aynı
// biçimi kullanır. Alfabe sunucudakiyle (TrackingCode.Alphabet) aynı: 0/O/1/I/L yok.

export const TRACKING_CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const TRACKING_CODE_LENGTH = 8;
/** "Siparişimi takip et": kodla sipariş bulma sayfası (takip sayfası /siparis/takip/:token). */
export const ORDER_LOOKUP_PATH = '/siparis/takip';

export function trackingPath(token: string): string {
    return `/siparis/takip/${encodeURIComponent(token)}`;
}

/** Yazılan kodun yalnız geçerli karakterleri, büyük harfle ("k7qm-2x" → "K7QM2X"); en fazla 8. */
export function compactTrackingCode(value: string): string {
    return [...value.toUpperCase()]
        .filter(c => TRACKING_CODE_ALPHABET.includes(c))
        .join('')
        .slice(0, TRACKING_CODE_LENGTH);
}

/** Kod alanı için: yazarken 4. karakterden sonra tire eklenir ("K7QM2" → "K7QM-2"). */
export function formatTrackingCodeInput(value: string): string {
    const compact = compactTrackingCode(value);
    return compact.length > 4 ? `${compact.slice(0, 4)}-${compact.slice(4)}` : compact;
}

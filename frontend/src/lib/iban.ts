// Türkiye IBAN'ı: "TR" + 24 hane = 26 karakter, ISO 13616 mod-97 kontrolü. Sunucudaki TurkishIban ile aynı kural.
export const TR_IBAN_LENGTH = 26;

export function normalizeIban(value: string): string {
    return value.replace(/[\s-]/g, '').toUpperCase();
}

export function isValidTrIban(value: string): boolean {
    const iban = normalizeIban(value);
    if (iban.length !== TR_IBAN_LENGTH || !/^TR\d{24}$/.test(iban)) return false;
    const rearranged = iban.slice(4) + iban.slice(0, 4);
    const digits = rearranged.replace(/[A-Z]/g, c => String(c.charCodeAt(0) - 55));
    // Büyük sayı yerine parça parça mod 97.
    let remainder = 0;
    for (const ch of digits) remainder = (remainder * 10 + Number(ch)) % 97;
    return remainder === 1;
}

/** "TR33 0006 1005 1978 6457 8413 26" */
export function formatIban(value: string): string {
    return normalizeIban(value).replace(/(.{4})/g, '$1 ').trim();
}

// Ayarlar → Ödeme'deki IBAN notları; sunucudaki Branch.IbanPaymentNoteMaxLength / IbanTransferDescriptionMaxLength ile aynı.
export const IBAN_PAYMENT_NOTE_MAX = 300;
export const IBAN_TRANSFER_DESCRIPTION_MAX = 140;

/** Havale açıklaması şablonunun yer tutucuları: {masa} → masa adı, {siparis} (ya da {sipariş}) → sipariş numarası. */
export const TRANSFER_PLACEHOLDERS = ['{masa}', '{siparis}'] as const;

export interface TransferContext {
    /** Masa adı; paket siparişte "Paket" gibi bir karşılık. Boş olabilir. */
    masa?: string | null;
    /** Sipariş numarası/kısa kodu ("ABC123", "12"). Boş olabilir. */
    siparis?: string | null;
}

/** Şablon sipariş numarası bekliyor mu (paket siparişte numara gönderimden sonra belli olur). */
export function templateNeedsOrder(template: string | null | undefined): boolean {
    return /\{sipari[sş]\}/i.test(template ?? '');
}

/**
 * Yöneticinin havale açıklaması şablonunu doldurur ("Ad Soyad - {masa}" → "Ad Soyad - Masa 5"). Şablon boşsa ya da
 * doldurulunca boş kalıyorsa ekranın otomatik açıklaması (fallback) kullanılır.
 */
export function resolveTransferDescription(template: string | null | undefined, context: TransferContext, fallback: string): string {
    const raw = (template ?? '').trim();
    if (!raw) return fallback;
    const resolved = raw
        .replace(/\{masa\}/gi, (context.masa ?? '').trim())
        .replace(/\{sipari[sş]\}/gi, (context.siparis ?? '').trim())
        .replace(/\s{2,}/g, ' ')
        .trim();
    return resolved || fallback;
}

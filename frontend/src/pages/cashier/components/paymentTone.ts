/**
 * Ödeme ekranının ortak iç bileşenleri (Hesabı Böl, İndirim / İkram, yöntem panelleri) iki ekranda çizilir:
 * admin: kasiyer/yönetici paneli · waiter: garson telefonu (≥44px dokunma).
 * Renkler iki ekranda aynı (DESIGN.md): seçili = koyu (bg-selected), ana onay = altın (primary). Yalnız boyutlar ayrışır.
 */
export type PaymentTone = 'admin' | 'waiter';

export const TONE: Record<PaymentTone, {
    /** Seçili sekme/segment. */
    on: string;
    /** Ana onay düğmesi (Uygula, Seçilenleri al). */
    primary: string;
    /** Segment, küçük giriş ve adım düğmelerinin yüksekliği: iki ekranda da en az 44 px (kasa da dokunmatik). */
    control: string;
    step: string;
}> = {
    admin: { on: 'bg-selected text-selected-foreground', primary: 'bg-primary text-primary-foreground', control: 'h-11', step: 'h-11 w-11' },
    waiter: { on: 'bg-selected text-selected-foreground', primary: 'bg-primary text-primary-foreground', control: 'h-11', step: 'h-11 w-11' },
};

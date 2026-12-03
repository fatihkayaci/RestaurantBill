import { createContext, useContext, useEffect } from 'react';
import { type LucideIcon } from 'lucide-react';
import { RbCalendarCheck, RbClock, RbCourier, RbCreditCard, RbQrCode, RbStore } from '@/components/icons';

// Ayarlar sayfasının bölümleri (soldaki ikonlu liste). Adres: /admin/settings?sekme=<anahtar>[&bolum=<alt bölüm>]
// Anahtarlar eski bağlantılar bozulmasın diye aynı kaldı; yalnızca adlar ve açıklamalar değişti.
export const SETTINGS_TABS = [
    { key: 'restoran', label: 'Restoranım', icon: RbStore, hint: 'Ad, adres, iletişim, site adresi',
      intro: 'Restoranın adı, adresi, iletişim bilgileri ve site adresi.' },
    { key: 'saatler', label: 'Çalışma saatleri', icon: RbClock, hint: 'Restoranın açık olduğu saatler',
      intro: 'Sitede ve QR menüde "Açık / Kapalı" bu saatlere göre yazar.' },
    { key: 'odeme', label: 'Ödeme', icon: RbCreditCard, hint: 'IBAN ile ödeme',
      intro: 'Müşterilerin havale/EFT ile ödeyebilmesi için IBAN bilgileri.' },
    { key: 'qr', label: 'QR menü', icon: RbQrCode, hint: "Masadaki QR'da neler görünsün",
      intro: 'Müşteri masadaki QR kodu okutunca açılan menünün düğmeleri ve bölümleri.' },
    { key: 'online', label: 'Paket sipariş', icon: RbCourier, hint: 'Online sipariş, gel al, teslimat',
      intro: 'Siteden paket sipariş alma, sipariş saatleri ve teslimat bölgeleri.' },
    { key: 'rezervasyon', label: 'Rezervasyon', icon: RbCalendarCheck, hint: 'Online rezervasyon ve kuralları',
      intro: 'Siteden rezervasyon alınsın mı, hangi saatlerde ve hangi kurallarla?' },
] as const satisfies readonly { key: string; label: string; icon: LucideIcon; hint: string; intro: string }[];

export type SettingsTabKey = typeof SETTINGS_TABS[number]['key'];

export const isSettingsTab = (value: string | null): value is SettingsTabKey =>
    SETTINGS_TABS.some(t => t.key === value);

/** Ayarlar sayfasında bir sekmenin (ve isteğe bağlı alt bölümünün) adresi. */
export function settingsPath(sekme: SettingsTabKey, bolum?: string): string {
    const params = new URLSearchParams({ sekme });
    if (bolum) params.set('bolum', bolum);
    return `/admin/settings?${params.toString()}`;
}

// Sekme değiştirirken "kaydedilmemiş değişiklik" uyarısı için: her form kendi kirli durumunu bildirir.
// Sağlayıcı yoksa (form başka yerde kullanılırsa) hiçbir şey yapmaz.
export const SettingsDirtyContext = createContext<(key: string, dirty: boolean) => void>(() => {});

export function useSettingsDirty(key: string, dirty: boolean) {
    const report = useContext(SettingsDirtyContext);
    useEffect(() => {
        report(key, dirty);
        return () => report(key, false);
    }, [report, key, dirty]);
}

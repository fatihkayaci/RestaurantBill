import type { LayoutParts } from '../registry';
import SadeHome from './SadeHome';
import SadeMenu from './SadeMenu';
import SadeAbout from './SadeAbout';
import SadeContact from './SadeContact';
import SadeReservation from './SadeReservation';
import { SadeFooter, SadeHeader } from './SadeFrame';

// Sade tasarımının kendi düzeni ("dergi"): tek sütun ağırlıklı editoryal akış, ince serif başlıklar, az ama büyük
// fotoğraf, menü fiyatları tipografik liste. Mekân ortak sayfada kalır (renkler Sade paletinden).
//
// Masa QR ve paket sipariş menüsünü de aynı tipografik listeye bağlamak için (ana oturum; ortak dosyalar):
//   1. designTraits.ts: `MenuVariant`'a 'sade' ekle; TRAITS'e `sade: { menuVariant: 'sade' }`.
//   2. delivery/DeliveryMenu.tsx: `variant` tipine 'sade' ekle ve gövdenin başında (hook'lardan ÖNCE, koşulsuz
//      çağrı sırası bozulmasın diye ayrı bileşen olarak) `if (variant === 'sade') return <SadeMenuList {...props} />;`
//      (`import SadeMenuList from '../site/designs/sade/SadeMenuList'`; girdileri DeliveryMenu ile birebir aynı).
// Bileşenler function bildirimi olmalı (modüller döngülü).
export function sadeLayout(): LayoutParts {
    return {
        Home: SadeHome, Menu: SadeMenu, About: SadeAbout, Contact: SadeContact, Reservation: SadeReservation,
        Header: SadeHeader, Footer: SadeFooter,
    };
}

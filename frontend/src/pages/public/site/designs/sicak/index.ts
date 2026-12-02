import type { LayoutParts } from '../registry';
import SicakHome from './SicakHome';
import SicakMenu from './SicakMenu';
import SicakAbout from './SicakAbout';
import SicakContact from './SicakContact';
import SicakReservation from './SicakReservation';
import { SicakFooter, SicakHeader } from './SicakFrame';
import { SICAK_CSS } from './sicakCss';

// Sıcak tasarımının kendi düzeni (ev yemeği / mahalle kafesi): dantel kenarlı tabaklar, dalgalı ayraçlar, tente kenarlı
// üst menü, koyu "ocak" alt bilgi. Yazılmayan parça (Mekân) ortak bileşene düşer; renkler Sıcak paletinden.
// Bileşenler function bildirimi olmalı (modüller döngülü).
export function sicakLayout(): LayoutParts {
    return {
        Home: SicakHome, Menu: SicakMenu, About: SicakAbout, Contact: SicakContact, Reservation: SicakReservation,
        Header: SicakHeader, Footer: SicakFooter,
        flowCss: SICAK_CSS,
    };
}

import type { LayoutParts } from '../registry';
import RenkliHome from './RenkliHome';
import RenkliMenu from './RenkliMenu';
import RenkliAbout from './RenkliAbout';
import RenkliContact from './RenkliContact';
import RenkliReservation from './RenkliReservation';
import { RenkliFooter, RenkliHeader } from './RenkliFrame';

// Renkli ve sıcak tasarımının kendi düzeni (afiş / mahalle lokantası, kutu kutu bento): yazılan parçalar burada döner;
// yazılmayan parça (Mekân) ortak bileşene düşer. Bileşenler function bildirimi olmalı (modüller döngülü).
export function renkliLayout(): LayoutParts {
    return {
        Home: RenkliHome, Menu: RenkliMenu, About: RenkliAbout, Contact: RenkliContact, Reservation: RenkliReservation,
        Header: RenkliHeader, Footer: RenkliFooter,
    };
}

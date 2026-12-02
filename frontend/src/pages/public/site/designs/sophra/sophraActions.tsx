import { canReserveOnline, type PublicSite } from '@/features/customerSite/types';
import type { MobileAction } from '../../siteActions';
import { telHref } from '../../siteTheme';
import { CalendarGlyph, MenuGlyph, PhoneGlyph } from './SophraIcons';

// Sophra sayfalarının telefon alt çubuğu (ana sayfa, Hakkımızda, Mekân, İletişim).

/** Telefonun alt çubuğu: Ara, Menü; rezervasyon açıksa ana düğme "Rezervasyon" (değilse Menü ana düğme). */
export function mobileActions(site: PublicSite): MobileAction[] {
    const actions: MobileAction[] = [];
    const reserve = canReserveOnline(site);
    if (site.phone) actions.push({ key: 'ara', label: 'Ara', icon: <PhoneGlyph className="h-[18px] w-[18px]" />, href: telHref(site.phone) });
    actions.push({ key: 'menu', label: 'Menü', icon: <MenuGlyph className="h-[18px] w-[18px]" />, to: '/menu', primary: !reserve });
    if (reserve) actions.push({ key: 'rez', label: 'Rezervasyon', icon: <CalendarGlyph className="h-[18px] w-[18px]" />, to: '/rezervasyon', primary: true });
    return actions;
}

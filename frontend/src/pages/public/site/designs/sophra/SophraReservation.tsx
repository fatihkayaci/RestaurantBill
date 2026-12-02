import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { canReserveOnline } from '@/features/customerSite/types';
import { RESERVATION_LOOKUP_PATH } from '@/features/customerSite/reservationCode';
import { cn } from '@/lib/utils';
import ReservationFlow from '../../ReservationFlow';
import { SitePage } from '../../SiteFrame';
import { telHref } from '../../siteTheme';
import { restaurantName, useMyReservations } from '../../useSite';
import { ExternalHint } from '../../siteEdit';
import { editExternal, useSiteEdit } from '../../siteEditContext';
import type { DesignPageProps } from '../registry';
import { ArrowGlyph, PhoneGlyph } from './SophraIcons';
import { SOPHRA_CSS, spButton, spWrap } from './sophraParts';
import { SophraEmpty, SophraPageHero, spHeroLead } from './SophraPageParts';

// Sophra · Rezervasyon. Koyu sayfa kapağı ("Masanızı ayırtın", kısa açıklama, "Rezervasyonumu sorgula"). Altında ortak
// rezervasyon akışı (ReservationFlow; kendi adımları, özeti ve "Bilmeniz gerekenler" kutusu var). Ana sayfadaki hızlı seçici seçimi ?tarih&saat&kisi ile gelir.
// Rezervasyon kapalıysa kısa bilgi kartı ve telefon.

export default function SophraReservation({ site }: DesignPageProps) {
    const { mine, add } = useMyReservations();
    const [params] = useSearchParams();
    const navigate = useNavigate();
    const edit = useSiteEdit();
    const textX = editExternal(edit, 'reservationText');
    const name = restaurantName(site);
    const open = canReserveOnline(site);
    const c = site.site;

    const hero = (
        <SophraPageHero id="sp-rz-baslik" eyebrow="Rezervasyon" title="Masanızı ayırtın"
            lead={open && (
                <p {...textX} className={cn(spHeroLead, textX.className)}>
                    Gününüzü, saatinizi ve masanızı seçin; talebiniz restorana iletilir, onaylanınca masanız sizi bekler.
                </p>
            )}
            photo={c.reservationHeroUrl || c.coverImageUrl} target="photo:hero-rezervasyon" label="Rezervasyon kapağı"
            ownPhoto={Boolean(c.reservationHeroUrl)} emptyHint="+ Rezervasyon kapağı seç"
            actions={open && !edit && (
                <Link to={RESERVATION_LOOKUP_PATH} className={cn(spButton.ghost, 'min-h-11 px-5 text-[14px]')}>Rezervasyonumu sorgula<ArrowGlyph /></Link>
            )} />
    );

    if (!open) {
        return (
            <SitePage site={site} current="rezervasyon">
                <style>{SOPHRA_CSS}</style>
                <main className="flex flex-1 flex-col">
                    {hero}
                    <SophraEmpty label="Rezervasyon" text="Online rezervasyon şu an alınmıyor.">
                        {site.phone && (
                            <a href={telHref(site.phone)} className={cn(spButton.outline, 'tabular-nums')}><PhoneGlyph className="h-[18px] w-[18px]" />Masa için arayın: {site.phone}</a>
                        )}
                    </SophraEmpty>
                </main>
            </SitePage>
        );
    }

    const date = params.get('tarih');
    const time = params.get('saat');
    const partySize = Number(params.get('kisi'));
    const valid = date && /^\d{4}-\d{2}-\d{2}$/.test(date) && time && /^\d{2}:\d{2}$/.test(time) && partySize > 0;
    const initial = valid ? { date, time, partySize } : undefined;

    return (
        <SitePage site={site} current="rezervasyon">
            <style>{SOPHRA_CSS}</style>
            <main className="flex flex-1 flex-col">
                {hero}
                <ExternalHint source="reservation">
                    <div className={cn(spWrap, 'flex flex-1 flex-col px-2 pb-10 pt-6 leading-normal text-[var(--site-text)] sm:pt-8')}>
                        <ReservationFlow
                            // Hızlı seçiciden yeni bir seçimle gelinirse akış o seçimle baştan kurulur.
                            key={params.toString()}
                            site={site}
                            restaurantName={name}
                            mine={mine}
                            onSent={add}
                            onClose={() => navigate('/')}
                            initial={initial}
                            embedded
                        />
                    </div>
                </ExternalHint>
            </main>
        </SitePage>
    );
}

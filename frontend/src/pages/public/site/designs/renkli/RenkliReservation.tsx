import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { canReserveOnline, formatDuration } from '@/features/customerSite/types';
import { RESERVATION_LOOKUP_PATH } from '@/features/customerSite/reservationCode';
import { cn } from '@/lib/utils';
import ReservationFlow from '../../ReservationFlow';
import { PageEmpty, SitePage } from '../../SiteFrame';
import { serif } from '../../siteParts';
import { telHref } from '../../siteTheme';
import { restaurantName, useMyReservations } from '../../useSite';
import { ExternalHint } from '../../siteEdit';
import { editExternal, useSiteEdit } from '../../siteEditContext';
import type { DesignPageProps } from '../registry';
import { reservationChoice } from '../meyhane/meyhaneParts';
import { Burst, OpenTag, PhoneGlyph, PosterHero, PosterTitle } from './RenkliBits';
import { rkButton, rkLink, rkRound, rkTone, type RkTone } from './renkliParts';

// "Renkli ve sıcak" rezervasyon sayfası: afiş kapağı ("Masa ayırtın"), kuralların gerçek ayarlardan gelen patlama
// rozetleri (masada kalma, online en çok kaç kişi, kaç gün ileri) ve krem büyük blokta rezervasyon akışı (ortak
// ReservationFlow). Altında kalabalık sofra için telefon satırı. Ana sayfadaki seçim ?tarih&saat&kisi ile gelir.
// Rezervasyon kapalıysa kısa bilgi ve telefon.

const FACT_TONES: RkTone[] = ['mustard', 'card', 'accent'];

export default function RenkliReservation({ site }: DesignPageProps) {
    const { mine, add } = useMyReservations();
    const [params] = useSearchParams();
    const navigate = useNavigate();
    const edit = useSiteEdit();
    const textX = editExternal(edit, 'reservationText');
    const name = restaurantName(site);
    const open = canReserveOnline(site);

    const rules = site.reservation;
    const facts: { key: string; label: string; value: string }[] = [];
    if (open && rules.durationMinutes > 0) facts.push({ key: 'sure', label: 'masada', value: formatDuration(rules.durationMinutes) });
    if (open && rules.maxPartySize > 0) facts.push({ key: 'kisi', label: 'online en çok', value: `${rules.maxPartySize} kişi` });
    if (open && rules.maxDaysAhead > 0) facts.push({ key: 'gun', label: 'ileri tarih', value: `${rules.maxDaysAhead} gün` });

    const hero = (
        <PosterHero id="rk-rz" kicker={name} heading={<PosterTitle id="rk-rz">Masa ayırtın</PosterTitle>}
            lead={open ? <p {...textX} className={cn('m-0', textX.className)}>Gün, saat ve kişi sayısını seçin; talebiniz restorana gider, onaylanınca masanız hazır.</p> : undefined}
            photo={{ url: site.site.reservationHeroUrl || undefined, target: 'photo:hero-rezervasyon', label: 'Rezervasyon kapağı', emptyHint: '+ Rezervasyon kapağı seç' }}>
            <div className="flex flex-wrap items-center gap-3">
                <OpenTag site={site} tone="card" />
                {open && !edit && <Link to={RESERVATION_LOOKUP_PATH} className={rkLink}>Rezervasyonumu sorgula</Link>}
            </div>
        </PosterHero>
    );

    if (!open) {
        return (
            <SitePage site={site} current="rezervasyon">
                <main className="flex flex-1 flex-col">
                    {hero}
                    <PageEmpty label="Rezervasyon" text="Online rezervasyon şu an alınmıyor.">
                        {site.phone && <a href={telHref(site.phone)} className={rkButton.accent}><PhoneGlyph className="h-5 w-5" />Ara: {site.phone}</a>}
                    </PageEmpty>
                </main>
            </SitePage>
        );
    }

    return (
        <SitePage site={site} current="rezervasyon">
            <main className="flex flex-1 flex-col">
                {hero}
                <ExternalHint source="reservation">
                    <div className="mx-auto flex w-full max-w-[920px] flex-col gap-6 px-3 pb-16 pt-6 sm:px-5 sm:pb-20 sm:pt-8">
                        {facts.length > 0 && (
                            <ul aria-label="Rezervasyon kuralları" className="m-0 flex list-none flex-wrap items-center justify-center gap-3 p-0 sm:gap-5">
                                {facts.map((f, i) => (
                                    <li key={f.key} className="flex">
                                        <Burst tone={FACT_TONES[i % FACT_TONES.length]} tilt={i % 2 ? 8 : -8} className="h-[96px] w-[96px] sm:h-[128px] sm:w-[128px]">
                                            <span className={cn(serif, 'text-[18px] leading-none sm:text-[24px]')}>{f.value}</span>
                                            <span className="mt-1 text-[10px] font-extrabold sm:text-[12px]">{f.label}</span>
                                        </Burst>
                                    </li>
                                ))}
                            </ul>
                        )}
                        <div className={cn('min-w-0 p-2 leading-normal sm:p-6', rkRound, rkTone.card)}>
                            <ReservationFlow
                                // Ana sayfadan yeni bir seçimle gelinirse akış o seçimle baştan kurulur.
                                key={params.toString()}
                                site={site}
                                restaurantName={name}
                                mine={mine}
                                onSent={add}
                                onClose={() => navigate('/')}
                                initial={reservationChoice(params)}
                                embedded
                            />
                        </div>
                        {site.phone && (
                            <p className={cn('m-0 flex flex-col gap-2 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6', rkRound, rkTone.mustard)}>
                                <span className="text-[17px] font-bold">Daha kalabalık bir sofra ya da özel bir gün mü?</span>
                                <a href={telHref(site.phone)} className={cn(rkLink, 'whitespace-nowrap')}>Arayın: {site.phone}</a>
                            </p>
                        )}
                    </div>
                </ExternalHint>
            </main>
        </SitePage>
    );
}

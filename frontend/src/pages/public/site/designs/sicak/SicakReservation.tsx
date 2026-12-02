import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { canReserveOnline, formatDuration } from '@/features/customerSite/types';
import { RESERVATION_LOOKUP_PATH } from '@/features/customerSite/reservationCode';
import { cn } from '@/lib/utils';
import ReservationFlow from '../../ReservationFlow';
import { PageEmpty, SitePage } from '../../SiteFrame';
import { serif } from '../../siteParts';
import { telHref } from '../../siteTheme';
import { restaurantName, useMyReservations } from '../../useSite';
import { EditableBlock, ExternalHint } from '../../siteEdit';
import { editExternal, useSiteEdit } from '../../siteEditContext';
import type { DesignPageProps } from '../registry';
import { reservationChoice } from '../meyhane/meyhaneParts';
import { ScallopPlate, SteamMark, TodayChip, Wave } from './SicakBits';
import { scDisplay, scLink, scWrap } from './sicakUi';

// Sıcak rezervasyon sayfası: şeftali kapakta "Masanızı ayıralım", kısa açıklama, bugünün saati ve sorgulama bağlantısı;
// yanında rezervasyon kapağı dantel tabakta (yoksa buğulu tencere). Kapağın altı dalga. Altında iki sütun: solda ortak
// rezervasyon akışı yumuşak köşeli kartta, sağda (telefonda altta) "Bilmeniz gerekenler" tarif kartı: masada kalma
// süresi, online en kalabalık grup, ileri tarih (gerçek ayarlardan) ve telefon. Rezervasyon kapalıysa telefon.

export default function SicakReservation({ site }: DesignPageProps) {
    const { mine, add } = useMyReservations();
    const [params] = useSearchParams();
    const navigate = useNavigate();
    const edit = useSiteEdit();
    const textX = editExternal(edit, 'reservationText');
    const name = restaurantName(site);
    const open = canReserveOnline(site);
    const photo = site.site.reservationHeroUrl;

    const hero = (
        <section aria-labelledby="sc-rz" className="bg-[var(--site-cover-bg)] text-[var(--site-on-cover)]">
            <div className={cn(scWrap, 'grid items-center gap-8 pb-8 pt-10 sm:pt-14 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] md:pb-12')}>
                <div className="flex min-w-0 flex-col items-start gap-5">
                    <h1 id="sc-rz" className={cn(scDisplay, 'max-w-[11ch] text-[50px] sm:text-[78px] md:text-[90px]')}>Masanızı ayıralım</h1>
                    {open && (
                        <p {...textX} className={cn('m-0 max-w-[44ch] text-[18px] leading-snug text-[var(--site-sub)] sm:text-[20px]', textX.className)}>
                            Gününüzü, saatinizi ve masanızı seçin; talebiniz restorana iletilir, onaylanınca masanız sizi bekler.
                        </p>
                    )}
                    <TodayChip site={site} />
                    {open && !edit && <Link to={RESERVATION_LOOKUP_PATH} className={scLink}>Rezervasyonumu sorgula</Link>}
                </div>
                <div className="mx-auto w-full max-w-[220px] md:max-w-[320px]">
                    <EditableBlock target="photo:hero-rezervasyon" label="Rezervasyon kapağı" chip="Fotoğrafı değiştir" className="rounded-full">
                        <ScallopPlate image={photo} drawing="pot" eager className="w-full -rotate-[5deg]" />
                    </EditableBlock>
                </div>
            </div>
            <Wave top="var(--site-cover-bg)" bottom="var(--site-bg)" />
        </section>
    );

    if (!open) {
        return (
            <SitePage site={site} current="rezervasyon">
                <main className="flex flex-1 flex-col">
                    {hero}
                    <PageEmpty label="Rezervasyon" text="Online rezervasyon şu an alınmıyor.">
                        {site.phone && (
                            <p className="m-0 text-[var(--site-sub)]">
                                Masa ayırtmak için arayın: <a href={telHref(site.phone)} className="inline-flex min-h-11 items-center whitespace-nowrap font-bold text-[var(--site-text)]">{site.phone}</a>
                            </p>
                        )}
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
                    <div className={cn(scWrap, 'grid items-start gap-10 pb-24 pt-8 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-12')}>
                        <div className="min-w-0 rounded-[28px] bg-[var(--site-card)] p-2 leading-normal text-[var(--site-text)] shadow-[inset_0_0_0_1px_var(--site-border),0_30px_60px_-44px_color-mix(in_srgb,var(--site-text)_60%,transparent)] sm:p-6">
                            <ReservationFlow
                                // Bağlantıdan yeni bir seçimle gelinirse akış o seçimle baştan kurulur.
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
                        <Notes site={site} />
                    </div>
                </ExternalHint>
            </main>
        </SitePage>
    );
}

/** "Bilmeniz gerekenler": gerçek ayarlardan (masada kalma süresi, en kalabalık grup, ileri tarih) tarif kartı ve telefon. */
function Notes({ site }: DesignPageProps) {
    const rules = site.reservation;
    const facts: { key: string; label: string; value: string }[] = [];
    if (rules.durationMinutes > 0) facts.push({ key: 'sure', label: 'Masada kalma', value: formatDuration(rules.durationMinutes) });
    if (rules.maxPartySize > 0) facts.push({ key: 'kisi', label: 'Online en çok', value: `${rules.maxPartySize} kişi` });
    if (rules.maxDaysAhead > 0) facts.push({ key: 'gun', label: 'İleri tarih', value: `${rules.maxDaysAhead} gün` });
    return (
        <aside aria-labelledby="sc-bilgi" className="flex flex-col gap-5 rounded-[24px] border-2 border-dashed border-[color-mix(in_srgb,var(--site-accent)_45%,var(--site-card))] bg-[var(--site-card)] p-6 lg:sticky lg:top-28">
            <div className="flex items-center gap-3">
                <SteamMark className="h-9 w-9" />
                <h2 id="sc-bilgi" className={cn(serif, 'm-0 text-[24px] leading-none')}>Bilmeniz gerekenler</h2>
            </div>
            {facts.length > 0 && (
                <dl className="m-0 flex flex-col">
                    {facts.map(f => (
                        <div key={f.key} className="flex items-baseline justify-between gap-3 border-b border-dashed border-[var(--site-border-mid)] py-3 last:border-b-0">
                            <dt className="text-[15px] text-[var(--site-sub)]">{f.label}</dt>
                            <dd className="m-0 text-[17px] font-extrabold tabular-nums">{f.value}</dd>
                        </div>
                    ))}
                </dl>
            )}
            {site.phone && (
                <p className="m-0 text-[15px] leading-relaxed text-[var(--site-sub)]">
                    Daha kalabalık bir sofra ya da özel bir gün için arayın:{' '}
                    <a href={telHref(site.phone)} className={cn(scLink, 'whitespace-nowrap')}>{site.phone}</a>
                </p>
            )}
        </aside>
    );
}

import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { canReserveOnline, formatDuration } from '@/features/customerSite/types';
import { RESERVATION_LOOKUP_PATH } from '@/features/customerSite/reservationCode';
import { cn } from '@/lib/utils';
import ReservationFlow from '../../ReservationFlow';
import { PageEmpty, SitePage } from '../../SiteFrame';
import { serif } from '../../siteParts';
import { telHref } from '../../siteTheme';
import { restaurantName, useMyReservations, weekSchedule } from '../../useSite';
import { ExternalHint } from '../../siteEdit';
import { editExternal, useSiteEdit } from '../../siteEditContext';
import type { DesignPageProps } from '../registry';
import { SadeOpening } from './SadeBits';
import { reservationChoice, sdDek, sdDisplay, sdLabel, sdLink, sdWrap } from './sadeParts';

// Sade rezervasyon sayfası: açılışta dev "Masa ayırtın", italik açıklama ve sorgulama bağlantısı; fotoğraf yok (akış
// hemen görünsün; rezervasyon kapağı bu tasarımda kullanılmaz). Altında iki sütun: solda rezervasyon akışı (ortak ReservationFlow) kıl çizgili sade bir
// sayfada, sağda (telefonda altta) "Bilmeniz gerekenler" künyesi: masada kalma, en kalabalık grup, ileri tarih, saatler
// ve telefon. Ana sayfadan gelen seçim ?tarih&saat&kisi ile. Rezervasyon kapalıysa kısa bilgi ve telefon.

export default function SadeReservation({ site }: DesignPageProps) {
    const { mine, add } = useMyReservations();
    const [params] = useSearchParams();
    const navigate = useNavigate();
    const edit = useSiteEdit();
    const textX = editExternal(edit, 'reservationText');
    const name = restaurantName(site);
    const open = canReserveOnline(site);

    const opening = (
        <SadeOpening id="sd-rz" kicker="Rezervasyon"
            title={<h1 id="sd-rz" className={cn(sdDisplay, 'text-[60px] sm:text-[96px] md:text-[128px]')}>Masa ayırtın</h1>}
            dek={open ? (
                <p {...textX} className={cn(sdDek, 'max-w-[36ch] text-[22px] sm:text-[26px]', textX.className)}>
                    Gününüzü, saatinizi ve masanızı seçin; talebiniz restorana iletilir, onaylanınca masanız sizi bekler.
                </p>
            ) : undefined}
            >
            {open && !edit && <Link to={RESERVATION_LOOKUP_PATH} className={cn(sdLink, 'self-start')}>Rezervasyonumu sorgula<span aria-hidden="true">→</span></Link>}
        </SadeOpening>
    );

    if (!open) {
        return (
            <SitePage site={site} current="rezervasyon">
                <main className="flex flex-1 flex-col">
                    {opening}
                    <PageEmpty label="Rezervasyon" text="Online rezervasyon şu an alınmıyor.">
                        {site.phone && (
                            <p className="m-0 text-[var(--site-sub)]">
                                Masa ayırtmak için arayın: <a href={telHref(site.phone)} className="inline-flex min-h-11 items-center whitespace-nowrap font-semibold text-[var(--site-text)]">{site.phone}</a>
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
                {opening}
                <ExternalHint source="reservation">
                    <div className={cn(sdWrap, 'grid items-start gap-14 pb-24 pt-10 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-20')}>
                        <div className="min-w-0 border-t border-[var(--site-border-strong)] pt-6 leading-normal text-[var(--site-text)]">
                            <ReservationFlow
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

/** "Bilmeniz gerekenler": gerçek ayarlardan (masada kalma, en kalabalık grup, ileri tarih, saatler) ve telefon. */
function Notes({ site }: DesignPageProps) {
    const rows = weekSchedule(site);
    const rules = site.reservation;
    const facts: { key: string; label: string; value: string }[] = [];
    if (rules.durationMinutes > 0) facts.push({ key: 'sure', label: 'Masada kalma', value: formatDuration(rules.durationMinutes) });
    if (rules.maxPartySize > 0) facts.push({ key: 'kisi', label: 'Online en çok', value: `${rules.maxPartySize} kişi` });
    if (rules.maxDaysAhead > 0) facts.push({ key: 'gun', label: 'İleri tarih', value: `${rules.maxDaysAhead} gün sonrasına kadar` });
    return (
        <aside aria-labelledby="sd-bilgi" className="flex flex-col gap-8 border-t border-[var(--site-border-strong)] pt-6 lg:sticky lg:top-8">
            <h2 id="sd-bilgi" className={cn(serif, 'm-0 text-[30px] font-normal leading-none')}>Bilmeniz gerekenler</h2>
            {facts.length > 0 && (
                <dl className="m-0 flex flex-col gap-5">
                    {facts.map(f => (
                        <div key={f.key} className="flex flex-col gap-1">
                            <dt className={sdLabel}>{f.label}</dt>
                            <dd className={cn(serif, 'm-0 text-[22px] font-normal leading-tight')}>{f.value}</dd>
                        </div>
                    ))}
                </dl>
            )}
            {rows && (
                <div className="flex flex-col gap-2">
                    <p className={sdLabel}>Saatler</p>
                    <dl className="m-0 flex flex-col">
                        {rows.map(r => (
                            <div key={r.day} className={cn('flex items-baseline justify-between gap-3 border-b border-[var(--site-border)] py-2 text-[15px]', r.isToday ? 'font-semibold text-[var(--site-text)]' : 'text-[var(--site-sub)]')}>
                                <dt>{r.label}{r.isToday && <span className="sr-only"> (bugün)</span>}</dt>
                                <dd className="m-0 tabular-nums">{r.text}</dd>
                            </div>
                        ))}
                    </dl>
                </div>
            )}
            {site.phone && (
                <p className="m-0 text-[15px] leading-relaxed text-[var(--site-sub)]">
                    Daha kalabalık bir sofra ya da özel bir gün için arayın:{' '}
                    <a href={telHref(site.phone)} className="inline-flex min-h-11 items-center whitespace-nowrap font-semibold text-[var(--site-text)] underline decoration-[var(--site-accent-line)] underline-offset-4">{site.phone}</a>
                </p>
            )}
        </aside>
    );
}

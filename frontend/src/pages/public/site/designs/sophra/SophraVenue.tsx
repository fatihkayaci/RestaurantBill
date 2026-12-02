import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { canReserveOnline, type PublicSite } from '@/features/customerSite/types';
import { cn } from '@/lib/utils';
import { StockImageLabel } from '../../../components/StockImageLabel';
import { SitePage } from '../../SiteFrame';
import { VenueGallery } from '../../VenueParts';
import { RESERVATION_PATH, SITE_AMENITIES, hasVenuePage, serif } from '../../siteParts';
import { directionsUrl, telHref, whatsappHref } from '../../siteTheme';
import { fullAddress, hoursLine, restaurantName } from '../../useSite';
import { EditableBlock, EditableText, EmptySlot, ExternalHint } from '../../siteEdit';
import { editTarget, useSiteEdit } from '../../siteEditContext';
import { heroPhoto, regionPhrase, seatCount, venuePhotos } from '../../venueData';
import type { DesignPageProps } from '../registry';
import { mobileActions } from './sophraActions';
import { CalendarGlyph, ClockGlyph, DirectionsGlyph, PhoneGlyph, PinGlyph, SpIcon, WhatsAppGlyph } from './SophraIcons';
import { AMENITY_ICON } from './iconKinds';
import { SOPHRA_CSS, spButton, spCard, spEyebrow, spTitle, spWrap } from './sophraParts';
import { SophraEmpty, SophraMap, SophraPageHero, spHeroLead, spSectionY } from './SophraPageParts';

// Sophra · Mekân. (1) Koyu sayfa kapağı: mekân fotoğrafı, restoranın büyük başlığı (yoksa bölümlerden "Salonda, terasta
// ya da bahçede."), alt başlık, "Rezervasyon yap" ve "Nasıl gelinir?". (2) "Nerede oturmak istersiniz?": Masalar'daki
// bölümler kart kart (fotoğraf ya da simge, kişi/masa sayısı, açıklama). (3) Galeri mozaiği. (4) Olanaklar (Sophra
// simgeli kartlar) + koyu "Özel günler" kartı. (5) "Nasıl gelinir?": harita kartı, adres, ulaşım, otopark, saatler, yol
// tarifi. Girilmemiş bilgi gösterilmez.

const LOCATION_ID = 'konum';

export default function SophraVenue({ site }: DesignPageProps) {
    const edit = useSiteEdit();
    const showEmpty = Boolean(edit?.showEmpty);
    const empty = !hasVenuePage(site) && !showEmpty;
    const hasLocation = !empty && Boolean(fullAddress(site) || site.site.directionsNote);
    return (
        <SitePage site={site} current="mekan" mobileActions={mobileActions(site)}>
            <style>{SOPHRA_CSS}</style>
            <main className="flex flex-1 flex-col">
                <Hero site={site} hasLocation={hasLocation} />
                {empty ? <SophraEmpty label="Mekân" text="Mekân bilgileri henüz eklenmedi." /> : (
                    <>
                        <Areas site={site} />
                        <Gallery site={site} />
                        <Amenities site={site} />
                        <Location site={site} />
                    </>
                )}
            </main>
        </SitePage>
    );
}

// ── 1. Kapak ────────────────────────────────────────────────────────────────────────────────────

function Hero({ site, hasLocation }: { site: PublicSite; hasLocation: boolean }) {
    const edit = useSiteEdit();
    const c = site.site;
    const canReserve = canReserveOnline(site);
    // Başlık: restoranın büyük başlığı; yoksa bölümlerden ("Salonda, terasta ya da bahçede."), o da yoksa ad.
    const phrase = regionPhrase(site.regions.map(r => r.name));
    const fallback = phrase ? phrase.join(' ') : restaurantName(site);
    return (
        <SophraPageHero id="sp-mk-baslik" eyebrow="Mekân"
            title={<EditableText field="headline" value={c.headline} fallback={fallback} placeholder="Büyük başlık" />}
            lead={(c.tagline || edit?.showEmpty) && <EditableText as="p" field="tagline" value={c.tagline} placeholder="Alt başlık" className={spHeroLead} />}
            photo={heroPhoto(site)} target="photo:hero-mekan" label="Mekân kapağı" ownPhoto={Boolean(c.venueHeroUrl)} emptyHint="+ Mekân kapağı seç"
            actions={!edit && (canReserve || hasLocation) && (
                <>
                    {canReserve && <Link to={RESERVATION_PATH} className={cn(spButton.accent, 'min-h-[52px] px-7 ring-1 ring-[color-mix(in_srgb,var(--site-on-paper)_16%,transparent)]')}><CalendarGlyph className="h-[18px] w-[18px]" />Rezervasyon yap</Link>}
                    {hasLocation && <a href={`#${LOCATION_ID}`} className={cn(canReserve ? spButton.ghost : spButton.light, 'min-h-[52px] px-7')}><PinGlyph className="h-[18px] w-[18px]" />Nasıl gelinir?</a>}
                </>
            )} />
    );
}

// ── 2. Oturma bölümleri ─────────────────────────────────────────────────────────────────────────

function Areas({ site }: { site: PublicSite }) {
    const edit = useSiteEdit();
    const showEmpty = Boolean(edit?.showEmpty);
    const regions = site.regions;
    if (regions.length === 0) return null;
    const total = seatCount(regions.flatMap(r => r.tables));
    const withPhotos = regions.some(r => r.photoUrl) || showEmpty;
    const cols = regions.length === 1 ? 'sm:max-w-[560px]' : regions.length === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-3';

    return (
        // Düzenleyicide bölümün adı yalnız tanımak için yazılır (Masalar'dan gelir); kişi / masa sayısı yok.
        <section aria-labelledby="sp-mk-alanlar" data-edit-reveal={edit ? 'list:regions' : undefined} className={spSectionY}>
            <div className={cn(spWrap, 'flex flex-col gap-8')}>
                <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
                    <h2 id="sp-mk-alanlar" className={spTitle}>Nerede oturmak istersiniz?</h2>
                    {total !== null && !edit && <span className="text-[15px] text-[var(--site-sub)]">Toplam {total} kişilik</span>}
                </div>
                <ul className={cn('m-0 grid list-none gap-4 p-0 sm:gap-5', cols)}>
                    {regions.map(region => {
                        const t = editTarget(edit, `region:${region.id}`, `Bölüm · ${region.name}`);
                        const seats = seatCount(region.tables);
                        const count = seats !== null ? `${seats} kişi` : region.tables.length > 0 ? `${region.tables.length} masa` : null;
                        return (
                            <li key={region.id} className="min-w-0">
                                <article {...t} className={cn(spCard, 'flex h-full flex-col overflow-hidden', t.className)}>
                                    {region.photoUrl ? (
                                        <div className="relative">
                                            <img src={region.photoUrl} alt={region.name} loading="lazy" className="block aspect-[16/10] w-full object-cover" />
                                            {region.photoUrl.includes('/shared/stock/') && <StockImageLabel className="bottom-auto right-3 top-3" />}
                                        </div>
                                    ) : withPhotos && showEmpty ? (
                                        <div className="m-4 mb-0 flex aspect-[16/10] items-center justify-center rounded-[16px] border border-dashed border-[var(--site-border-strong)] text-[15px] font-semibold text-[var(--site-muted)]">+ Fotoğraf ekle</div>
                                    ) : null}
                                    <div className="flex flex-1 flex-col gap-2 p-5 sm:p-6">
                                        <div className="flex items-start justify-between gap-3">
                                            <h3 className={cn(serif, 'm-0 min-w-0 break-words text-[26px] leading-[1.1]')}>{region.name}</h3>
                                            {count && !edit && (
                                                <span className="shrink-0 rounded-full bg-[var(--site-alt)] px-3 py-1 text-[13px] font-bold tabular-nums text-[var(--site-accent-text)]">{count}</span>
                                            )}
                                        </div>
                                        {(region.description || showEmpty) && (
                                            <EditableText as="p" field={`region:${region.id}`} value={region.description ?? ''} placeholder="Kısa açıklama"
                                                className="m-0 text-[15px] leading-relaxed text-[var(--site-sub)]" />
                                        )}
                                    </div>
                                </article>
                            </li>
                        );
                    })}
                </ul>
            </div>
        </section>
    );
}

// ── 3. Galeri ───────────────────────────────────────────────────────────────────────────────────

function Gallery({ site }: { site: PublicSite }) {
    const edit = useSiteEdit();
    const photos = venuePhotos(site);
    const title = restaurantName(site);
    let body: ReactNode;
    if (edit) {
        // Düzenleyicide bütün mekân fotoğrafları (kapakla aynı olan da) tıklanabilir kalır.
        body = photos.length > 0 ? <VenueGallery site={site} photos={photos} title={title} /> : <EmptySlot target="gallery:add" title="+ Fotoğraf ekle" />;
    } else {
        // Yalnız mekân fotoğrafı varsa; kapakta görünen fotoğraf galeride tekrarlanmaz.
        const hero = heroPhoto(site);
        const shown = photos.filter(p => p !== hero);
        if (site.site.galleryImageUrls.length === 0 || shown.length === 0) return null;
        body = <VenueGallery site={site} photos={shown} title={title} />;
    }
    return (
        <section aria-labelledby="sp-mk-galeri" className={spSectionY}>
            <div className={cn(spWrap, 'flex flex-col gap-8')}>
                <h2 id="sp-mk-galeri" className={spTitle}>Mekândan kareler</h2>
                {body}
            </div>
        </section>
    );
}

// ── 4. Olanaklar + Özel günler ──────────────────────────────────────────────────────────────────

function Amenities({ site }: { site: PublicSite }) {
    const edit = useSiteEdit();
    const showEmpty = Boolean(edit?.showEmpty);
    const c = site.site;
    // Admin'deki sırayla, yalnız seçili olanlar.
    const amenities = SITE_AMENITIES.filter(a => c.amenities.includes(a.key));
    const amenT = editTarget(edit, 'amenities', 'Olanaklar');
    const whatsapp = c.whatsappPhone;
    const phone = site.phone;
    // "Özel günler" yalnız restoran "Grup ve özel gün organizasyonu" olanağını seçtiyse (ve ulaşılacak numara varsa).
    const events = c.amenities.includes('ozel-gun');
    const showSpecial = events && (edit ? Boolean(whatsapp) : Boolean(whatsapp || phone));
    const maxParty = canReserveOnline(site) && site.reservation.maxPartySize > 0 ? site.reservation.maxPartySize : null;
    const waT = editTarget(edit, 'contact', 'WhatsApp');
    if (amenities.length === 0 && !showSpecial && !showEmpty) return null;

    return (
        <section aria-label="Olanaklar ve özel günler" className={cn('bg-[var(--site-alt)]', spSectionY)}>
            <div className={cn(spWrap, 'grid items-start gap-8 lg:gap-12', (amenities.length > 0 || showEmpty) && (showSpecial || showEmpty) && 'lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)]')}>
                {amenities.length > 0 ? (
                    <div {...amenT} className={cn('flex min-w-0 flex-col gap-6', amenT.className)}>
                        <h2 id="sp-mk-olanak" className={spTitle}>Olanaklar</h2>
                        <ul aria-labelledby="sp-mk-olanak" className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:gap-4 md:grid-cols-3">
                            {amenities.map(a => (
                                <li key={a.key} className={cn(spCard, 'flex min-w-0 flex-col items-start gap-3 p-4 sm:flex-row sm:items-center sm:p-5')}>
                                    <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--site-alt)] text-[var(--site-accent-text)]">
                                        <SpIcon kind={AMENITY_ICON[a.key] ?? 'seal'} />
                                    </span>
                                    <span className="break-words text-[15px] font-bold leading-snug sm:text-[16px]">{a.label}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                ) : showEmpty && <EmptySlot target="amenities" title="+ Olanak ekle" className="min-h-[160px]" />}
                {showSpecial ? (
                    <section aria-labelledby="sp-mk-ozel" className="flex min-w-0 flex-col gap-6 rounded-[24px] bg-[var(--site-paper)] p-6 text-[var(--site-on-paper)] sm:p-8">
                        <div className="flex flex-col gap-3">
                            <span aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-full border border-[var(--site-paper-line-strong)] text-[var(--site-mustard-text)]"><SpIcon kind="gift" /></span>
                            <p className="m-0 text-[13px] font-bold uppercase tracking-[0.18em] text-[var(--site-mustard-text)]">Özel günler</p>
                            <h2 id="sp-mk-ozel" className={cn(serif, 'm-0 text-[30px] leading-[1.1] sm:text-[34px]')}>Doğum günü, nişan, iş yemeği…</h2>
                            <p className="m-0 text-[16px] leading-relaxed text-[var(--site-on-paper-sub)]">
                                {maxParty ? `Online rezervasyon ${maxParty} kişiye kadar; daha kalabalık gruplar ve özel günler için bize yazın ya da arayın.` : 'Kalabalık gruplar ve özel günler için bize yazın ya da arayın.'}
                            </p>
                        </div>
                        <div className="flex flex-col gap-3">
                            {whatsapp && (
                                <a href={whatsappHref(whatsapp)} target="_blank" rel="noopener noreferrer" {...waT} className={cn(spButton.light, waT.className)}>
                                    <WhatsAppGlyph className="h-[18px] w-[18px]" />WhatsApp’tan yazın
                                </a>
                            )}
                            {phone && (
                                <ExternalHint source="restaurant">
                                    <a href={telHref(phone)} aria-label={`Telefonla arayın: ${phone}`} className={spButton.ghost}><PhoneGlyph className="h-[18px] w-[18px]" />{phone}</a>
                                </ExternalHint>
                            )}
                        </div>
                    </section>
                ) : showEmpty && (
                    events
                        ? <EmptySlot target="contact" title="+ WhatsApp numarası ekle" className="min-h-[160px]" />
                        : <EmptySlot target="amenities" title="+ “Grup ve özel gün organizasyonu” olanağını seçin" className="min-h-[160px]" />
                )}
            </div>
        </section>
    );
}

// ── 5. Nasıl gelinir? ───────────────────────────────────────────────────────────────────────────

function Way({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
    return (
        <div className="flex items-start gap-4">
            <span aria-hidden="true" className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--site-alt)] text-[var(--site-accent-text)]">{icon}</span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-[12px] font-bold uppercase tracking-[0.14em] text-[var(--site-muted)]">{title}</span>
                {children}
            </div>
        </div>
    );
}

function Location({ site }: { site: PublicSite }) {
    const edit = useSiteEdit();
    const showEmpty = Boolean(edit?.showEmpty);
    const c = site.site;
    // Adres Ayarlar'dan gelir: düzenleyicide (harita, adres ve yol tarifi düğmesiyle) çizilmez.
    const address = edit ? '' : fullAddress(site);
    const hours = hoursLine(site);
    const parking = [c.amenities.includes('otopark') && 'otopark', c.amenities.includes('vale') && 'vale hizmeti'].filter(Boolean).join(' ve ');
    const showParking = Boolean(parking) && !edit;
    const showNote = Boolean(c.directionsNote) || showEmpty;
    // Bölüm yalnız adres ya da yol notu varsa (sayfanın asıl bilgisi); saat ve otopark tek başına bölüm açmaz.
    if (!(address || showNote || (edit && hours))) return null;
    const text = 'text-[16px] leading-relaxed';

    return (
        <section id={LOCATION_ID} aria-labelledby="sp-mk-yol" className={cn('scroll-mt-24', spSectionY)}>
            <div className={cn(spWrap, 'grid gap-10', address && 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-14')}>
                <div className="flex min-w-0 flex-col gap-7">
                    <div className="flex flex-col gap-3">
                        <p className={spEyebrow}>Konum</p>
                        <h2 id="sp-mk-yol" className={spTitle}>Nasıl gelinir?</h2>
                    </div>
                    <div className="flex flex-col gap-5">
                        {address && <Way icon={<PinGlyph />} title="Adres"><span className={cn(text, 'break-words font-semibold')}>{address}</span></Way>}
                        {showNote && (
                            <Way icon={<DirectionsGlyph />} title="Ulaşım">
                                <EditableText as="p" field="directionsNote" value={c.directionsNote} multiline placeholder="Nasıl gelinir? (durak, hat, yürüme mesafesi)"
                                    className={cn(text, 'm-0 whitespace-pre-line break-words')} />
                            </Way>
                        )}
                        {showParking && (
                            <Way icon={<SpIcon kind="car" className="h-5 w-5" />} title="Otopark">
                                <span className={text}>{parking.charAt(0).toLocaleUpperCase('tr-TR') + parking.slice(1)} var</span>
                            </Way>
                        )}
                        {hours ? (
                            <EditableBlock target="hours" label="Çalışma saatleri" className="rounded-[16px]">
                                <Way icon={<ClockGlyph />} title="Çalışma saatleri">
                                    <span className={text}>{hours}{c.hoursNote && <span className="block text-[14px] text-[var(--site-sub)]">{c.hoursNote}</span>}</span>
                                </Way>
                            </EditableBlock>
                        ) : <EmptySlot target="hours" title="+ Saat ekle" />}
                    </div>
                    {address && (
                        <a href={directionsUrl(address)} target="_blank" rel="noopener noreferrer" className={cn(spButton.accent, 'self-start')}>
                            <DirectionsGlyph className="h-[18px] w-[18px]" />Yol tarifi al
                        </a>
                    )}
                </div>
                {address && <SophraMap address={address} label={site.openAddress || address} className="lg:min-h-[440px]" />}
            </div>
        </section>
    );
}

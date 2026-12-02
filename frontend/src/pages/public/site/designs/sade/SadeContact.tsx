import { useId, useState, type ReactNode } from 'react';
import type { PublicSite } from '@/features/customerSite/types';
import { useOnlineOrdering } from '@/features/delivery/useOnlineOrderingAvailable';
import { cn } from '@/lib/utils';
import { SitePage } from '../../SiteFrame';
import ContactForm from '../../ContactForm';
import FaqEditorBox from '../../FaqEditorBox';
import { MapPanel } from '../../VenueParts';
import { visibleFaqs } from '../../siteFaqs';
import { instagramHandle, serif, untilTime } from '../../siteParts';
import { directionsUrl, telHref, whatsappHref } from '../../siteTheme';
import { fullAddress, restaurantName, weekSchedule } from '../../useSite';
import { EditableBlock, EditableText, EmptySlot, ExternalHint } from '../../siteEdit';
import { useSiteEdit } from '../../siteEditContext';
import type { DesignPageProps } from '../registry';
import { SadeHeading, SadeInvite, SadeOpening } from './SadeBits';
import { sdColumn, sdDisplay, sdLabel, sdLink, sdSection, sdWrap, timeOfDay } from './sadeParts';

// Sade İletişim: dergi künyesi sayfası.
// (1) Açılış: "Bize ulaşın", altında ince serifle büyük telefon (dokununca arar); (varsa) iletişim kapağı fotoğrafı.
// (2) Künye: solda küçük büyük harfli etiket, sağda serif değer (Telefon, WhatsApp, Instagram, Adres), kıl çizgilerle.
// (3) Saatler ve "Nasıl gelinir" (harita, adres, tarif) yan yana. (4) Mesaj formu okuma sütununda. (5) Sık sorulanlar:
// açılır satırlar. (6) Kapanış daveti.

export default function SadeContact({ site }: DesignPageProps) {
    const edit = useSiteEdit();
    return (
        <SitePage site={site} current="iletisim">
            <main className="flex flex-1 flex-col">
                <SadeOpening id="sd-ilt" kicker={[site.district, site.city].filter(Boolean).join(' · ') || 'İletişim'}
                    title={<h1 id="sd-ilt" className={cn(sdDisplay, 'text-[60px] sm:text-[96px] md:text-[128px]')}>Bize ulaşın</h1>}
                    dek={site.phone && !edit ? (
                        <ExternalHint source="restaurant">
                            <a href={telHref(site.phone)} className={cn(serif, 'inline-flex min-h-11 items-center self-start break-all text-[36px] font-normal italic leading-none text-[var(--site-text)] no-underline tabular-nums underline-offset-8 hover:underline sm:text-[52px]')}>
                                <span className="sr-only">Ara: </span>{site.phone}
                            </a>
                        </ExternalHint>
                    ) : undefined}
                    image={site.site.contactHeroUrl || undefined} target={site.site.contactHeroUrl || edit?.showEmpty ? 'photo:hero-iletisim' : undefined} label="İletişim kapağı" />
                <Channels site={site} />
                <HoursAndPlace site={site} />
                {!edit && (
                    <ExternalHint source="messages">
                        <section aria-labelledby="sd-mesaj" className={cn(sdColumn, sdSection, 'flex flex-col gap-10')}>
                            <SadeHeading id="sd-mesaj" kicker="Mesaj" title="Bize yazın" note="Öneri, şikâyet ya da özel bir gün; okunur ve iletişim bıraktıysanız dönülür." />
                            <ContactForm branchId={site.branchId} phone={site.phone || undefined} />
                        </section>
                    </ExternalHint>
                )}
                {edit ? <div className={cn(sdWrap, 'py-10')}><FaqEditorBox site={site} /></div> : <Faq site={site} />}
                <SadeInvite site={site} />
            </main>
        </SitePage>
    );
}

interface ChannelRowData { key: string; label: string; value: string; href: string; external?: boolean; wrap?: (n: ReactNode) => ReactNode }

function Channels({ site }: { site: PublicSite }) {
    const edit = useSiteEdit();
    const showEmpty = Boolean(edit?.showEmpty);
    const c = site.site;
    const address = fullAddress(site);
    const contactWrap = (label: string) => (n: ReactNode) => <EditableBlock target="contact" label={label}>{n}</EditableBlock>;
    const rows: ChannelRowData[] = [];
    if (site.phone && !edit) rows.push({ key: 'tel', label: 'Telefon', value: site.phone, href: telHref(site.phone) });
    if (c.whatsappPhone) rows.push({ key: 'wa', label: 'WhatsApp', value: c.whatsappPhone, href: whatsappHref(c.whatsappPhone), external: true, wrap: contactWrap('WhatsApp') });
    if (c.instagramUrl) rows.push({ key: 'ig', label: 'Instagram', value: instagramHandle(c.instagramUrl), href: c.instagramUrl, external: true, wrap: contactWrap('Instagram') });
    if (address && !edit) rows.push({ key: 'adres', label: 'Adres', value: site.openAddress || address, href: directionsUrl(address), external: true });
    const empties = showEmpty ? [!c.whatsappPhone && 'WhatsApp', !c.instagramUrl && 'Instagram'].filter((x): x is string => Boolean(x)) : [];
    if (rows.length === 0 && empties.length === 0) return null;
    return (
        <section aria-label="İletişim kanalları" className={cn(sdWrap, 'pt-12 sm:pt-16')}>
            <ul className="m-0 flex list-none flex-col border-t border-[var(--site-border-strong)] p-0">
                {rows.map(r => {
                    const link = (
                        <a href={r.href} target={r.external ? '_blank' : undefined} rel={r.external ? 'noopener noreferrer' : undefined}
                            className="group grid min-h-16 gap-1 py-5 text-[var(--site-text)] no-underline sm:grid-cols-[200px_minmax(0,1fr)] sm:items-baseline sm:gap-6">
                            <span className={sdLabel}>{r.label}</span>
                            <span className={cn(serif, 'min-w-0 break-words text-[24px] font-normal leading-tight decoration-[var(--site-accent-line)] underline-offset-[6px] group-hover:underline sm:text-[30px]')}>{r.value}</span>
                        </a>
                    );
                    return <li key={r.key} className="border-b border-[var(--site-border)]">{r.wrap ? r.wrap(link) : link}</li>;
                })}
                {empties.map(label => (
                    <li key={label} className="border-b border-[var(--site-border)] py-3"><EmptySlot target="contact" title={`+ ${label} ekle`} className="min-h-[56px] rounded-none" /></li>
                ))}
            </ul>
        </section>
    );
}

function HoursAndPlace({ site }: { site: PublicSite }) {
    const edit = useSiteEdit();
    const showEmpty = Boolean(edit?.showEmpty);
    const ordering = useOnlineOrdering();
    const rows = weekSchedule(site);
    const address = fullAddress(site);
    const note = site.site.directionsNote;
    const lastOrder = ordering?.state === 'open' && ordering.lastOrderAt ? timeOfDay(ordering.lastOrderAt) : null;
    const showPlace = (Boolean(address) && !edit) || Boolean(note) || showEmpty;
    if (!rows && !showPlace && !showEmpty) return null;
    const h2 = cn(serif, 'm-0 text-[36px] font-normal leading-none sm:text-[44px]');
    return (
        <div className={cn(sdWrap, 'grid gap-16 pt-20 sm:pt-28 md:grid-cols-2 md:gap-20')}>
            {rows ? (
                <EditableBlock target="hours" label="Çalışma saatleri">
                    <section id="saatler" aria-labelledby="sd-saat" className="flex scroll-mt-24 flex-col gap-6">
                        <h2 id="sd-saat" className={h2}>Saatler</h2>
                        <dl className="m-0 flex flex-col border-t border-[var(--site-border-strong)]">
                            {rows.map(r => (
                                <div key={r.day} className={cn('flex items-baseline justify-between gap-4 border-b border-[var(--site-border)] py-3 text-[17px]', r.isToday ? 'text-[var(--site-text)]' : 'text-[var(--site-sub)]')}>
                                    <dt className={cn(r.isToday && 'font-semibold')}>{r.label}{r.isToday && <span className={cn(serif, 'ml-2 text-[17px] font-normal italic text-[var(--site-accent-text)]')}>bugün</span>}</dt>
                                    <dd className={cn('m-0 tabular-nums', r.isToday && 'font-semibold')}>{r.text}</dd>
                                </div>
                            ))}
                            {lastOrder && !edit && (
                                <div className="flex items-baseline justify-between gap-4 py-3 text-[15px] text-[var(--site-sub)]">
                                    <dt>Paket sipariş</dt><dd className="m-0 font-semibold text-[var(--site-text)]">{untilTime(lastOrder)}</dd>
                                </div>
                            )}
                        </dl>
                        {site.site.hoursNote && <p className="m-0 text-[15px] text-[var(--site-sub)]">{site.site.hoursNote}</p>}
                    </section>
                </EditableBlock>
            ) : showEmpty ? <EmptySlot target="hours" title="+ Çalışma saatlerini ekle" className="rounded-none" /> : <div />}
            {showPlace && (
                <section aria-labelledby="sd-yer" className="flex flex-col gap-6">
                    <h2 id="sd-yer" className={h2}>Nasıl gelinir</h2>
                    {address && !edit && (
                        <ExternalHint source="restaurant">
                            <a href={directionsUrl(address)} target="_blank" rel="noopener noreferrer" aria-label="Haritada aç" className="block overflow-hidden border border-[var(--site-border-mid)]">
                                <MapPanel name={restaurantName(site)} className="h-[220px] sm:h-[260px]" />
                            </a>
                        </ExternalHint>
                    )}
                    {address && !edit && (
                        <p className={cn(serif, 'm-0 break-words text-[24px] font-normal leading-[1.25]')}>
                            {site.openAddress || address}
                            {site.openAddress && (site.district || site.city) && <><br />{[site.district, site.city].filter(Boolean).join(' / ')}</>}
                        </p>
                    )}
                    {(note || showEmpty) && (
                        <EditableText as="p" field="directionsNote" value={note} multiline placeholder="Nasıl gelinir? (kısa tarif)"
                            className="m-0 whitespace-pre-line text-[16px] leading-relaxed text-[var(--site-sub)]" />
                    )}
                    {address && !edit && <a href={directionsUrl(address)} target="_blank" rel="noopener noreferrer" className={cn(sdLink, 'self-start')}>Yol tarifi al<span aria-hidden="true">→</span></a>}
                </section>
            )}
        </div>
    );
}

/** Sık sorulanlar: açılır satırlar (soru serif, işaret ince artı). Cevabı olmayan soru çizilmez. */
function Faq({ site }: { site: PublicSite }) {
    const faqs = visibleFaqs(site, useOnlineOrdering());
    const [open, setOpen] = useState(0);
    const base = useId();
    if (faqs.length === 0) return null;
    return (
        <section aria-labelledby="sd-sss" className={cn(sdColumn, 'flex flex-col gap-8 pb-20 sm:pb-28')}>
            <SadeHeading id="sd-sss" kicker="Sorular" title="Sık sorulanlar" />
            <div className="flex flex-col">
                {faqs.map((f, i) => {
                    const isOpen = open === i;
                    const id = `${base}-${f.key}`;
                    return (
                        <div key={f.key} className="border-b border-[var(--site-border)]">
                            <h3 className="m-0">
                                <button type="button" aria-expanded={isOpen} aria-controls={id} onClick={() => setOpen(isOpen ? -1 : i)}
                                    className="flex min-h-16 w-full items-center justify-between gap-4 bg-transparent py-5 text-left text-[var(--site-text)]">
                                    <span className={cn(serif, 'text-[22px] font-normal leading-snug sm:text-[24px]')}>{f.q}</span>
                                    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"
                                        className={cn('shrink-0 text-[var(--site-sub)] transition-transform duration-200 motion-reduce:transition-none', isOpen && 'rotate-45')}>
                                        <path d="M12 4v16M4 12h16" />
                                    </svg>
                                </button>
                            </h3>
                            {isOpen && <p id={id} className="m-0 max-w-[60ch] pb-6 text-[16px] leading-[1.75] text-[var(--site-sub)]">{f.a}</p>}
                        </div>
                    );
                })}
            </div>
        </section>
    );
}

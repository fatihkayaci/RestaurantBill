import { useId, useState } from 'react';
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
import { OpenTag, PhoneGlyph, PosterHero, PosterTitle } from './RenkliBits';
import { rkGap, rkLabel, rkLink, rkRound, rkTitle, rkTone, rkToneAccent, rkToneSub, rkWrap, timeOfDay } from './renkliParts';

// "Renkli ve sıcak" İletişim: BENTO İLETİŞİM PANOSU. Afiş kapağı ("Bize ulaşın", bugünün saati), altında kutu kutu:
// dev telefon (hardal, geniş), WhatsApp (vurgu) ve Instagram (krem) blokları; saatler (menü kutusu rengi, bugün hardal
// şeritte) ve harita + adres (mürekkep) blokları; en altta mesaj formu ve sık sorulanlar krem bloklarda.

export default function RenkliContact({ site }: DesignPageProps) {
    const edit = useSiteEdit();
    return (
        <SitePage site={site} current="iletisim">
            <main className="flex flex-1 flex-col">
                <PosterHero id="rk-ilt" kicker={restaurantName(site)} heading={<PosterTitle id="rk-ilt">Bize ulaşın</PosterTitle>}
                    lead="Telefon, mesaj ya da kapıdan; hangisi kolayınıza gelirse."
                    photo={{ url: site.site.contactHeroUrl || undefined, target: 'photo:hero-iletisim', label: 'İletişim kapağı', emptyHint: '+ İletişim kapağı seç' }}>
                    <OpenTag site={site} tone="card" />
                </PosterHero>
                <ContactBento site={site} />
                <div className={cn(rkWrap, 'grid items-start pb-14 pt-10 sm:pb-20 lg:grid-cols-2', rkGap)}>
                    {!edit && (
                        <ExternalHint source="messages">
                            <section aria-labelledby="rk-mesaj" className={cn('flex min-w-0 flex-col gap-5 p-6 sm:p-8', rkRound, rkTone.card)}>
                                <h2 id="rk-mesaj" className={rkTitle}>Mesaj bırakın</h2>
                                <p className="m-0 text-[var(--site-sub)]">Öneri, şikâyet ya da özel bir gün; okunur, iletişim bıraktıysanız dönülür.</p>
                                <ContactForm branchId={site.branchId} phone={site.phone || undefined} />
                            </section>
                        </ExternalHint>
                    )}
                    {edit ? <FaqEditorBox site={site} /> : <Faq site={site} />}
                </div>
            </main>
        </SitePage>
    );
}

function ContactBento({ site }: { site: PublicSite }) {
    const edit = useSiteEdit();
    const showEmpty = Boolean(edit?.showEmpty);
    const ordering = useOnlineOrdering();
    const c = site.site;
    const rows = weekSchedule(site);
    const address = fullAddress(site);
    const note = c.directionsNote;
    const lastOrder = ordering?.state === 'open' && ordering.lastOrderAt ? timeOfDay(ordering.lastOrderAt) : null;
    const showPlace = (Boolean(address) && !edit) || Boolean(note) || showEmpty;
    const socials = (c.whatsappPhone ? 1 : 0) + (c.instagramUrl ? 1 : 0);
    const phoneSpan = socials === 2 ? 'lg:col-span-6' : socials === 1 ? 'lg:col-span-8' : 'lg:col-span-12';
    const socialSpan = socials === 2 ? 'lg:col-span-3' : 'lg:col-span-4';

    return (
        <section aria-label="İletişim bilgileri" className={cn(rkWrap, 'pt-3 sm:pt-4')}>
            <div className={cn('grid', rkGap, 'md:grid-cols-2 lg:grid-cols-12')}>
                {site.phone && !edit && (
                    <ExternalHint source="restaurant">
                        <a href={telHref(site.phone)} className={cn('rk-lift group flex min-h-[170px] flex-col justify-between gap-4 p-5 no-underline sm:p-8 md:col-span-2', phoneSpan, rkRound, rkTone.mustard)}>
                            <span className={cn(rkLabel)}>Hemen arayın</span>
                            <span className={cn(serif, 'flex items-center gap-4 break-all text-[27px] leading-none tabular-nums min-[400px]:text-[32px] sm:text-[56px] lg:text-[64px]')}>
                                <PhoneGlyph className="hidden h-[0.7em] w-[0.7em] shrink-0 sm:block" /><span className="sr-only">Ara: </span>{site.phone}
                            </span>
                        </a>
                    </ExternalHint>
                )}
                {c.whatsappPhone && (
                    <div className={cn('min-w-0', socialSpan, socials === 1 && 'md:col-span-2')}><EditableBlock target="contact" label="WhatsApp" className={cn('h-full', rkRound)}>
                        <a href={whatsappHref(c.whatsappPhone)} target="_blank" rel="noopener noreferrer"
                            className={cn('rk-lift rk-on-color flex h-full min-h-[170px] flex-col justify-between gap-3 p-6 no-underline', rkRound, rkTone.accent)}>
                            <span className={rkLabel}>WhatsApp</span>
                            <span className={cn(serif, 'break-all text-[26px] leading-none tabular-nums sm:text-[30px]')}>{c.whatsappPhone}</span>
                        </a>
                    </EditableBlock></div>
                )}
                {c.instagramUrl && (
                    <div className={cn('min-w-0', socialSpan, socials === 1 && 'md:col-span-2')}><EditableBlock target="contact" label="Instagram" className={cn('h-full', rkRound)}>
                        <a href={c.instagramUrl} target="_blank" rel="noopener noreferrer"
                            className={cn('rk-lift flex h-full min-h-[170px] flex-col justify-between gap-3 p-6 no-underline', rkRound, rkTone.card)}>
                            <span className={cn(rkLabel, rkToneAccent.card)}>Instagram</span>
                            <span className={cn(serif, 'break-all text-[26px] leading-none sm:text-[30px]')}>{instagramHandle(c.instagramUrl)}</span>
                        </a>
                    </EditableBlock></div>
                )}
                {showEmpty && !c.whatsappPhone && !c.instagramUrl && (
                    <EmptySlot target="contact" title="+ WhatsApp ya da Instagram ekle" className={cn('min-h-[120px] bg-[var(--site-card)] lg:col-span-6', rkRound)} />
                )}

                {rows ? (
                    <div className="min-w-0 lg:col-span-5"><EditableBlock target="hours" label="Çalışma saatleri" className={cn('h-full', rkRound)}>
                        <section id="saatler" aria-labelledby="rk-saat" className={cn('rk-on-color flex h-full scroll-mt-24 flex-col gap-4 p-6 sm:p-8', rkRound, rkTone.menu)}>
                            <h2 id="rk-saat" className={cn(serif, 'm-0 text-[40px] leading-none sm:text-[48px]')}>Saatler</h2>
                            <dl className="m-0 flex flex-col gap-0.5">
                                {rows.map(r => (
                                    <div key={r.day} className={cn('flex items-baseline justify-between gap-4 rounded-full px-3.5 py-1.5 text-[16px]',
                                        r.isToday ? 'bg-[var(--site-mustard)] font-extrabold text-[var(--site-text)]' : rkToneSub.menu)}>
                                        <dt>{r.label}{r.isToday && <span className="ml-2 text-xs font-bold">bugün</span>}</dt>
                                        <dd className="m-0 tabular-nums">{r.text}</dd>
                                    </div>
                                ))}
                                {lastOrder && !edit && (
                                    <div className={cn('flex items-baseline justify-between gap-4 px-3.5 py-1.5 text-[15px]', rkToneSub.menu)}>
                                        <dt>Paket sipariş</dt><dd className="m-0 font-bold">{untilTime(lastOrder)}</dd>
                                    </div>
                                )}
                            </dl>
                            {c.hoursNote && <p className={cn('m-0 px-3.5 text-sm', rkToneSub.menu)}>{c.hoursNote}</p>}
                        </section>
                    </EditableBlock></div>
                ) : showEmpty ? <EmptySlot target="hours" title="+ Çalışma saatlerini ekle" className={cn('lg:col-span-5', rkRound)} /> : null}

                {showPlace && (
                    <section aria-labelledby="rk-yer" className={cn('rk-on-color flex min-w-0 flex-col gap-4 p-3 pb-6 sm:pb-8', rkRound, rkTone.paper, rows ? 'lg:col-span-7' : 'md:col-span-2 lg:col-span-12')}>
                        {address && !edit && (
                            <ExternalHint source="restaurant">
                                <a href={directionsUrl(address)} target="_blank" rel="noopener noreferrer" aria-label="Haritada aç" className="block overflow-hidden rounded-[18px] md:rounded-[24px]">
                                    <MapPanel name={restaurantName(site)} className="h-[200px] sm:h-[260px]" />
                                </a>
                            </ExternalHint>
                        )}
                        <div className="flex flex-col gap-3 px-3 sm:px-5">
                            <h2 id="rk-yer" className={cn(rkLabel, 'm-0', rkToneAccent.paper)}>Nasıl gelinir</h2>
                            {address && !edit && (
                                <p className="m-0 break-words text-[20px] font-bold leading-snug">
                                    {site.openAddress || address}
                                    {site.openAddress && (site.district || site.city) && <><br /><span className={cn('font-semibold', rkToneSub.paper)}>{[site.district, site.city].filter(Boolean).join(' / ')}</span></>}
                                </p>
                            )}
                            {(note || showEmpty) && (
                                <EditableText as="p" field="directionsNote" value={note} multiline placeholder="Nasıl gelinir? (kısa tarif)"
                                    className={cn('m-0 whitespace-pre-line text-base leading-relaxed', rkToneSub.paper)} />
                            )}
                            {address && !edit && <a href={directionsUrl(address)} target="_blank" rel="noopener noreferrer" className={cn(rkLink, 'self-start')}>Yol tarifi al</a>}
                        </div>
                    </section>
                )}
            </div>
        </section>
    );
}

/** Sık sorulanlar: krem blokta açılır satırlar; açık olanın düğmesi hardal. Cevabı olmayan soru çizilmez. */
function Faq({ site }: { site: PublicSite }) {
    const faqs = visibleFaqs(site, useOnlineOrdering());
    const [open, setOpen] = useState(0);
    const base = useId();
    if (faqs.length === 0) return null;
    return (
        <section aria-labelledby="rk-sss" className={cn('flex min-w-0 flex-col gap-4 p-6 sm:p-8', rkRound, rkTone.card)}>
            <h2 id="rk-sss" className={rkTitle}>Sık sorulanlar</h2>
            <div className="flex flex-col gap-2">
                {faqs.map((f, i) => {
                    const isOpen = open === i;
                    const id = `${base}-${f.key}`;
                    return (
                        <div key={f.key} className={cn('rounded-[18px] transition-colors', isOpen ? 'bg-[var(--site-alt)]' : 'bg-transparent')}>
                            <h3 className="m-0">
                                <button type="button" aria-expanded={isOpen} aria-controls={id} onClick={() => setOpen(isOpen ? -1 : i)}
                                    className="flex min-h-14 w-full items-center justify-between gap-4 rounded-[18px] bg-transparent px-3 py-3 text-left text-[var(--site-text)]">
                                    <span className="text-[17px] font-bold leading-snug">{f.q}</span>
                                    <span aria-hidden="true" className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-[transform,background-color] duration-200 motion-reduce:transition-none',
                                        isOpen ? 'rotate-45 bg-[var(--site-mustard)] text-[var(--site-text)]' : 'bg-[var(--site-text)] text-[var(--site-bg)]')}>
                                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
                                    </span>
                                </button>
                            </h3>
                            {isOpen && <p id={id} className="m-0 px-3 pb-4 text-base leading-[1.7] text-[var(--site-sub)]">{f.a}</p>}
                        </div>
                    );
                })}
            </div>
        </section>
    );
}

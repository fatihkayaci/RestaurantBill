import { useId, useState } from 'react';
import { useOnlineOrdering } from '@/features/delivery/useOnlineOrderingAvailable';
import type { PublicSite } from '@/features/customerSite/types';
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
import { InviteBand, ScHeading, ScallopPlate, TodayChip, Wave } from './SicakBits';
import { scDisplay, scLink, scNarrow, scWrap } from './sicakUi';

// Sıcak İletişim:
// (1) Kapak (şeftali, altı dalga): "Bize uğrayın", dokununca arayan büyük telefon kutusu, bugünün saati; WhatsApp /
//     Instagram / yol tarifi düğmeleri; yanında iletişim kapağı dantel tabakta (yoksa buğulu fincan).
// (2) "Saatlerimiz" ve "Adresimiz" yan yana: kesik çizgili saat defteri (bugün vurgu renginde) ve yumuşak köşeli harita,
//     adres, nasıl gelinir. (3) "Bir not bırakın" formu. (4) Sık sorulanlar: yumuşak köşeli açılır kartlar.
// (5) "Sofranız hazır" bandı.

function timeOfDay(iso: string): string {
    return new Date(iso).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
}

export default function SicakContact({ site }: DesignPageProps) {
    const edit = useSiteEdit();
    return (
        <SitePage site={site} current="iletisim">
            <main className="flex flex-1 flex-col">
                <Hero site={site} />
                <HoursAndPlace site={site} />
                {!edit && (
                    <ExternalHint source="messages">
                        <section aria-labelledby="sc-mesaj" className={cn(scNarrow, 'flex flex-col gap-8 py-14 sm:py-20')}>
                            <ScHeading id="sc-mesaj" kicker="Yazın, okuyalım" title="Bir not bırakın" note="Öneri, şikâyet ya da özel bir gün; okunur ve iletişim bıraktıysanız dönülür." />
                            <div className="rounded-[28px] bg-[var(--site-card)] p-5 shadow-[inset_0_0_0_1px_var(--site-border)] sm:p-9">
                                <ContactForm branchId={site.branchId} phone={site.phone || undefined} />
                            </div>
                        </section>
                    </ExternalHint>
                )}
                {edit ? <div className={cn(scWrap, 'py-10')}><FaqEditorBox site={site} /></div> : <Faq site={site} />}
                <InviteBand site={site} />
            </main>
        </SitePage>
    );
}

function Hero({ site }: { site: PublicSite }) {
    const edit = useSiteEdit();
    const showEmpty = Boolean(edit?.showEmpty);
    const c = site.site;
    const address = fullAddress(site);
    const chip = 'inline-flex min-h-12 items-center gap-2 rounded-[14px] border-2 border-[var(--site-text)] px-4 text-[15px] font-bold text-[var(--site-text)] no-underline transition-colors hover:bg-[var(--site-text)] hover:text-[var(--site-bg)]';
    return (
        <section aria-labelledby="sc-ilt" className="bg-[var(--site-cover-bg)] text-[var(--site-on-cover)]">
            <div className={cn(scWrap, 'grid items-center gap-10 pb-10 pt-10 sm:pt-14 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] md:pb-14')}>
                <div className="flex min-w-0 flex-col items-start gap-5">
                    <h1 id="sc-ilt" className={cn(scDisplay, 'text-[54px] sm:text-[84px] md:text-[96px]')}>Bize uğrayın</h1>
                    {site.phone && !edit && (
                        <ExternalHint source="restaurant">
                            <a href={telHref(site.phone)} className="inline-flex min-h-16 max-w-full items-center gap-3 rounded-[20px] bg-[var(--site-accent)] px-6 text-[var(--site-on-accent)] no-underline shadow-[0_6px_0_-2px_color-mix(in_srgb,var(--site-accent)_45%,var(--site-text))] transition-[filter] hover:brightness-105 sm:min-h-20 sm:px-8">
                                <span className="sr-only">Ara: </span>
                                <span className={cn(serif, 'break-all text-[28px] leading-none tabular-nums sm:text-[42px]')}>{site.phone}</span>
                            </a>
                        </ExternalHint>
                    )}
                    <TodayChip site={site} />
                    <div className="flex flex-wrap gap-2">
                        {c.whatsappPhone && (
                            <EditableBlock target="contact" label="WhatsApp" className="rounded-[14px]">
                                <a href={whatsappHref(c.whatsappPhone)} target="_blank" rel="noopener noreferrer" className={chip}>WhatsApp {c.whatsappPhone}</a>
                            </EditableBlock>
                        )}
                        {c.instagramUrl && (
                            <EditableBlock target="contact" label="Instagram" className="rounded-[14px]">
                                <a href={c.instagramUrl} target="_blank" rel="noopener noreferrer" className={chip}>{instagramHandle(c.instagramUrl)}</a>
                            </EditableBlock>
                        )}
                        {address && !edit && <a href={directionsUrl(address)} target="_blank" rel="noopener noreferrer" className={chip}>Yol tarifi</a>}
                        {showEmpty && !c.whatsappPhone && <EmptySlot target="contact" title="+ WhatsApp ekle" className="min-h-12 rounded-[14px]" />}
                        {showEmpty && !c.instagramUrl && <EmptySlot target="contact" title="+ Instagram ekle" className="min-h-12 rounded-[14px]" />}
                    </div>
                </div>
                <div className="mx-auto w-full max-w-[260px] md:max-w-[340px]">
                    <EditableBlock target="photo:hero-iletisim" label="İletişim kapağı" chip="Fotoğrafı değiştir" className="rounded-full">
                        <ScallopPlate image={c.contactHeroUrl} drawing="cup" eager className="w-full rotate-[4deg]" />
                    </EditableBlock>
                </div>
            </div>
            <Wave top="var(--site-cover-bg)" bottom="var(--site-bg)" />
        </section>
    );
}

function HoursAndPlace({ site }: { site: PublicSite }) {
    const edit = useSiteEdit();
    const showEmpty = Boolean(edit?.showEmpty);
    const ordering = useOnlineOrdering();
    const rows = weekSchedule(site);
    const lastOrder = ordering?.state === 'open' && ordering.lastOrderAt ? timeOfDay(ordering.lastOrderAt) : null;
    const address = fullAddress(site);
    const note = site.site.directionsNote;
    const hasPlace = (address && !edit) || note || showEmpty;
    if (!rows && !hasPlace && !showEmpty) return null;
    return (
        <section aria-label="Saatler ve adres" className={cn(scWrap, 'grid items-start gap-12 py-14 sm:py-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-14')}>
            <div id="saatler" className="flex scroll-mt-24 flex-col gap-6">
                <ScHeading id="sc-saat" kicker="Ne zaman açığız?" title="Saatlerimiz" />
                {rows ? (
                    <EditableBlock target="hours" label="Çalışma saatleri" className="rounded-[24px]">
                        <div className="rounded-[24px] bg-[var(--site-card)] px-5 py-2 shadow-[inset_0_0_0_1px_var(--site-border)] sm:px-7">
                            <dl className="m-0 flex flex-col">
                                {rows.map(r => (
                                    <div key={r.day} className={cn('-mx-2 flex items-center justify-between gap-3 border-b border-dashed border-[var(--site-border-mid)] px-2 py-3 text-[16px] last:border-b-0',
                                        r.isToday && 'rounded-[12px] border-transparent bg-[var(--site-alt)] font-bold')}>
                                        <dt className="flex items-center gap-2">
                                            {r.isToday && <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-[var(--site-accent)]" />}
                                            {r.label}{r.isToday && <span className="text-[13px] font-semibold text-[var(--site-accent-text)]">bugün</span>}
                                        </dt>
                                        <dd className={cn('m-0 tabular-nums', !r.isOpen && 'text-[var(--site-sub)]')}>{r.text}</dd>
                                    </div>
                                ))}
                            </dl>
                        </div>
                    </EditableBlock>
                ) : showEmpty ? <EmptySlot target="hours" title="+ Çalışma saatlerini ekle" /> : null}
                {(site.site.hoursNote || (lastOrder && !edit)) && (
                    <div className="flex flex-col gap-1 text-[15px] leading-relaxed text-[var(--site-sub)]">
                        {site.site.hoursNote && <p className="m-0">{site.site.hoursNote}</p>}
                        {lastOrder && !edit && <p className="m-0">Paket sipariş {untilTime(lastOrder)}</p>}
                    </div>
                )}
            </div>

            {hasPlace && (
                <div className="flex min-w-0 flex-col gap-6">
                    <ScHeading id="sc-yer" kicker="Nasıl gelinir?" title="Adresimiz" />
                    {address && !edit && (
                        <ExternalHint source="restaurant">
                            <a href={directionsUrl(address)} target="_blank" rel="noopener noreferrer" aria-label="Haritada aç"
                                className="block overflow-hidden rounded-[28px] border-[6px] border-[var(--site-card)] shadow-[0_20px_40px_-28px_color-mix(in_srgb,var(--site-text)_60%,transparent)]">
                                <MapPanel name={restaurantName(site)} className="aspect-[16/10] h-auto w-full" />
                            </a>
                        </ExternalHint>
                    )}
                    {address && !edit && (
                        <p className="m-0 break-words text-[19px] font-semibold leading-[1.45]">
                            {site.openAddress || address}
                            {site.openAddress && (site.district || site.city) && <><br /><span className="font-normal text-[var(--site-sub)]">{[site.district, site.city].filter(Boolean).join(' / ')}</span></>}
                        </p>
                    )}
                    {(note || showEmpty) && (
                        <EditableText as="p" field="directionsNote" value={note} multiline placeholder="Nasıl gelinir? (kısa tarif)"
                            className="m-0 whitespace-pre-line rounded-[20px] border-2 border-dashed border-[var(--site-border-mid)] p-5 text-base leading-relaxed text-[var(--site-sub)]" />
                    )}
                    {address && !edit && <a href={directionsUrl(address)} target="_blank" rel="noopener noreferrer" className={cn(scLink, 'self-start')}>Yol tarifi al</a>}
                </div>
            )}
        </section>
    );
}

/** Sık sorulanlar: yumuşak köşeli açılır kartlar. Cevabı olmayan soru çizilmez. */
function Faq({ site }: { site: PublicSite }) {
    const faqs = visibleFaqs(site, useOnlineOrdering());
    const [open, setOpen] = useState(0);
    const base = useId();
    if (faqs.length === 0) return null;
    return (
        <section aria-labelledby="sc-sss" className={cn(scNarrow, 'flex flex-col gap-8 pb-16 sm:pb-24')}>
            <ScHeading id="sc-sss" kicker="Merak edilenler" title="Sık sorulanlar" />
            <div className="flex flex-col gap-3">
                {faqs.map((f, i) => {
                    const isOpen = open === i;
                    const id = `${base}-${f.key}`;
                    return (
                        <div key={f.key} className={cn('rounded-[22px] transition-colors', isOpen ? 'bg-[var(--site-alt)]' : 'bg-[var(--site-card)] shadow-[inset_0_0_0_1px_var(--site-border)]')}>
                            <h3 className="m-0">
                                <button type="button" aria-expanded={isOpen} aria-controls={id} onClick={() => setOpen(isOpen ? -1 : i)}
                                    className="flex min-h-16 w-full items-center justify-between gap-4 rounded-[22px] bg-transparent px-5 py-4 text-left text-[17px] font-bold text-[var(--site-text)] sm:px-6">
                                    <span>{f.q}</span>
                                    <span aria-hidden="true" className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[var(--site-accent)] text-[var(--site-on-accent)] transition-transform duration-200 motion-reduce:transition-none', isOpen && 'rotate-45')}>
                                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
                                    </span>
                                </button>
                            </h3>
                            {isOpen && <p id={id} className="m-0 px-5 pb-6 text-base leading-[1.7] text-[var(--site-sub)] sm:px-6">{f.a}</p>}
                        </div>
                    );
                })}
            </div>
        </section>
    );
}

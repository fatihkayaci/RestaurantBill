import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { PublicSite } from '@/features/customerSite/types';
import { useOnlineOrdering } from '@/features/delivery/useOnlineOrderingAvailable';
import { cn } from '@/lib/utils';
import { SitePage } from '../../SiteFrame';
import ContactForm from '../../ContactForm';
import FaqEditorBox from '../../FaqEditorBox';
import { visibleFaqs } from '../../siteFaqs';
import { hasVenuePage, instagramHandle, serif } from '../../siteParts';
import { directionsUrl, telHref, whatsappHref } from '../../siteTheme';
import { fullAddress } from '../../useSite';
import { EditableBlock, EditableText, EmptySlot, ExternalHint } from '../../siteEdit';
import { useSiteEdit } from '../../siteEditContext';
import type { DesignPageProps } from '../registry';
import { mobileActions } from './sophraActions';
import { ArrowGlyph, DirectionsGlyph, InstagramGlyph, PhoneGlyph, PlusGlyph, WhatsAppGlyph } from './SophraIcons';
import { SOPHRA_CSS, spButton, spCard, spEyebrow, spLink, spTitle, spWrap } from './sophraParts';
import { SophraHoursCard, SophraMap, SophraPageHero, SpOpenStatus, spHeroLead, spSectionY } from './SophraPageParts';

// Sophra · İletişim. (1) Koyu sayfa kapağı: "Bize ulaşın", kısa giriş, şu an açık/kapalı ve bugünün saati. (2) Kanal
// kartları: telefon (ana), WhatsApp, Instagram, yol tarifi; bütün kart bağlantı. (3) Solda "Mesaj bırakın" formu (ortak
// ContactForm), sağda koyu çalışma saatleri kartı ve süs haritalı adres kartı. (4) Açık bantta sık sorulanlar (açılır
// satırlar; düzenleyicide aç/kapa listesi). Verisi olmayan kart ya da satır çizilmez.

export default function SophraContact({ site }: DesignPageProps) {
    const edit = useSiteEdit();
    const c = site.site;
    return (
        <SitePage site={site} current="iletisim" mobileActions={mobileActions(site)}>
            <style>{SOPHRA_CSS}</style>
            <main className="flex flex-1 flex-col">
                <SophraPageHero id="sp-ilt-baslik" eyebrow="İletişim" title="Bize ulaşın"
                    lead={<p className={spHeroLead}>Rezervasyon, paket sipariş, özel gün ya da bir öneri… Size en kolay gelen yoldan yazın, arayın.</p>}
                    photo={c.contactHeroUrl || c.coverImageUrl} target="photo:hero-iletisim" label="İletişim kapağı"
                    ownPhoto={Boolean(c.contactHeroUrl)} emptyHint="+ İletişim kapağı seç"
                    meta={!edit && <SpOpenStatus site={site} />} />
                <Channels site={site} />
                <section aria-label="Mesaj, saatler ve adres" className="pb-14 pt-6 sm:pb-20 sm:pt-8">
                    <div className={cn(spWrap, 'grid items-start gap-5 sm:gap-6', !edit && 'lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]')}>
                        {!edit && (
                            <ExternalHint source="messages">
                                <div className={cn(spCard, 'min-w-0 p-5 sm:p-9 lg:p-10')}>
                                    <ContactForm branchId={site.branchId} phone={site.phone || undefined} />
                                </div>
                            </ExternalHint>
                        )}
                        <div className={cn('grid min-w-0 gap-5 sm:gap-6', edit && 'md:grid-cols-2')}>
                            <SophraHoursCard site={site} id="sp-ilt-saat" />
                            <AddressCard site={site} />
                        </div>
                    </div>
                </section>
                {edit ? <div className={cn(spWrap, 'pb-14')}><FaqEditorBox site={site} /></div> : <Faq site={site} />}
            </main>
        </SitePage>
    );
}

// ── Kanallar ────────────────────────────────────────────────────────────────────────────────────

/** Kanal kartı: simge dairesi, küçük etiket, serif değer, ok; bütün kart bağlantı. `main`: vurgu renginde simge. */
function ChannelCard({ href, external, label, value, note, icon, main = false }: {
    href: string; external?: boolean; label: string; value: string; note?: string; icon: ReactNode; main?: boolean;
}) {
    return (
        <a href={href} target={external ? '_blank' : undefined} rel={external ? 'noopener noreferrer' : undefined}
            className={cn(spCard, 'group flex h-full items-center gap-4 p-4 no-underline transition-[border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-[var(--site-border-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--site-focus)] focus-visible:ring-offset-2 motion-reduce:hover:translate-y-0 sm:flex-col sm:items-start sm:gap-5 sm:p-6')}>
            <span aria-hidden="true" className={cn('flex h-12 w-12 shrink-0 items-center justify-center rounded-full',
                main ? 'bg-[var(--site-accent)] text-[var(--site-on-accent)]' : 'bg-[var(--site-alt)] text-[var(--site-accent-text)]')}>
                {icon}
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="text-[12px] font-bold uppercase tracking-[0.16em] text-[var(--site-muted)]">{label}</span>
                <span className={cn(serif, 'break-words text-[22px] leading-[1.15] sm:text-[24px]')}>{value}</span>
                {note && <span className="text-[14px] text-[var(--site-sub)]">{note}</span>}
            </span>
            <ArrowGlyph className="h-5 w-5 shrink-0 text-[var(--site-accent-text)] transition-transform group-hover:translate-x-1 motion-reduce:transition-none sm:hidden" />
        </a>
    );
}

function Channels({ site }: { site: PublicSite }) {
    const edit = useSiteEdit();
    const showEmpty = Boolean(edit?.showEmpty);
    const c = site.site;
    const address = fullAddress(site);
    const cards: { key: string; node: ReactNode }[] = [];
    const glyph = 'h-[22px] w-[22px]';
    if (site.phone && !edit) {
        cards.push({ key: 'tel', node: (
            <ExternalHint source="restaurant">
                <ChannelCard href={telHref(site.phone)} label="Telefon" value={site.phone} note="Rezervasyon ve paket sipariş" icon={<PhoneGlyph className={glyph} />} main />
            </ExternalHint>
        ) });
    }
    if (c.whatsappPhone) {
        cards.push({ key: 'wa', node: (
            <EditableBlock target="contact" label="WhatsApp" className="h-full rounded-[20px]">
                <ChannelCard href={whatsappHref(c.whatsappPhone)} external label="WhatsApp" value={c.whatsappPhone} note="Yazın, dönelim" icon={<WhatsAppGlyph className={glyph} />} />
            </EditableBlock>
        ) });
    } else if (showEmpty) cards.push({ key: 'wa', node: <EmptySlot target="contact" title="+ WhatsApp ekle" /> });
    if (c.instagramUrl) {
        cards.push({ key: 'ig', node: (
            <EditableBlock target="contact" label="Instagram" className="h-full rounded-[20px]">
                <ChannelCard href={c.instagramUrl} external label="Instagram" value={instagramHandle(c.instagramUrl)} icon={<InstagramGlyph className={glyph} />} />
            </EditableBlock>
        ) });
    } else if (showEmpty) cards.push({ key: 'ig', node: <EmptySlot target="contact" title="+ Instagram ekle" /> });
    if (address && !edit) {
        cards.push({ key: 'yol', node: (
            <ExternalHint source="restaurant">
                <ChannelCard href={directionsUrl(address)} external label="Yol tarifi" value={site.district || site.city || 'Haritada aç'} note="Google Haritalar’da açılır" icon={<DirectionsGlyph className={glyph} />} />
            </ExternalHint>
        ) });
    }
    if (cards.length === 0) return null;
    const cols = ({ 1: 'sm:grid-cols-1 sm:max-w-[420px]', 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-3', 4: 'sm:grid-cols-2 lg:grid-cols-4' } as Record<number, string>)[cards.length];
    return (
        <section aria-label="Bize ulaşmanın yolları" className="pt-10 sm:pt-14">
            <div className={spWrap}>
                <ul className={cn('m-0 grid list-none gap-3 p-0 sm:gap-4', cols)}>
                    {cards.map(card => <li key={card.key} className="min-w-0">{card.node}</li>)}
                </ul>
            </div>
        </section>
    );
}

// ── Adres ───────────────────────────────────────────────────────────────────────────────────────

/** Adres kartı: süs harita (isteyince gerçek harita), adres, "nasıl gelinir" notu ve Mekân'daki yol bilgisine bağlantı. */
function AddressCard({ site }: { site: PublicSite }) {
    const edit = useSiteEdit();
    const showEmpty = Boolean(edit?.showEmpty);
    // Adres Ayarlar'dan gelir: düzenleyicide çizilmez (yalnız buradan değişen not kalır).
    const address = edit ? '' : fullAddress(site);
    const note = site.site.directionsNote;
    if (!address && !note && !showEmpty) return null;
    return (
        <section aria-labelledby="sp-ilt-adres" className={cn(spCard, 'flex flex-col overflow-hidden')}>
            {address && <SophraMap address={address} label={site.openAddress || address} className="min-h-[220px] rounded-none border-0 border-b" />}
            <div className="flex flex-col gap-2.5 p-6 sm:p-7">
                <h2 id="sp-ilt-adres" className={spEyebrow}>Adres</h2>
                {address && (
                    <p className={cn(serif, 'm-0 break-words text-[24px] leading-[1.2]')}>
                        {site.openAddress || address}
                        {site.openAddress && (site.district || site.city) && <span className="block font-[family-name:var(--site-sans)] text-[15px] text-[var(--site-sub)]">{[site.district, site.city].filter(Boolean).join(' / ')}</span>}
                    </p>
                )}
                {(note || showEmpty) && (
                    <EditableText as="p" field="directionsNote" value={note} multiline placeholder="Nasıl gelinir? (kısa tarif)"
                        className="m-0 whitespace-pre-line text-[15px] leading-relaxed text-[var(--site-sub)]" />
                )}
                {!edit && hasVenuePage(site) && (
                    <Link to="/mekan#konum" className={spLink}>Nasıl gelinir?<ArrowGlyph className="h-4 w-4 transition-transform group-hover:translate-x-1 motion-reduce:transition-none" /></Link>
                )}
            </div>
        </section>
    );
}

// ── Sık sorulanlar ──────────────────────────────────────────────────────────────────────────────
// Hazır sorular (site/siteFaqs.ts): cevaplar restoranın ayarlarından oluşur; gizlenen ve cevabı olmayan soru çizilmez.

function Faq({ site }: { site: PublicSite }) {
    const faqs = visibleFaqs(site, useOnlineOrdering());
    const [open, setOpen] = useState(0);
    if (faqs.length === 0) return null;
    return (
        <section aria-labelledby="sp-ilt-sss" className={cn('bg-[var(--site-alt)]', spSectionY)}>
            <div className={cn(spWrap, 'grid gap-8 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)] lg:gap-14')}>
                <div className="flex flex-col gap-3 lg:sticky lg:top-28 lg:self-start">
                    <p className={spEyebrow}>Sık sorulanlar</p>
                    <h2 id="sp-ilt-sss" className={spTitle}>Aklınıza takılan bir şey mi var?</h2>
                    {site.phone && (
                        <a href={telHref(site.phone)} className={cn(spButton.outline, 'mt-3 self-start')}><PhoneGlyph className="h-[18px] w-[18px]" />Bize sorun</a>
                    )}
                </div>
                <div className={cn(spCard, 'divide-y divide-[var(--site-border)] px-5 sm:px-7')}>
                    {faqs.map((f, i) => {
                        const isOpen = open === i;
                        const id = `sp-sss-${f.key}`;
                        return (
                            <div key={f.key}>
                                <h3 className="m-0">
                                    <button type="button" aria-expanded={isOpen} aria-controls={id} onClick={() => setOpen(isOpen ? -1 : i)}
                                        className="flex min-h-[64px] w-full items-center justify-between gap-4 bg-transparent py-4 text-left text-[var(--site-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--site-focus)]">
                                        <span className="text-[17px] font-bold leading-snug sm:text-[18px]">{f.q}</span>
                                        <span aria-hidden="true" className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-[transform,background-color] duration-200 motion-reduce:transition-none',
                                            isOpen ? 'rotate-45 bg-[var(--site-accent)] text-[var(--site-on-accent)]' : 'bg-[var(--site-alt)] text-[var(--site-accent-text)]')}>
                                            <PlusGlyph className="h-[18px] w-[18px]" />
                                        </span>
                                    </button>
                                </h3>
                                {isOpen && <p id={id} className="m-0 pb-5 pr-0 text-[16px] leading-[1.7] text-[var(--site-sub)] sm:pr-14">{f.a}</p>}
                            </div>
                        );
                    })}
                </div>
            </div>
        </section>
    );
}

import { useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { canReserveOnline, type PublicCategory, type PublicSite } from '@/features/customerSite/types';
import { useSiteCart, type SiteCart } from '@/features/delivery/useSiteCart';
import { cn } from '@/lib/utils';
import { MyReservations } from '../../SiteChrome';
import { SitePage } from '../../SiteFrame';
import { EditorGallery, EditorVisit } from '../../EditorExtras';
import { SlotsSummary } from '../../SiteSetMenus';
import { RESERVATION_PATH, formatRating, hasAboutPage, productCount, serif, sinceYear } from '../../siteParts';
import { directionsUrl, formatSitePrice, resolveFont, telHref } from '../../siteTheme';
import { fullAddress, hoursSummary, restaurantName } from '../../useSite';
import { AddCard, EditableBlock, EditableText, ExternalHint, ListCard } from '../../siteEdit';
import { SITE_LIMITS, editExternal, useSiteEdit } from '../../siteEditContext';
import type { DesignHomeProps } from '../registry';
import { SadeHeading, SadeInvite, SadePhoto } from './SadeBits';
import { SadeLine } from './SadeMenuList';
import { roman, sdBody, sdButton, sdColumn, sdDek, sdDisplay, sdKicker, sdLabel, sdLink, sdSection, sdWrap } from './sadeParts';

// Sade ana sayfası: bir dergi sayısının açılışı gibi, yukarıdan aşağı tek akış.
// (1) Açılış: küçük etiket (semt · kuruluş), dev ince adı, italik spot, sakin düğmeler; altında sayfa genişliğinde tek
//     büyük kapak fotoğrafı ve alt yazısı; altında künye satırı (bugün, adres, telefon, sipariş).
// (2) "Menüden": iki bölüm, fiyatlar yazıyla dizilmiş tipografik liste (sepete eklenebilir), bütün menü bağlantısı.
// (3) Hikâye: okuma sütununda büyük ilk harfli yazı, ikinci fotoğraf, ustanın sözü kenar çizgili alıntı.
// (4) Hazır menüler: aynı tipografik satırlar. (5) Misafirlerden: alt alta büyük italik alıntılar. (6) Kapanış daveti.
// Verisi olmayan bölüm çizilmez; fotoğraf yoksa sayfa yazıyla dolu kalır.

const LIST_MAX = 5;

export default function SadeHome({ site, mine }: DesignHomeProps) {
    const cart = useSiteCart();
    const edit = useSiteEdit();
    return (
        <SitePage site={site} current="home">
            <main className="flex flex-1 flex-col">
                <Opening site={site} cart={cart} />
                {mine.length > 0 && <section className={cn(sdColumn, 'pt-14')}><MyReservations items={mine} /></section>}
                <ExternalHint source="menu"><FromMenu site={site} cart={cart} /></ExternalHint>
                <Story site={site} />
                <ExternalHint source="setMenus"><SetMenus site={site} cart={cart} /></ExternalHint>
                <Reviews site={site} />
                <SadeInvite site={site} />
                {edit && (
                    <div className={cn(sdWrap, 'flex flex-col gap-4 py-10')}>
                        <EditorGallery site={site} />
                        <EditorVisit site={site} />
                    </div>
                )}
            </main>
        </SitePage>
    );
}

// ── 1. Açılış ────────────────────────────────────────────────────────────────────────────────────

/** Adın boyu: en uzun kelime satıra sığsın (yazı tipinin harf genişliğiyle). */
function nameStyle(name: string, charWidth: number): CSSProperties {
    const longest = Math.max(5, ...name.split(/\s+/).map(w => w.length));
    return { fontSize: `min(168px, max(48px, ${(84 / (longest * charWidth)).toFixed(2)}vw))` };
}

function Opening({ site, cart }: { site: PublicSite; cart: SiteCart }) {
    const edit = useSiteEdit();
    const showEmpty = Boolean(edit?.showEmpty);
    const c = site.site;
    const name = restaurantName(site);
    const canReserve = canReserveOnline(site);
    const hasMenu = productCount(site) > 0;
    const actionsX = editExternal(edit, 'heroActions');
    const kicker = [site.district || site.city, c.foundedYear ? sinceYear(c.foundedYear) : null].filter(Boolean).join(' · ');
    const charWidth = resolveFont(c.font, 'sade').charWidth.regular;

    // Birinci düğme: masa ayırt > sipariş; ikincisi yazı bağlantısı: menü ya da telefon.
    const primary = canReserve ? { label: 'Masa ayırt', to: RESERVATION_PATH } : cart.enabled ? { label: 'Sipariş ver', to: '/menu' } : null;
    const secondary = hasMenu ? { label: 'Menüyü okuyun', to: '/menu' } : null;

    return (
        <section aria-labelledby="sd-ad">
            <div className={cn(sdWrap, 'flex flex-col gap-7 pb-12 pt-14 sm:pb-16 sm:pt-24')}>
                {kicker && <p className={sdKicker}>{kicker}</p>}
                <h1 id="sd-ad" className={cn(sdDisplay, 'max-w-[14ch]')} style={nameStyle(name, charWidth)}>{name}</h1>
                {(c.tagline || c.headline || showEmpty) && (
                    <EditableText as="p" field="tagline" value={c.tagline} fallback={c.headline} placeholder="Alt başlık yazın"
                        className={cn(sdDek, 'max-w-[34ch] text-[22px] sm:text-[28px]')} />
                )}
                {!edit && (primary || secondary || site.phone) && (
                    <div {...actionsX} className={cn(actionsX.className, 'flex flex-col items-start gap-4 pt-2 sm:flex-row sm:items-center sm:gap-8')}>
                        {primary && <Link to={primary.to} className={cn(sdButton.ink, 'w-full sm:w-auto')}>{primary.label}</Link>}
                        {secondary && <Link to={secondary.to} className={sdLink}>{secondary.label}<span aria-hidden="true" className="transition-transform group-hover:translate-x-1 motion-reduce:transition-none">→</span></Link>}
                        {!primary && site.phone && <a href={telHref(site.phone)} className={sdLink}>Ara: {site.phone}</a>}
                    </div>
                )}
            </div>
            <SadePhoto image={c.coverImageUrl || undefined} target="photo:cover" label="Kapak fotoğrafı"
                caption={!edit && c.headline && c.tagline ? c.headline : undefined} />
            <Colophon site={site} cart={cart} />
        </section>
    );
}

/** Kapağın altındaki künye satırı: bugün, adres, telefon, Google puanı / paket sipariş. Yalnız dolu hücreler. */
function Colophon({ site, cart }: { site: PublicSite; cart: SiteCart }) {
    const edit = useSiteEdit();
    const c = site.site;
    const hours = hoursSummary(site);
    const address = fullAddress(site);
    const cell = 'flex min-w-0 flex-col gap-2 border-t border-[var(--site-border-mid)] pt-4';
    const value = cn(serif, 'm-0 break-words text-[22px] font-normal leading-tight');
    const cells: { key: string; node: ReactNode }[] = [];
    if (hours) cells.push({
        key: 'saat', node: (
            <EditableBlock target="hours" label="Çalışma saatleri">
                <div className={cell}>
                    <p className={sdLabel}>{hours.label}{site.isOpenNow !== null && !edit && <span className="normal-case tracking-normal"> · {site.isOpenNow ? 'şu an açık' : 'şu an kapalı'}</span>}</p>
                    <p className={cn(value, 'tabular-nums')}>{hours.text}</p>
                </div>
            </EditableBlock>
        ),
    });
    if (address && !edit) cells.push({
        key: 'adres', node: (
            <div className={cell}>
                <p className={sdLabel}>Adres</p>
                <a href={directionsUrl(address)} target="_blank" rel="noopener noreferrer" className={cn(value, 'text-[var(--site-text)] no-underline hover:underline')}>
                    {site.openAddress || address}
                </a>
            </div>
        ),
    });
    if (site.phone && !edit) cells.push({
        key: 'tel', node: (
            <div className={cell}>
                <p className={sdLabel}>Telefon</p>
                <a href={telHref(site.phone)} className={cn(value, 'tabular-nums text-[var(--site-text)] no-underline hover:underline')}>{site.phone}</a>
            </div>
        ),
    });
    if (c.rating !== null) cells.push({
        key: 'puan', node: (
            <EditableBlock target="rating" label="Google puanı">
                <div className={cell}>
                    <p className={sdLabel}>Google</p>
                    <p className={value}>{formatRating(c.rating)}{c.reviewCount !== null && <span className="text-[15px] text-[var(--site-sub)]"> · {c.reviewCount.toLocaleString('tr-TR')} yorum</span>}</p>
                </div>
            </EditableBlock>
        ),
    });
    else if (cart.enabled && !edit) cells.push({
        key: 'paket', node: (
            <div className={cell}>
                <p className={sdLabel}>Paket sipariş</p>
                <Link to="/menu" className={cn(value, 'text-[var(--site-text)] no-underline hover:underline')}>Online sipariş açık</Link>
            </div>
        ),
    });
    if (cells.length === 0) return null;
    return (
        <div className={cn(sdWrap, 'grid gap-6 pt-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-8')}>
            {cells.map(x => <div key={x.key} className="min-w-0">{x.node}</div>)}
        </div>
    );
}

// ── 2. Menüden ───────────────────────────────────────────────────────────────────────────────────

/** Gösterilecek iki bölüm: öne çıkan ürünü olan bölümler önce, sonra sıradakiler. */
function pickCategories(site: PublicSite): PublicCategory[] {
    const filled = site.categories.filter(c => c.products.length > 0);
    const withPicks = filled.filter(c => c.products.some(p => p.isFeatured));
    return [...withPicks, ...filled.filter(c => !withPicks.includes(c))].slice(0, 2);
}

function FromMenu({ site, cart }: { site: PublicSite; cart: SiteCart }) {
    const [announce, setAnnounce] = useState('');
    const categories = pickCategories(site);
    if (categories.length === 0) return null;
    const total = productCount(site);
    const qty = (id: string) => cart.lines.filter(l => l.kind === 'product' && l.productId === id).reduce((s, l) => s + l.quantity, 0);
    const canAdd = (id: string) => { const d = cart.productFor(id); return cart.enabled && !!d && !d.isOutOfStock; };
    const add = (id: string, product: string) => { cart.addProduct(id); setAnnounce(`${product} sepete eklendi.`); };

    return (
        <section aria-labelledby="sd-menuden" className={cn(sdColumn, sdSection, 'flex flex-col gap-14')}>
            <SadeHeading id="sd-menuden" kicker="Menüden" title="Mutfaktan bir seçki"
                note={cart.enabled ? 'Beğendiğinizi buradan da sepete ekleyebilirsiniz.' : undefined} />
            {categories.map((cat, i) => {
                const items = [...cat.products].sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured)).slice(0, LIST_MAX);
                const more = cat.products.length - items.length;
                return (
                    <div key={cat.id} className="flex flex-col">
                        <div className="flex items-baseline gap-3 border-b border-[var(--site-border-strong)] pb-3">
                            <span aria-hidden="true" className="w-8 shrink-0 text-[12px] font-semibold tracking-[0.12em] text-[var(--site-accent-text)]">{roman(i + 1)}</span>
                            <h3 className={cn(serif, 'm-0 text-[30px] font-normal leading-none sm:text-[34px]')}>{cat.name}</h3>
                        </div>
                        <ul className="m-0 list-none p-0">
                            {items.map(p => (
                                <li key={p.id}>
                                    <SadeLine name={p.name} description={p.description?.trim() ?? ''} soldOut={p.isOutOfStock} featured={p.isFeatured} isNew={p.isNew}
                                        price={formatSitePrice(p.price)} quantity={qty(p.id)} canAdd={canAdd(p.id)} addLabel="Ekle"
                                        onAdd={() => add(p.id, p.name)} onRemove={cart.enabled ? () => cart.removeProduct(p.id) : undefined} />
                                </li>
                            ))}
                        </ul>
                        {more > 0 && <Link to="/menu" className={cn(sdLink, 'mt-3 self-start text-[var(--site-sub)]')}>{cat.name} bölümünde {more} çeşit daha</Link>}
                    </div>
                );
            })}
            <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:gap-8">
                <Link to="/menu" className={sdButton.line}>Bütün menü, {total} çeşit</Link>
                {cart.enabled && cart.count > 0 && <Link to="/siparis" className={sdLink}>Sepete git ({cart.count})</Link>}
            </div>
            <p className="sr-only" aria-live="polite">{announce}</p>
        </section>
    );
}

// ── 3. Hikâye ────────────────────────────────────────────────────────────────────────────────────

function Story({ site }: { site: PublicSite }) {
    const edit = useSiteEdit();
    const showEmpty = Boolean(edit?.showEmpty);
    const c = site.site;
    if (!c.about && !c.founderQuote && !showEmpty) return null;
    return (
        <section aria-labelledby="sd-hikaye" className={cn(sdSection, 'flex flex-col gap-14 border-t border-[var(--site-border)] bg-[var(--site-alt)]')}>
            <div className={cn(sdColumn, 'flex flex-col gap-8')}>
                <p className={sdKicker}>Hikâyemiz</p>
                <h2 id="sd-hikaye" className={cn(sdDisplay, 'text-[44px] sm:text-[64px]')}>
                    {c.storyTitle || (c.foundedYear ? `${sinceYear(c.foundedYear)} aynı mutfak` : 'Bu sofranın hikâyesi')}
                </h2>
                {(c.about || showEmpty) && (
                    <EditableText as="p" field="about" value={c.about} multiline placeholder="Hikâyenizi yazın: nasıl başladınız, neyi farklı yapıyorsunuz."
                        className={cn(sdBody, 'whitespace-pre-line text-[18px]', !edit && 'line-clamp-[9]',
                            c.about && 'first-letter:float-left first-letter:pr-3 first-letter:pt-1.5 first-letter:font-[family-name:var(--site-serif)] first-letter:text-[78px] first-letter:leading-[0.8] first-letter:text-[var(--site-text)]')} />
                )}
            </div>
            <SadePhoto image={c.aboutImageUrl || undefined} target="photo:about" label="Hikâye fotoğrafı" ratio="aspect-[4/3] sm:aspect-[3/2]" className="max-w-[880px]" />
            {(c.founderQuote || showEmpty) && (
                <div className={sdColumn}>
                    <figure className="m-0 flex flex-col gap-4 border-l-2 border-[var(--site-accent)] pl-6 sm:pl-8">
                        <blockquote className={cn(serif, 'm-0 text-[28px] font-normal italic leading-[1.25] sm:text-[34px]')}>
                            “<EditableText field="founderQuote" value={c.founderQuote} multiline placeholder="Ustanın tek cümlelik sözü" />”
                        </blockquote>
                        {(c.founderName || edit) && (
                            <figcaption className={sdLabel}>
                                <EditableText field="founderName" value={c.founderName} placeholder="Ustanın adı" className="text-[var(--site-text)]" />
                                {(c.founderTitle || edit) && <> · <EditableText field="founderTitle" value={c.founderTitle} placeholder="Unvanı" /></>}
                            </figcaption>
                        )}
                    </figure>
                </div>
            )}
            {!edit && hasAboutPage(site) && (
                <div className={sdColumn}><Link to="/hakkimizda" className={sdLink}>Hikâyenin devamı<span aria-hidden="true">→</span></Link></div>
            )}
        </section>
    );
}

// ── 4. Hazır menüler ─────────────────────────────────────────────────────────────────────────────

function SetMenus({ site, cart }: { site: PublicSite; cart: SiteCart }) {
    const menus = (site.setMenus ?? []).filter(m => m.isAvailable);
    if (menus.length === 0) return null;
    return (
        <section aria-labelledby="sd-hazir" className={cn(sdColumn, sdSection, 'flex flex-col gap-8')}>
            <SadeHeading id="sd-hazir" kicker="Hazır menüler" title="Birkaç lezzet bir arada" />
            <ul className="m-0 flex list-none flex-col p-0">
                {menus.map(m => (
                    <li key={m.id} className="flex flex-col gap-2 border-b border-[var(--site-border)] py-6">
                        <div className="flex items-baseline justify-between gap-6">
                            <h3 className={cn(serif, 'm-0 min-w-0 break-words text-[24px] font-normal leading-tight')}>{m.name}</h3>
                            <span className="shrink-0 whitespace-nowrap text-[17px] font-medium tabular-nums">{formatSitePrice(m.price)}</span>
                        </div>
                        <SlotsSummary menu={m} className="text-[15px] leading-relaxed text-[var(--site-sub)]" />
                        <Link to="/menu#paket-menuler" className={cn(sdLink, 'self-start text-[14px]')}>{cart.enabled ? 'Menüyü seç' : 'Menüde gör'}</Link>
                    </li>
                ))}
            </ul>
        </section>
    );
}

// ── 5. Misafirlerden ─────────────────────────────────────────────────────────────────────────────

function Reviews({ site }: { site: PublicSite }) {
    const edit = useSiteEdit();
    const c = site.site;
    const reviews = c.featuredReviews;
    if (reviews.length === 0 && !edit?.showEmpty) return null;
    return (
        <section aria-labelledby="sd-yorum" className={cn(sdColumn, sdSection, 'flex flex-col gap-10')}>
            <SadeHeading id="sd-yorum" kicker="Misafirlerden" title="Masadan kalan sözler"
                note={c.rating !== null && c.reviewsUrl && !edit
                    ? <a href={c.reviewsUrl} target="_blank" rel="noopener noreferrer" className={cn(sdLink, 'not-italic')}>Google'da {formatRating(c.rating)}{c.reviewCount !== null && `, ${c.reviewCount.toLocaleString('tr-TR')} yorum`}</a>
                    : undefined} />
            <ul className="m-0 flex list-none flex-col p-0">
                {reviews.slice(0, SITE_LIMITS.review.max).map((r, i) => (
                    <li key={i} className="border-b border-[var(--site-border)] last:border-b-0">
                        <ListCard list="reviews" index={i} count={reviews.length} label="Yorum" className="rounded-none">
                            <figure className="m-0 flex flex-col gap-4 py-8">
                                <blockquote className={cn(serif, 'm-0 text-[24px] font-normal italic leading-[1.35] sm:text-[28px]')}>
                                    “<EditableText field={`review:${i}:text`} value={r.text} multiline placeholder="Yorum" />”
                                </blockquote>
                                <figcaption className={sdLabel}>
                                    <EditableText field={`review:${i}:author`} value={r.author} placeholder="Ad" className="text-[var(--site-text)]" />
                                    {(r.source || edit) && <> · <EditableText field={`review:${i}:source`} value={r.source} placeholder="Kaynak" /></>}
                                </figcaption>
                            </figure>
                        </ListCard>
                    </li>
                ))}
            </ul>
            <AddCard list="reviews" label="Yorum ekle" count={reviews.length} max={SITE_LIMITS.review.max} />
        </section>
    );
}

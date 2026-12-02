import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Minus, Plus } from 'lucide-react';
import { canReserveOnline, type PublicProduct, type PublicSite } from '@/features/customerSite/types';
import type { OnlineSetMenu } from '@/features/delivery/types';
import { useSiteCart, type SiteCart } from '@/features/delivery/useSiteCart';
import { cn } from '@/lib/utils';
import { MyReservations } from '../../SiteChrome';
import { SitePage } from '../../SiteFrame';
import { EditorGallery, EditorVisit } from '../../EditorExtras';
import { collagePhotos } from '../../siteMedia';
import { RESERVATION_PATH, formatRating, hasAboutPage, productCount, serif, sinceYear } from '../../siteParts';
import { formatSitePrice, resolveFont, telHref } from '../../siteTheme';
import { restaurantName } from '../../useSite';
import { AddCard, EditableBlock, EditableText, ExternalHint, ListCard } from '../../siteEdit';
import { SITE_LIMITS, editExternal, useSiteEdit } from '../../siteEditContext';
import type { DesignHomeProps } from '../registry';
import { InviteBand, ScHeading, ScallopPlate, TodayChip, Wave } from './SicakBits';
import { nameStyle, scButton, scDark, scDisplay, scLink, scWrap, stoveProducts } from './sicakUi';

// Sıcak ana sayfası: ev yemeği / mahalle kafesi.
// (1) Kapak (şeftali): solda "Bugün açığız" çipi, iri ad, alt başlık, düğmeler ve Google puanı; sağda dantel kenarlı
//     BÜYÜK TABAKTA kapak fotoğrafı (yoksa mekân/ürün fotoğrafı, o da yoksa buğusu tüten çizim), önünde iki küçük tabak
//     (ürün fotoğrafları) ve kuruluş yılı damgası. Alt kenar dalga.
// (2) "Bugün ocakta": öne çıkan ürünler dantel tabaklarda (telefonda yana kayar), sepete ekle/çıkar; altında kategori
//     hapları. (3) "Doyuran menüler": hazır menüler yatay kartlarda. (4) Mutfağımızın hikâyesi: koyu "ocak" bant (iki
//     yanı dalga), büyük tabakta hikâye fotoğrafı, metin ve tarif kartında ustanın sözü. (5) "Misafirlerimiz ne dedi":
//     konuşma balonları. (6) "Sofranız hazır" bandı. Alt bilginin dalgası bandın üstüne biner.

const STOVE_MAX = 8;

export default function SicakHome({ site, mine }: DesignHomeProps) {
    const cart = useSiteCart();
    const edit = useSiteEdit();
    return (
        <SitePage site={site} current="home">
            <main className="flex flex-1 flex-col">
                <Hero site={site} cart={cart} />
                {mine.length > 0 && <section className={cn(scWrap, 'pt-10')}><MyReservations items={mine} /></section>}
                <ExternalHint source="menu"><Stove site={site} cart={cart} /></ExternalHint>
                <ExternalHint source="setMenus"><SetMenus site={site} cart={cart} /></ExternalHint>
                <Story site={site} />
                <Reviews site={site} />
                {edit && (
                    <div className={cn(scWrap, 'flex flex-col gap-4 py-10')}>
                        <EditorGallery site={site} />
                        <EditorVisit site={site} />
                    </div>
                )}
                <InviteBand site={site} />
            </main>
        </SitePage>
    );
}

// ── 1. Kapak ─────────────────────────────────────────────────────────────────────────────────────

function Hero({ site, cart }: { site: PublicSite; cart: SiteCart }) {
    const edit = useSiteEdit();
    const showEmpty = Boolean(edit?.showEmpty);
    const c = site.site;
    const name = restaurantName(site);
    const canReserve = canReserveOnline(site);
    const hasMenu = productCount(site) > 0;
    const actionsX = editExternal(edit, 'heroActions');
    const charWidth = resolveFont(c.font, 'sicak').charWidth.bold;
    const place = site.district || site.city;

    // Kapak tabağı: kapak fotoğrafı; yoksa mekân/ürün fotoğrafı. Küçük tabaklar: kalan fotoğraflardan iki tane.
    const photos = collagePhotos(site, 4);
    const main = c.coverImageUrl ? { url: c.coverImageUrl, isStock: c.coverImageUrl.includes('/shared/stock/'), alt: '' } : photos[0];
    const small = photos.filter(p => p.url !== main?.url).slice(0, 2);

    const actions: { key: string; label: string; to?: string; href?: string }[] = [];
    if (cart.enabled) actions.push({ key: 'siparis', label: 'Sipariş ver', to: '/menu' });
    if (canReserve) actions.push({ key: 'rez', label: 'Masa ayırt', to: RESERVATION_PATH });
    if (actions.length < 2 && hasMenu) actions.push({ key: 'menu', label: 'Menüye bakın', to: '/menu' });
    if (actions.length < 2 && site.phone) actions.push({ key: 'ara', label: 'Hemen arayın', href: telHref(site.phone) });

    return (
        <section id="ust" aria-labelledby="sc-ad" className="relative bg-[var(--site-cover-bg)] text-[var(--site-on-cover)]">
            <div className={cn(scWrap, 'relative grid items-center gap-10 pb-12 pt-10 sm:pt-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-12 lg:pb-16 lg:pt-16')}>
                <div className="@container flex min-w-0 flex-col items-start gap-5">
                    <TodayChip site={site} />
                    <h1 id="sc-ad" className={cn(scDisplay, 'w-full text-balance hyphens-auto')} style={nameStyle(name, charWidth)}>{name}</h1>
                    {(c.tagline || c.headline || showEmpty) && (
                        <EditableText as="p" field="tagline" value={c.tagline} fallback={c.headline} placeholder="Alt başlık yazın"
                            className="m-0 max-w-[36ch] text-[19px] leading-[1.5] text-[var(--site-sub)] sm:text-[21px]" />
                    )}
                    {!edit && actions.length > 0 && (
                        <div {...actionsX} className={cn(actionsX.className, 'mt-1 flex w-full flex-col gap-3 sm:w-auto sm:flex-row')}>
                            {actions.slice(0, 2).map((a, i) => {
                                const cls = i === 0 ? scButton.accent : scButton.soft;
                                return a.to ? <Link key={a.key} to={a.to} className={cls}>{a.label}</Link> : <a key={a.key} href={a.href} className={cls}>{a.label}</a>;
                            })}
                        </div>
                    )}
                    {(c.rating !== null || (place && !edit)) && (
                        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[15px] text-[var(--site-sub)]">
                            {c.rating !== null && (
                                <EditableBlock target="rating" label="Google puanı">
                                    <p className="m-0 flex items-center gap-2">
                                        <span aria-hidden="true" className="text-[18px] leading-none text-[var(--site-accent)]">★</span>
                                        <span><span className="font-bold text-[var(--site-text)]">Google {formatRating(c.rating)}</span>{c.reviewCount !== null && <>, {c.reviewCount.toLocaleString('tr-TR')} yorum</>}</span>
                                    </p>
                                </EditableBlock>
                            )}
                            {place && !edit && <p className="m-0 font-semibold">{place}</p>}
                        </div>
                    )}
                </div>

                <div className="relative mx-auto w-full max-w-[420px] sm:max-w-[500px] lg:max-w-[540px]">
                    <EditableBlock target="photo:cover" label="Kapak fotoğrafı" chip="Fotoğrafı değiştir" className="rounded-full">
                        <ScallopPlate image={main?.url} stock={main?.isStock} alt={main?.alt ?? ''} drawing="pot" eager className="w-full rotate-[-4deg]" />
                    </EditableBlock>
                    {small.map((p, i) => (
                        <ScallopPlate key={p.url} image={p.url} alt={p.alt} stock={p.isStock} size="sm"
                            className={cn('absolute w-[30%]', i === 0 ? '-bottom-2 -left-2 rotate-[8deg] sm:-left-6' : '-bottom-6 left-[24%] -rotate-[6deg] max-sm:hidden')} />
                    ))}
                    {c.foundedYear && (
                        <div className="absolute -right-1 top-[4%] sm:right-0">
                        <EditableBlock target="year" label="Kuruluş yılı" className="rounded-full">
                            <span className="flex h-[92px] w-[92px] rotate-[10deg] flex-col items-center justify-center rounded-full bg-[var(--site-accent)] text-center text-[var(--site-on-accent)] shadow-[0_10px_20px_-12px_color-mix(in_srgb,var(--site-text)_70%,transparent)] sm:h-[108px] sm:w-[108px]">
                                <span className={cn(serif, 'text-[26px] leading-none tabular-nums sm:text-[30px]')}>{c.foundedYear}</span>
                                <span className="mt-0.5 text-[12px] font-bold">{sinceYear(c.foundedYear).slice(String(c.foundedYear).length).trim()}</span>
                            </span>
                        </EditableBlock>
                        </div>
                    )}
                </div>
            </div>
            <Wave top="var(--site-cover-bg)" bottom="var(--site-bg)" />
        </section>
    );
}

// ── 2. Bugün ocakta ──────────────────────────────────────────────────────────────────────────────

function Stove({ site, cart }: { site: PublicSite; cart: SiteCart }) {
    const [announce, setAnnounce] = useState('');
    const products = stoveProducts(site, STOVE_MAX);
    if (products.length === 0) return null;
    const total = productCount(site);
    const categories = site.categories.filter(c => c.products.length > 0);
    const name = restaurantName(site);
    const qty = (id: string) => cart.lines.filter(l => l.kind === 'product' && l.productId === id).reduce((s, l) => s + l.quantity, 0);
    const canAdd = (p: PublicProduct) => { const d = cart.productFor(p.id); return cart.enabled && !!d && !d.isOutOfStock && !p.isOutOfStock; };
    return (
        <section aria-labelledby="sc-ocak" className={cn(scWrap, 'flex flex-col gap-8 py-14 sm:py-20')}>
            <ScHeading id="sc-ocak" kicker="Bugün ocakta" title="Mutfaktan sıcak sıcak"
                aside={<Link to="/menu" className={scLink}>Bütün menü, {total} çeşit</Link>} />
            <ul className="-mx-4 m-0 flex list-none snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-3 pt-2 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-x-6 sm:gap-y-10 sm:overflow-visible sm:px-0 md:grid-cols-3 lg:grid-cols-4 [&::-webkit-scrollbar]:hidden">
                {products.map(p => (
                    <li key={p.id} className="w-[68%] shrink-0 snap-start sm:w-auto">
                        <StoveCard product={p} restaurant={name} quantity={qty(p.id)} canAdd={canAdd(p)}
                            onAdd={() => { cart.addProduct(p.id); setAnnounce(`${p.name} sepete eklendi.`); }}
                            onRemove={() => cart.removeProduct(p.id)} />
                    </li>
                ))}
            </ul>
            {categories.length > 1 && (
                <nav aria-label="Menü bölümleri" className="flex flex-wrap gap-2">
                    {categories.slice(0, 10).map(c => (
                        <Link key={c.id} to={`/menu#paket-${c.id}`}
                            className="inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-dashed border-[var(--site-border-mid)] px-4 text-[15px] font-semibold text-[var(--site-text)] no-underline transition-colors hover:border-solid hover:border-[var(--site-accent)]">
                            {c.name}<span className="text-[13px] tabular-nums text-[var(--site-sub)]">{c.products.length}</span>
                        </Link>
                    ))}
                </nav>
            )}
            <p className="sr-only" aria-live="polite">{announce}</p>
        </section>
    );
}

function StoveCard({ product, restaurant, quantity, canAdd, onAdd, onRemove }: {
    product: PublicProduct; restaurant: string; quantity: number; canAdd: boolean; onAdd: () => void; onRemove: () => void;
}) {
    const soldOut = product.isOutOfStock;
    const inCart = quantity > 0;
    const description = product.description?.trim();
    return (
        <article className="flex h-full flex-col items-center gap-3 text-center">
            <ScallopPlate image={product.imageUrl} alt={product.name} stock={product.isStockImage} name={product.name || restaurant}
                dim={soldOut} className="w-full max-w-[240px]">
                {product.isFeatured && !soldOut && (
                    <span className="absolute left-[2%] top-[6%] rotate-[-8deg] rounded-full bg-[var(--site-accent)] px-2.5 py-1 text-[12px] font-bold text-[var(--site-on-accent)]">Ustanın seçimi</span>
                )}
            </ScallopPlate>
            <h3 className={cn(serif, 'm-0 break-words text-[20px] leading-[1.15]', soldOut && 'text-[var(--site-sub)]')}>{product.name}</h3>
            {description && <p className="m-0 line-clamp-2 max-w-[30ch] text-sm leading-snug text-[var(--site-sub)]">{description}</p>}
            <div className="mt-auto flex min-h-11 items-center gap-3">
                <span className={cn('whitespace-nowrap text-[17px] font-extrabold tabular-nums', soldOut ? 'text-[var(--site-sub)] line-through decoration-1' : 'text-[var(--site-text)]')}>
                    {formatSitePrice(product.price)}
                </span>
                {soldOut ? <span className="text-[13px] font-bold text-[var(--site-sub)]">Bugünlük bitti</span>
                    : inCart ? (
                        <span className="flex items-center rounded-[14px] bg-[var(--site-accent)] text-[var(--site-on-accent)]">
                            <button type="button" onClick={onRemove} aria-label={`${product.name} bir azalt`} className="flex h-11 w-10 items-center justify-center rounded-[14px]">
                                <Minus className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
                            </button>
                            <span className="min-w-5 text-center text-[15px] font-bold tabular-nums">{quantity}</span>
                            <button type="button" onClick={onAdd} disabled={!canAdd} aria-label={`${product.name} bir artır`} className="flex h-11 w-10 items-center justify-center rounded-[14px] disabled:opacity-40">
                                <Plus className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
                            </button>
                        </span>
                    ) : canAdd ? (
                        <button type="button" onClick={onAdd} aria-label={`${product.name} sepete ekle`}
                            className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-[var(--site-accent)] text-[var(--site-on-accent)] transition-[transform,filter] hover:brightness-105 active:scale-95 motion-reduce:transition-none">
                            <Plus className="h-5 w-5" strokeWidth={2.5} aria-hidden="true" />
                        </button>
                    ) : null}
            </div>
        </article>
    );
}

// ── 3. Doyuran menüler ───────────────────────────────────────────────────────────────────────────

function menuItems(menu: OnlineSetMenu): string {
    return menu.slots.map(slot => (slot.isFixed || slot.options.length === 1) ? (slot.options[0]?.productName ?? slot.name) : `${slot.name} seçimi`).join(' · ');
}

function SetMenus({ site, cart }: { site: PublicSite; cart: SiteCart }) {
    const menus = (site.setMenus ?? []).filter(m => m.isAvailable);
    if (menus.length === 0) return null;
    const list = [...menus.filter(m => m.isFeatured), ...menus.filter(m => !m.isFeatured)].slice(0, 4);
    return (
        <section aria-labelledby="sc-menuler" className="bg-[var(--site-bg)]">
            <div className={cn(scWrap, 'flex flex-col gap-8 pb-14 sm:pb-20')}>
                <ScHeading id="sc-menuler" kicker="Karnınız doysun" title="Hazır menüler"
                    aside={<Link to="/menu#paket-menuler" className={scLink}>{cart.enabled ? 'Menüden seçin' : 'Menüde görün'}</Link>} />
                <ul className="m-0 grid list-none gap-4 p-0 md:grid-cols-2">
                    {list.map(m => {
                        const items = menuItems(m);
                        return (
                            <li key={m.id}>
                                <Link to="/menu#paket-menuler" className="flex h-full items-center gap-4 rounded-[28px] bg-[var(--site-card)] p-3 pr-5 text-[var(--site-text)] no-underline shadow-[inset_0_0_0_1px_var(--site-border)] transition-shadow hover:shadow-[inset_0_0_0_2px_var(--site-accent)] sm:gap-5 sm:p-4">
                                    <ScallopPlate image={m.imageUrl} alt="" stock={m.isStockImage} name={m.name} size="sm" className="w-[96px] shrink-0 sm:w-[120px]" />
                                    <span className="flex min-w-0 flex-col gap-1">
                                        <span className={cn(serif, 'text-[21px] leading-tight')}>{m.name}</span>
                                        {items && <span className="line-clamp-2 text-sm text-[var(--site-sub)]">{items}</span>}
                                        <span className="mt-1 flex items-baseline gap-2">
                                            <span className="text-[18px] font-extrabold tabular-nums text-[var(--site-accent-text)]">{formatSitePrice(m.price)}</span>
                                            {m.regularPrice > m.price && <s className="text-[13px] tabular-nums text-[var(--site-sub)]"><span className="sr-only">Normal fiyatı </span>{formatSitePrice(m.regularPrice)}</s>}
                                        </span>
                                    </span>
                                </Link>
                            </li>
                        );
                    })}
                </ul>
            </div>
        </section>
    );
}

// ── 4. Mutfağımızın hikâyesi (koyu "ocak" bant) ──────────────────────────────────────────────────

function Story({ site }: { site: PublicSite }) {
    const edit = useSiteEdit();
    const showEmpty = Boolean(edit?.showEmpty);
    const c = site.site;
    if (!c.about && !c.founderQuote && !showEmpty) return null;
    return (
        <section aria-labelledby="sc-hikaye">
            <Wave top="var(--site-bg)" bottom="var(--site-paper)" />
            <div className={scDark}>
                <div className={cn(scWrap, 'grid items-center gap-10 py-12 sm:py-16 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:gap-16')}>
                    <div className="mx-auto w-full max-w-[400px]">
                        <EditableBlock target="photo:about" label="Hikâye fotoğrafı" chip="Fotoğrafı değiştir" className="rounded-full">
                            <ScallopPlate image={c.aboutImageUrl} alt="" stock={c.aboutImageUrl.includes('/shared/stock/')} drawing="pot" className="w-full rotate-[3deg]" />
                        </EditableBlock>
                    </div>
                    <div className="flex min-w-0 flex-col gap-6">
                        <p className="m-0 text-[15px] font-bold text-[var(--site-accent-text)]">Mutfağımızın hikâyesi</p>
                        <h2 id="sc-hikaye" className={cn(scDisplay, 'text-balance text-[36px] sm:text-[50px]')}>
                            {c.storyTitle || (c.foundedYear ? `${sinceYear(c.foundedYear)} aynı ocak başında` : 'Bu mutfağın hikâyesi')}
                        </h2>
                        {(c.about || showEmpty) && (
                            <EditableText as="p" field="about" value={c.about} multiline placeholder="Hikâyenizi yazın: nasıl başladınız, neyi farklı yapıyorsunuz."
                                className={cn('m-0 whitespace-pre-line text-[17px] leading-[1.75] text-[var(--site-on-paper-sub)]', !edit && 'line-clamp-[7]')} />
                        )}
                        {(c.founderQuote || showEmpty) && (
                            <figure className="m-0 flex max-w-[560px] -rotate-[1.2deg] flex-col gap-3 rounded-[20px] border-2 border-dashed border-[color-mix(in_srgb,var(--site-accent)_55%,var(--site-card))] bg-[var(--site-card)] p-6 text-[var(--site-text)] [--site-accent-text:var(--site-accent)]">
                                <blockquote className={cn(serif, 'm-0 text-[21px] leading-[1.35] sm:text-[24px]')}>
                                    “<EditableText field="founderQuote" value={c.founderQuote} multiline placeholder="Ustanın tek cümlelik sözü" />”
                                </blockquote>
                                {(c.founderName || edit) && (
                                    <figcaption className="text-[15px] text-[var(--site-sub)]">
                                        <EditableText field="founderName" value={c.founderName} placeholder="Ustanın adı" className="font-bold text-[var(--site-text)]" />
                                        {(c.founderTitle || edit) && <>, <EditableText field="founderTitle" value={c.founderTitle} placeholder="Unvanı" /></>}
                                    </figcaption>
                                )}
                            </figure>
                        )}
                        {!edit && hasAboutPage(site) && <Link to="/hakkimizda" className={cn(scLink, 'self-start')}>Hikâyenin devamı</Link>}
                    </div>
                </div>
            </div>
            <Wave top="var(--site-paper)" bottom="var(--site-bg)" flip />
        </section>
    );
}

// ── 5. Misafirlerimiz ne dedi ────────────────────────────────────────────────────────────────────

function Reviews({ site }: { site: PublicSite }) {
    const edit = useSiteEdit();
    const c = site.site;
    const reviews = c.featuredReviews;
    if (reviews.length === 0 && !edit?.showEmpty) return null;
    return (
        <section aria-labelledby="sc-notlar" className={cn(scWrap, 'flex flex-col gap-10 py-14 sm:py-20')}>
            <ScHeading id="sc-notlar" kicker="Misafir defteri" title="Misafirlerimiz ne dedi?"
                aside={c.rating !== null && c.reviewsUrl && !edit
                    ? <a href={c.reviewsUrl} target="_blank" rel="noopener noreferrer" className={scLink}>Google'da {formatRating(c.rating)}{c.reviewCount !== null && `, ${c.reviewCount.toLocaleString('tr-TR')} yorum`}</a>
                    : undefined} />
            <ul className="m-0 grid list-none gap-x-5 gap-y-8 p-0 md:grid-cols-3">
                {reviews.slice(0, SITE_LIMITS.review.max).map((r, i) => {
                    const warm = i % 3 === 1;
                    return (
                        <li key={i} className="min-w-0">
                            <ListCard list="reviews" index={i} count={reviews.length} label="Yorum" className="h-full rounded-[28px]">
                                <figure className="m-0 flex h-full flex-col gap-4">
                                    <blockquote className={cn('relative m-0 flex-1 rounded-[28px] p-6 text-[17px] leading-[1.6] sm:p-7',
                                        warm ? 'bg-[var(--site-alt)]' : 'bg-[var(--site-card)] shadow-[inset_0_0_0_1px_var(--site-border)]')}>
                                        “<EditableText field={`review:${i}:text`} value={r.text} multiline placeholder="Yorum" />”
                                        {/* Balonun kuyruğu. */}
                                        <svg aria-hidden="true" viewBox="0 0 28 18" className="absolute -bottom-[15px] left-9 h-[18px] w-7">
                                            <path d="M0 0h28L6 18Z" fill={warm ? 'var(--site-alt)' : 'var(--site-card)'} />
                                            {!warm && <path d="M0 0 6 18 28 0" fill="none" stroke="var(--site-border)" strokeWidth="1" />}
                                        </svg>
                                    </blockquote>
                                    <figcaption className="pl-6 text-sm">
                                        <EditableText field={`review:${i}:author`} value={r.author} placeholder="Ad" className="font-bold" />
                                        {(r.source || edit) && <span className="text-[var(--site-sub)]">, <EditableText field={`review:${i}:source`} value={r.source} placeholder="Kaynak" /></span>}
                                    </figcaption>
                                </figure>
                            </ListCard>
                        </li>
                    );
                })}
            </ul>
            <AddCard list="reviews" label="Yorum ekle" count={reviews.length} max={SITE_LIMITS.review.max} />
        </section>
    );
}

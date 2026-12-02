import { useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { canReserveOnline, type PublicSite } from '@/features/customerSite/types';
import { useOnlineOrdering } from '@/features/delivery/useOnlineOrderingAvailable';
import { useSiteCart, type SiteCart } from '@/features/delivery/useSiteCart';
import { cn } from '@/lib/utils';
import { StockImageLabel } from '../../../components/StockImageLabel';
import { MyReservations } from '../../SiteChrome';
import { SitePage } from '../../SiteFrame';
import { EditorGallery, EditorVisit } from '../../EditorExtras';
import { SlotsSummary } from '../../SiteSetMenus';
import { RESERVATION_PATH, formatRating, hasAboutPage, productCount, serif, sinceYear } from '../../siteParts';
import { directionsUrl, formatSitePrice, initials, telHref } from '../../siteTheme';
import { fullAddress, restaurantName } from '../../useSite';
import { AddCard, EditableBlock, EditableText, EmptySlot, ExternalHint, ListCard } from '../../siteEdit';
import { SITE_LIMITS, editExternal, useSiteEdit } from '../../siteEditContext';
import type { DesignHomeProps } from '../registry';
import { deliveryFacts } from '../esnaf/esnafParts';
import { Burst, CallBento, OpenTag, PhoneGlyph, Tag } from './RenkliBits';
import { RenkliItems } from './RenkliMenuParts';
import {
    posterFit, rkButton, rkGap, rkLabel, rkLink, rkPoster, rkRound, rkTitle, rkTone, rkToneAccent, rkToneSub, rkWrap,
    type RkTone,
} from './renkliParts';

// "Renkli ve sıcak" ana sayfası: mahalle lokantasının AFİŞ DUVARI. Kum zeminde kutu kutu (bento) renkli bloklar:
// (1) Afiş: kapak renginde büyük blok, köşede güneş ışınları, semt etiketi ve "şu an açık" etiketi, kuruluş yılı patlama
//     rozeti, dev kalın ad, alt başlık, ana düğme. Yanında iki blok: kapak fotoğrafı (yoksa hardal "Bugün menüde"
//     blokunda kategori etiketleri) ve mürekkep telefon bloğu.
// (2) Seçim blokları: Eve gelsin (vurgu), Masa ayırt (menü kutusu rengi), Google puanı (krem), Menü (hardal); verisi olan.
// (3) "Bugün menüde": solda menü kutusu renginde yapışkan blok (kategoriler etiket etiket), sağda seçili kategorinin
//     ürünleri delikli fiyat etiketli kartlarda; online sipariş açıkken + / − ile sepete.
// (4) Hazır menüler: renk renk bloklar, fiyat güneş rozetinde. (5) Hikâye bloğu + fotoğraf + ustanın sözü (hardal).
// (6) Yorumlar. (7) Bento çağrı bandı. Verisi olmayan blok çizilmez.

const MENU_ROWS = 6;

export default function RenkliHome({ site, mine }: DesignHomeProps) {
    const cart = useSiteCart();
    const edit = useSiteEdit();
    return (
        <SitePage site={site} current="home">
            <main className="flex flex-1 flex-col">
                <PosterWall site={site} cart={cart} />
                {mine.length > 0 && <section className={cn(rkWrap, 'pt-4')}><div className={cn('p-5 md:p-8', rkRound, rkTone.card)}><MyReservations items={mine} /></div></section>}
                <Choices site={site} cart={cart} />
                <ExternalHint source="menu"><TodayMenu site={site} cart={cart} /></ExternalHint>
                <ExternalHint source="setMenus"><SetMenus site={site} cart={cart} /></ExternalHint>
                <Story site={site} />
                <Reviews site={site} />
                <CallBento site={site} />
                {edit && (
                    <div className={cn(rkWrap, 'flex flex-col gap-4 py-10')}>
                        <EditorGallery site={site} />
                        <EditorVisit site={site} />
                    </div>
                )}
            </main>
        </SitePage>
    );
}

// ── 1. Afiş duvarı ───────────────────────────────────────────────────────────────────────────────

function PosterWall({ site, cart }: { site: PublicSite; cart: SiteCart }) {
    const edit = useSiteEdit();
    const showEmpty = Boolean(edit?.showEmpty);
    const c = site.site;
    const name = restaurantName(site);
    const place = site.district || site.city;
    const actionsX = editExternal(edit, 'heroActions');
    const photo = c.coverImageUrl;
    const categories = site.categories.filter(cat => cat.products.length > 0);

    const primary = cart.enabled ? { label: 'Sipariş ver', to: '/siparis' }
        : canReserveOnline(site) ? { label: 'Masa ayırt', to: RESERVATION_PATH }
            : productCount(site) > 0 ? { label: 'Menüyü gör', to: '/menu' } : null;
    const secondary = primary?.to !== '/menu' && productCount(site) > 0 ? { label: 'Menü', to: '/menu' } : null;

    const sideTiles: ReactNode[] = [];
    if (photo) {
        sideTiles.push(
            <EditableBlock key="foto" target="photo:cover" label="Kapak fotoğrafı" chip="Fotoğrafı değiştir" className={rkRound}>
                <div className={cn('relative h-full min-h-[240px] overflow-hidden bg-[var(--site-placeholder)] lg:min-h-0', rkRound)}>
                    <img src={photo} alt="" className="absolute inset-0 h-full w-full object-cover" />
                    {photo.includes('/shared/stock/') && <StockImageLabel className="bottom-3 right-3" />}
                </div>
            </EditableBlock>,
        );
    } else if (categories.length > 0 && !edit) {
        sideTiles.push(
            <div key="kat" className={cn('rk-dots flex h-full min-h-[200px] flex-col gap-4 p-6 sm:p-7', rkRound, rkTone.mustard)}>
                <p className={cn('m-0', rkLabel)}>Bugün menüde</p>
                <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
                    {categories.slice(0, 6).map((cat, i) => (
                        <li key={cat.id}>
                            <Link to="/menu" className={cn('rk-sticker inline-flex min-h-11 items-center rounded-full px-4 text-[16px] font-extrabold no-underline', i % 2 ? rkTone.card : rkTone.paper)}
                                style={{ '--rk-tilt': `${i % 2 ? 3 : -3}deg` } as CSSProperties}>
                                {cat.name}
                            </Link>
                        </li>
                    ))}
                </ul>
                <Link to="/menu" className={cn(rkLink, 'mt-auto self-start')}>Bütün menü, {productCount(site)} çeşit</Link>
            </div>,
        );
    } else if (showEmpty) {
        sideTiles.push(<EmptySlot key="bos" target="photo:cover" title="+ Kapak fotoğrafı ekle" className={cn('min-h-[200px] bg-[var(--site-card)]', rkRound)} />);
    }
    if (site.phone && !edit) {
        sideTiles.push(
            <ExternalHint key="tel" source="restaurant">
                <a href={telHref(site.phone)} className={cn('rk-lift rk-on-color group flex h-full min-h-[170px] flex-col gap-3 p-6 no-underline sm:p-7', rkRound, rkTone.paper)}>
                    <span className={cn(rkLabel, rkToneAccent.paper)}>Telefonla sipariş, bilgi</span>
                    <span className={cn(serif, 'mt-auto flex items-center gap-3 break-all text-[32px] leading-none tabular-nums sm:text-[38px]')}>
                        <PhoneGlyph className="h-[0.8em] w-[0.8em] shrink-0 text-[var(--site-mustard-text)]" /><span className="sr-only">Ara: </span>{site.phone}
                    </span>
                </a>
            </ExternalHint>,
        );
    }

    return (
        <section aria-labelledby="rk-ad" className={cn(rkWrap, 'pt-3 sm:pt-4')}>
            <div className={cn('grid', rkGap, sideTiles.length > 0 && 'lg:grid-cols-12', sideTiles.length > 1 && 'lg:grid-rows-[minmax(0,1.25fr)_minmax(0,1fr)]')}>
                <div className={cn('rk-on-color relative flex min-h-[440px] flex-col overflow-hidden p-6 sm:min-h-[520px] sm:p-10 lg:p-12', rkRound, rkTone.cover,
                    sideTiles.length > 0 && 'lg:col-span-8', sideTiles.length > 1 && 'lg:row-span-2')}>
                    <span aria-hidden="true" className="rk-rays pointer-events-none absolute inset-0" />
                    <div className="relative flex flex-wrap items-center gap-2 pr-[110px] sm:pr-[150px]">
                        {place && <Tag tone="card" hole>{place}</Tag>}
                        <OpenTag site={site} tone="mustard" />
                    </div>
                    {c.foundedYear && (
                        <div className="absolute right-4 top-4 sm:right-8 sm:top-8"><EditableBlock target="year" label="Kuruluş yılı" className="rounded-full">
                            <Burst tone="mustard" tilt={12} className="h-[100px] w-[100px] sm:h-[136px] sm:w-[136px]">
                                <span className={cn(serif, 'text-[24px] tabular-nums sm:text-[32px]')}>{c.foundedYear}</span>
                                <span className="mt-0.5 text-[12px] font-extrabold sm:text-[14px]">{sinceYear(c.foundedYear).slice(String(c.foundedYear).length)}</span>
                            </Burst>
                        </EditableBlock></div>
                    )}
                    <div className="relative mt-auto flex min-w-0 flex-col items-start gap-5 pt-10 [container-type:inline-size]">
                        <h1 id="rk-ad" className={cn(rkPoster, 'w-full text-balance')} style={posterFit(name, c.font)}>{name}</h1>
                        {(c.tagline || c.headline || showEmpty) && (
                            <EditableText as="p" field="tagline" value={c.tagline} fallback={c.headline} placeholder="Alt başlık yazın"
                                className={cn('m-0 max-w-[40ch] text-[18px] font-semibold leading-snug sm:text-[21px]', rkToneSub.cover)} />
                        )}
                        {!edit && primary && (
                            <div {...actionsX} className={cn(actionsX.className, 'flex w-full flex-col gap-3 sm:w-auto sm:flex-row')}>
                                <Link to={primary.to} className={rkButton.pop}>{primary.label}</Link>
                                {secondary && <Link to={secondary.to} className={rkButton.line}>{secondary.label}</Link>}
                            </div>
                        )}
                    </div>
                </div>
                {sideTiles.map((tile, i) => <div key={i} className="min-w-0 lg:col-span-4">{tile}</div>)}
            </div>
        </section>
    );
}

// ── 2. Seçim blokları ────────────────────────────────────────────────────────────────────────────

interface ChoiceTile { key: string; tone: RkTone; label: string; title: ReactNode; text?: ReactNode; to?: string; href?: string; external?: boolean; wrap?: (n: ReactNode) => ReactNode }

function Choices({ site, cart }: { site: PublicSite; cart: SiteCart }) {
    const edit = useSiteEdit();
    const ordering = useOnlineOrdering();
    const c = site.site;
    const address = fullAddress(site);
    const tiles: ChoiceTile[] = [];
    if (cart.enabled && !edit) {
        const { minutes, minOrder } = deliveryFacts(ordering);
        const facts = [minutes ? `~${minutes} dk` : null, minOrder ? `en az ${formatSitePrice(minOrder)}` : null].filter(Boolean).join(' · ');
        const closed = ordering && !ordering.isOpen ? (ordering.message || 'Şu an sipariş alınmıyor') : null;
        tiles.push({ key: 'eve', tone: 'accent', label: 'Paket sipariş', title: 'Eve gelsin', text: closed ?? (facts || 'Online sipariş'), to: '/siparis' });
    }
    if (canReserveOnline(site) && !edit) tiles.push({ key: 'masa', tone: 'menu', label: 'Rezervasyon', title: 'Masa ayırt', text: 'Gün ve saati seçin', to: RESERVATION_PATH });
    if (c.rating !== null) {
        tiles.push({
            key: 'puan', tone: 'card', label: 'Google puanı', title: <span className="tabular-nums">{formatRating(c.rating)}<span className="text-[0.5em]"> / 5</span></span>,
            text: c.reviewCount !== null ? `${c.reviewCount.toLocaleString('tr-TR')} yorum` : undefined,
            href: c.reviewsUrl && !edit ? c.reviewsUrl : undefined, external: true,
            wrap: n => <EditableBlock target="rating" label="Google puanı" className={cn('h-full', rkRound)}>{n}</EditableBlock>,
        });
    }
    if (productCount(site) > 0 && !edit) tiles.push({ key: 'menu', tone: 'mustard', label: 'Menü', title: `${productCount(site)} çeşit`, text: 'Fiyatlarıyla bütün menü', to: '/menu' });
    else if (address && !edit) tiles.push({ key: 'yol', tone: 'mustard', label: 'Yol tarifi', title: site.district || site.city || 'Harita', text: site.openAddress || address, href: directionsUrl(address), external: true });
    if (tiles.length === 0) return null;

    return (
        <nav aria-label="Hızlı seçim" className={cn(rkWrap, 'pt-3 sm:pt-4')}>
            <ul className={cn('m-0 grid list-none grid-cols-2 p-0', rkGap, tiles.length >= 3 && 'lg:grid-cols-4', tiles.length === 3 && 'lg:grid-cols-3')}>
                {tiles.map((t, i) => {
                    const body = (
                        <>
                            <span className={cn(rkLabel, 'text-[11px] sm:text-[12px]', rkToneAccent[t.tone])}>{t.label}</span>
                            <span className={cn(serif, 'mt-auto break-words text-[30px] leading-[0.92] sm:text-[42px]')}>{t.title}</span>
                            {t.text && <span className={cn('line-clamp-2 text-[13px] font-semibold leading-snug sm:text-[15px]', rkToneSub[t.tone])}>{t.text}</span>}
                        </>
                    );
                    const cls = cn('rk-on-color relative flex h-full min-h-[150px] flex-col gap-2 p-5 no-underline sm:min-h-[180px] sm:p-6', rkRound, rkTone[t.tone], (t.to || t.href) && 'rk-lift');
                    const tile = t.to ? <Link to={t.to} className={cls}>{body}</Link>
                        : t.href ? <a href={t.href} target={t.external ? '_blank' : undefined} rel={t.external ? 'noopener noreferrer' : undefined} className={cls}>{body}</a>
                            : <div className={cls}>{body}</div>;
                    return (
                        <li key={t.key} className={cn('min-w-0', tiles.length % 2 === 1 && i === tiles.length - 1 && 'col-span-2 lg:col-span-1')}>
                            {t.wrap ? t.wrap(tile) : tile}
                        </li>
                    );
                })}
            </ul>
        </nav>
    );
}

// ── 3. Bugün menüde ──────────────────────────────────────────────────────────────────────────────

function TodayMenu({ site, cart }: { site: PublicSite; cart: SiteCart }) {
    const categories = site.categories.filter(c => c.products.length > 0);
    const [selected, setSelected] = useState<string | null>(null);
    const [announce, setAnnounce] = useState('');
    if (categories.length === 0) return null;
    const active = categories.find(c => c.id === selected) ?? categories[0];
    const name = restaurantName(site);
    const items = active.products.slice(0, MENU_ROWS);
    const more = active.products.length - items.length;
    const qty = (id: string) => cart.lines.filter(l => l.kind === 'product' && l.productId === id).reduce((s, l) => s + l.quantity, 0);
    const canAdd = (id: string) => { const d = cart.productFor(id); return cart.enabled && !!d && !d.isOutOfStock; };

    return (
        <section id="menu" aria-labelledby="rk-menu" className={cn(rkWrap, 'scroll-mt-24 py-10 sm:py-14')}>
            <div className={cn('grid items-start', rkGap, 'lg:grid-cols-[minmax(0,4fr)_minmax(0,9fr)]')}>
                <div className={cn('rk-on-color relative flex flex-col gap-5 overflow-hidden p-6 sm:p-8 lg:sticky lg:top-28', rkRound, rkTone.menu)}>
                    <span aria-hidden="true" className="rk-rays pointer-events-none absolute inset-0" />
                    <div className="relative flex items-start justify-between gap-3">
                        <h2 id="rk-menu" className={cn(rkPoster, 'text-[46px] sm:text-[58px]')}>Bugün menüde</h2>
                        <Burst tone="mustard" tilt={10} className="h-[78px] w-[78px]">
                            <span className={cn(serif, 'text-[24px] tabular-nums')}>{productCount(site)}</span>
                            <span className="text-[10px] font-extrabold uppercase">çeşit</span>
                        </Burst>
                    </div>
                    <div role="group" aria-label="Kategoriler" className="relative -mx-6 flex gap-2 overflow-x-auto px-6 pb-1 [scrollbar-width:none] sm:-mx-8 sm:px-8 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0 [&::-webkit-scrollbar]:hidden">
                        {categories.map(cat => {
                            const on = cat.id === active.id;
                            return (
                                <button key={cat.id} type="button" aria-pressed={on} onClick={() => setSelected(cat.id)}
                                    className={cn('inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 text-[15px] font-extrabold transition-colors',
                                        on ? 'bg-[var(--site-mustard)] text-[var(--site-text)]' : 'bg-[color-mix(in_srgb,var(--site-on-menu-box)_14%,transparent)] text-[var(--site-on-menu-box)] hover:bg-[color-mix(in_srgb,var(--site-on-menu-box)_24%,transparent)]')}>
                                    {cat.name}<span className="text-[12px] tabular-nums opacity-80">{cat.products.length}</span>
                                </button>
                            );
                        })}
                    </div>
                    <div className="relative flex flex-col gap-3 sm:flex-row lg:flex-col xl:flex-row">
                        {cart.enabled && <Link to="/siparis" className={rkButton.pop}>Sipariş ver</Link>}
                        <Link to="/menu" className={rkButton.line}>Bütün menü</Link>
                    </div>
                </div>
                <div className="flex min-w-0 flex-col gap-3">
                    <RenkliItems restaurant={name} items={items.map(p => {
                        const q = qty(p.id);
                        return {
                            id: p.id, name: p.name, price: p.price, imageUrl: p.imageUrl, isStockImage: p.isStockImage, description: p.description,
                            soldOut: p.isOutOfStock, featured: p.isFeatured, prepMinutes: p.prepMinutes, quantity: q,
                            readOnly: q === 0 && !canAdd(p.id),
                            onAdd: () => { cart.addProduct(p.id); setAnnounce(`${p.name} sepete eklendi.`); },
                            onRemove: () => cart.removeProduct(p.id),
                        };
                    })} />
                    {more > 0 && (
                        <Link to="/menu" className={cn('flex min-h-14 items-center justify-center rounded-full bg-[var(--site-text)] px-6 text-[15px] font-extrabold text-[var(--site-bg)] no-underline hover:brightness-125')}>
                            {active.name}: {more} çeşit daha
                        </Link>
                    )}
                </div>
            </div>
            <p className="sr-only" aria-live="polite">{announce}</p>
        </section>
    );
}

// ── 4. Hazır menüler ─────────────────────────────────────────────────────────────────────────────

const SET_TONES: RkTone[] = ['mustard', 'cover', 'menu', 'paper'];

function SetMenus({ site, cart }: { site: PublicSite; cart: SiteCart }) {
    const menus = (site.setMenus ?? []).filter(m => m.isAvailable);
    if (menus.length === 0) return null;
    return (
        <section aria-labelledby="rk-hazir" className={cn(rkWrap, 'flex flex-col gap-6 pb-10 sm:pb-14')}>
            <div className="flex flex-wrap items-end justify-between gap-3">
                <h2 id="rk-hazir" className={rkTitle}>Hazır menüler</h2>
                <Tag tone="paper" hole>Tek fiyat, birkaç lezzet</Tag>
            </div>
            <ul className={cn('m-0 grid list-none p-0', rkGap, 'sm:grid-cols-2 lg:grid-cols-3')}>
                {menus.map((m, i) => {
                    const tone = SET_TONES[i % SET_TONES.length];
                    return (
                        <li key={m.id} className="min-w-0">
                            <article className={cn('rk-on-color relative flex h-full min-h-[240px] flex-col gap-3 overflow-hidden p-6 [--site-accent-text:currentColor] sm:p-7', rkRound, rkTone[tone])}>
                                <span aria-hidden="true" className="rk-dots pointer-events-none absolute inset-0 opacity-60" />
                                <div className="relative flex items-start justify-between gap-3">
                                    <div className="flex min-w-0 flex-col gap-2">
                                        {m.isFeatured && <span className={cn(rkLabel, rkToneAccent[tone])}>Ustanın seçimi</span>}
                                        <h3 className={cn(serif, 'm-0 break-words text-[30px] leading-[0.95] sm:text-[34px]')}>{m.name}</h3>
                                    </div>
                                    <Burst tone={tone === 'mustard' ? 'paper' : 'mustard'} tilt={i % 2 ? -10 : 10} className="h-[96px] w-[96px]">
                                        <span className={cn(serif, 'whitespace-nowrap text-[19px] tabular-nums')}>{formatSitePrice(m.price)}</span>
                                    </Burst>
                                </div>
                                <SlotsSummary menu={m} className={cn('relative text-[15px] font-medium leading-snug [--site-muted:currentColor]', rkToneSub[tone])} />
                                <Link to="/menu#paket-menuler" className={cn(rkLink, 'relative mt-auto self-start')}>{cart.enabled ? 'Menüyü seç' : 'Menüde gör'}</Link>
                            </article>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}

// ── 5. Hikâye ────────────────────────────────────────────────────────────────────────────────────

function Story({ site }: { site: PublicSite }) {
    const edit = useSiteEdit();
    const showEmpty = Boolean(edit?.showEmpty);
    const c = site.site;
    if (!c.about && !c.founderQuote && !c.founderName && !showEmpty) return null;
    const photo = c.aboutImageUrl || c.founderPhotoUrl;
    const photoTarget = c.aboutImageUrl ? 'photo:about' : 'photo:founder';
    const hasQuote = Boolean(c.founderQuote || showEmpty);
    return (
        <section aria-labelledby="rk-hikaye" className={cn(rkWrap, 'pb-10 sm:pb-14')}>
            <div className={cn('grid', rkGap, 'lg:grid-cols-12')}>
                <div className={cn('rk-on-color flex flex-col gap-5 p-6 sm:p-10 lg:col-span-7', rkRound, rkTone.story, !photo && !hasQuote && 'lg:col-span-12')}>
                    <p className={cn('m-0', rkLabel, rkToneAccent.story)}>Hikâyemiz</p>
                    {edit ? (
                        <EditableText as="h2" id="rk-hikaye" field="storyTitle" value={c.storyTitle} placeholder="Hikâye başlığı" fallback="Bizim mutfak"
                            className={cn(rkPoster, 'text-[44px] sm:text-[60px]')} />
                    ) : (
                        <h2 id="rk-hikaye" className={cn(rkPoster, 'text-balance text-[44px] sm:text-[60px]')}>{c.storyTitle || 'Bizim mutfak'}</h2>
                    )}
                    {(c.about || showEmpty) && (
                        <EditableText as="p" field="about" value={c.about} multiline placeholder="Hikâyenizi yazın: nasıl başladınız, neyi farklı yapıyorsunuz."
                            className={cn('m-0 max-w-[60ch] whitespace-pre-line text-[17px] leading-[1.7]', rkToneSub.story, !edit && 'line-clamp-[7]')} />
                    )}
                    {!edit && hasAboutPage(site) && <Link to="/hakkimizda" className={cn(rkLink, 'mt-auto self-start')}>Hikâyenin devamı</Link>}
                </div>
                {(photo || hasQuote || showEmpty) && (
                    <div className={cn('grid min-w-0', rkGap, 'sm:grid-cols-2 lg:col-span-5 lg:grid-cols-1')}>
                        {photo ? (
                            <EditableBlock target={photoTarget} label="Hikâye fotoğrafı" chip="Fotoğrafı değiştir" className={rkRound}>
                                <div className={cn('relative h-full min-h-[240px] overflow-hidden bg-[var(--site-placeholder)]', rkRound)}>
                                    <img src={photo} alt="" className="absolute inset-0 h-full w-full object-cover" />
                                    {photo.includes('/shared/stock/') && <StockImageLabel className="bottom-3 right-3" />}
                                </div>
                            </EditableBlock>
                        ) : showEmpty ? <EmptySlot target="photo:about" title="+ Hikâye fotoğrafı ekle" className={cn('min-h-[200px] bg-[var(--site-card)]', rkRound)} /> : null}
                        {hasQuote && (
                            <figure className={cn('relative m-0 flex flex-col gap-4 p-6 sm:p-8', rkRound, rkTone.mustard)}>
                                <span aria-hidden="true" className={cn(serif, 'absolute right-5 top-1 text-[110px] leading-none opacity-25')}>“</span>
                                <blockquote className={cn(serif, 'relative m-0 text-[26px] leading-[1.08] sm:text-[30px]')}>
                                    <EditableText field="founderQuote" value={c.founderQuote} multiline placeholder="Ustanın tek cümlelik sözü" />
                                </blockquote>
                                {(c.founderName || showEmpty) && (
                                    <figcaption className="mt-auto flex items-center gap-3">
                                        <span aria-hidden="true" className={cn(serif, 'flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[16px]', rkTone.paper)}>{initials(c.founderName || restaurantName(site))}</span>
                                        <span className="flex min-w-0 flex-col text-[15px] leading-tight">
                                            <EditableText field="founderName" value={c.founderName} placeholder="Ustanın adı" className="font-extrabold" />
                                            {(c.founderTitle || edit) && <EditableText field="founderTitle" value={c.founderTitle} placeholder="Unvanı" className="font-semibold" />}
                                        </span>
                                    </figcaption>
                                )}
                            </figure>
                        )}
                    </div>
                )}
            </div>
        </section>
    );
}

// ── 6. Yorumlar ──────────────────────────────────────────────────────────────────────────────────

const REVIEW_TONES: RkTone[] = ['card', 'mustard', 'card'];

function Reviews({ site }: { site: PublicSite }) {
    const edit = useSiteEdit();
    const c = site.site;
    const reviews = c.featuredReviews;
    if (reviews.length === 0 && !edit?.showEmpty) return null;
    return (
        <section aria-labelledby="rk-yorum" className={cn(rkWrap, 'flex flex-col gap-6 pb-4')}>
            <div className="flex flex-wrap items-end justify-between gap-3">
                <h2 id="rk-yorum" className={rkTitle}>Masalardan notlar</h2>
                {c.rating !== null && c.reviewsUrl && !edit && (
                    <a href={c.reviewsUrl} target="_blank" rel="noopener noreferrer" className={rkLink}>
                        Google {formatRating(c.rating)}{c.reviewCount !== null && `, ${c.reviewCount.toLocaleString('tr-TR')} yorum`}
                    </a>
                )}
            </div>
            <ul className={cn('m-0 grid list-none p-0', rkGap, 'md:grid-cols-3')}>
                {reviews.slice(0, SITE_LIMITS.review.max).map((r, i) => {
                    const tone = REVIEW_TONES[i % REVIEW_TONES.length];
                    return (
                        <li key={i} className="min-w-0">
                            <ListCard list="reviews" index={i} count={reviews.length} label="Yorum" className={cn('h-full', rkRound)}>
                                <figure className={cn('m-0 flex h-full flex-col gap-4 p-6 sm:p-7', rkRound, rkTone[tone])}>
                                    <span aria-hidden="true" className={cn(serif, 'rk-sticker flex h-12 w-12 items-center justify-center rounded-full pt-4 text-[44px] leading-none', tone === 'mustard' ? rkTone.paper : rkTone.mustard)}>“</span>
                                    <blockquote className="m-0 text-[17px] font-semibold leading-[1.55]">
                                        <EditableText field={`review:${i}:text`} value={r.text} multiline placeholder="Yorum" />
                                    </blockquote>
                                    <figcaption className={cn('mt-auto text-sm', rkToneSub[tone])}>
                                        <EditableText field={`review:${i}:author`} value={r.author} placeholder="Ad" className={cn(serif, 'text-[19px] text-inherit')} />
                                        {(r.source || edit) && <> · <EditableText field={`review:${i}:source`} value={r.source} placeholder="Kaynak" /></>}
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

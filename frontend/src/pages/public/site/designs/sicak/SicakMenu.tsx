import { useState } from 'react';
import { Link } from 'react-router-dom';
import { canReserveOnline } from '@/features/customerSite/types';
import type { OnlineSetMenu } from '@/features/delivery/types';
import { useSiteCart } from '@/features/delivery/useSiteCart';
import { cn } from '@/lib/utils';
import DeliveryMenu from '../../../delivery/DeliveryMenu';
import DeliverySetMenuSheet from '../../../delivery/DeliverySetMenuSheet';
import { SitePage } from '../../SiteFrame';
import type { MobileAction } from '../../siteActions';
import { BagIcon, CalendarIcon, PhoneIcon } from '../../SiteCards';
import { RESERVATION_PATH, serif } from '../../siteParts';
import { FAST_MINUTES, useMenuView } from '../../useMenuView';
import { formatSitePrice, telHref } from '../../siteTheme';
import { restaurantName } from '../../useSite';
import { EditableBlock, EditableText, ExternalHint } from '../../siteEdit';
import { useSiteEdit } from '../../siteEditContext';
import type { DesignPageProps } from '../registry';
import { InviteBand, ScallopPlate, TodayChip, Wave } from './SicakBits';
import { scDisplay, scWrap } from './sicakUi';

// Sıcak menü sayfası: şeftali kapakta iri "Menü", alt başlık, bugünün saati, yumuşak köşeli arama kutusu ve süzgeçler;
// yanında menü kapağı dantel kenarlı tabakta (yoksa buğusu tüten kâse). Kapağın altı dalga. Altında ortak menü
// (DeliveryMenu, variant "sicak": kartın üstünden taşan yuvarlak tabak fotoğrafları, ortalı ad, küçük düğme); −/+ adet
// ve hazır menü penceresi paket siparişle aynı (online sipariş açıksa ekleme düğmeleri çıkar). Sepette ürün varken altta
// yapışkan sepet çubuğu; en altta "Sofranız hazır" bandı.

export default function SicakMenu({ site }: DesignPageProps) {
    const edit = useSiteEdit();
    const [setMenuOpen, setSetMenuOpen] = useState<OnlineSetMenu | null>(null);
    const cart = useSiteCart();
    const canOrder = cart.enabled;
    const { query, setQuery, onlyFeatured, setOnlyFeatured, onlyFast, setOnlyFast, products, groups, setMenus } = useMenuView(site);

    const name = restaurantName(site);
    const canReserve = canReserveOnline(site);
    const hasFeatured = products.some(p => p.isFeatured) || (site.setMenus ?? []).some(m => m.isFeatured);
    const hasFast = products.some(p => !!p.prepMinutes && p.prepMinutes <= FAST_MINUTES);
    const nothingFound = groups.length === 0 && setMenus.length === 0;
    const menuEmpty = site.categories.length === 0 && (site.setMenus ?? []).length === 0;
    const readOnly = !canOrder || !!edit;
    const categories = groups.map(g => ({ ...g.category, products: g.items }));
    const productQty = (id: string) => cart.lines.filter(l => l.kind === 'product' && l.productId === id).reduce((s, l) => s + l.quantity, 0);
    const setMenuQty = (id: string) => cart.lines.filter(l => l.kind === 'setMenu' && l.setMenuId === id).reduce((s, l) => s + l.quantity, 0);
    const sheetMenu = setMenuOpen ? cart.setMenuFor(setMenuOpen.id)?.menu : undefined;
    const showCartBar = canOrder && cart.count > 0 && !edit;
    const heroImage = site.site.menuHeroUrl;

    // Telefonun alt çubuğu: sepet doluyken yerini sepet çubuğu alır; yoksa Ara · (Masa ayırt | Paket sipariş).
    const mobileActions: MobileAction[] = [];
    if (!showCartBar) {
        if (site.phone) mobileActions.push({ key: 'ara', label: 'Ara', icon: <PhoneIcon className="h-[18px] w-[18px]" />, href: telHref(site.phone) });
        if (canReserve) mobileActions.push({ key: 'rez', label: 'Masa ayırt', icon: <CalendarIcon className="h-[18px] w-[18px]" />, to: RESERVATION_PATH, primary: true });
        else if (canOrder) mobileActions.push({ key: 'paket', label: 'Paket sipariş', icon: <BagIcon className="h-[18px] w-[18px]" />, to: '/siparis', primary: true });
    }

    const filter = (on: boolean) => cn('inline-flex min-h-11 items-center gap-2 rounded-[14px] border-2 px-4 text-[15px] font-bold transition-colors',
        on ? 'border-[var(--site-accent)] bg-[var(--site-accent)] text-[var(--site-on-accent)]' : 'border-dashed border-[var(--site-border-strong)] text-[var(--site-text)] hover:border-solid hover:border-[var(--site-text)]');

    return (
        <SitePage site={site} current="menu" stickyHeader={false} mobileActions={mobileActions}>
            <main className="flex flex-1 flex-col">
                <section aria-labelledby="sc-menu" className="bg-[var(--site-cover-bg)] text-[var(--site-on-cover)]">
                    <div className={cn(scWrap, 'grid items-center gap-8 pb-8 pt-10 sm:pt-14 md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] md:pb-12')}>
                        <div className="flex min-w-0 flex-col items-start gap-5">
                            <h1 id="sc-menu" className={cn(scDisplay, 'text-[76px] sm:text-[108px] md:text-[124px]')}>Menü</h1>
                            {(site.site.tagline || edit?.showEmpty) && (
                                <EditableText as="p" field="tagline" value={site.site.tagline} placeholder="Alt başlık yazın"
                                    className="m-0 max-w-[38ch] text-[18px] leading-snug text-[var(--site-sub)] sm:text-[20px]" />
                            )}
                            <TodayChip site={site} />
                            {!edit && !menuEmpty && (
                                <div className="mt-1 flex w-full flex-col gap-3">
                                    <label className="flex h-14 w-full max-w-[480px] items-center gap-3 rounded-[18px] bg-[var(--site-card)] px-5 text-[var(--site-text)] shadow-[inset_0_0_0_1.5px_var(--site-border-mid)] transition-shadow focus-within:shadow-[inset_0_0_0_2.5px_var(--site-accent)]">
                                        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--site-muted)" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
                                        <span className="sr-only">Menüde ara</span>
                                        <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Canınız ne çekti?"
                                            className="min-w-0 flex-1 border-0 bg-transparent text-[17px] text-[var(--site-text)] outline-none placeholder:text-[var(--site-muted)]" />
                                    </label>
                                    {(hasFeatured || hasFast) && (
                                        <div className="flex flex-wrap gap-2">
                                            {hasFeatured && <button type="button" aria-pressed={onlyFeatured} onClick={() => setOnlyFeatured(v => !v)} className={filter(onlyFeatured)}>Ustanın seçimi</button>}
                                            {hasFast && <button type="button" aria-pressed={onlyFast} onClick={() => setOnlyFast(v => !v)} className={filter(onlyFast)}>{FAST_MINUTES} dakikada hazır</button>}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                        <div className="mx-auto w-full max-w-[280px] md:max-w-[360px]">
                            <EditableBlock target="photo:hero-menu" label="Menü kapağı" chip="Fotoğrafı değiştir" className="rounded-full">
                                <ScallopPlate image={heroImage} drawing="bowl" eager className="w-full rotate-[5deg]" />
                            </EditableBlock>
                            {edit && !heroImage && <p className="m-0 mt-2 text-center text-[14px] font-semibold">+ Menü kapağı seç</p>}
                        </div>
                    </div>
                    <Wave top="var(--site-cover-bg)" bottom="var(--site-bg)" />
                </section>

                <ExternalHint source="menu">
                    <div className={cn(scWrap, 'pb-10 pt-2 sm:pb-14')}>
                        {menuEmpty ? (
                            <p className="m-0 py-14 text-center text-lg text-[var(--site-sub)]">Menü henüz hazırlanıyor.</p>
                        ) : (
                            <DeliveryMenu
                                categories={categories}
                                setMenus={setMenus}
                                restaurant={name}
                                productQuantity={productQty}
                                setMenuQuantity={setMenuQty}
                                onAddProduct={p => cart.addProduct(p.id)}
                                onRemoveProduct={p => cart.removeProduct(p.id)}
                                onOpenSetMenu={setSetMenuOpen}
                                onRemoveSetMenu={m => cart.removeSetMenu(m.id)}
                                readOnly={readOnly}
                                variant="sicak"
                                canAddProduct={p => { const d = cart.productFor(p.id); return !!d && !d.isOutOfStock; }}
                                canAddSetMenu={m => !!cart.setMenuFor(m.id)?.menu.isAvailable}
                                empty={nothingFound && (
                                    <div className="flex flex-col items-center gap-3 py-14 text-center">
                                        <ScallopPlate drawing="cup" size="sm" className="w-24" />
                                        <span className={cn(serif, 'text-[28px] leading-tight')}>{query.trim() ? `“${query.trim()}” için bir şey bulamadık` : 'Bir şey bulamadık'}</span>
                                        <span className="text-[var(--site-sub)]">Başka bir kelime deneyin ya da süzgeçleri kaldırın.</span>
                                    </div>
                                )}
                            />
                        )}
                    </div>
                </ExternalHint>

                {showCartBar && (
                    <div className="pointer-events-none sticky bottom-4 z-[25] flex justify-center px-3">
                        <Link to="/siparis" aria-label={`Sepete git: ${cart.count} ürün, ${formatSitePrice(cart.subtotal)}`}
                            className="pointer-events-auto flex h-16 max-w-full items-center gap-3 rounded-[22px] bg-[var(--site-paper)] py-2 pl-2 pr-2 text-[var(--site-on-paper)] no-underline shadow-[0_18px_44px_-16px_color-mix(in_srgb,var(--site-text)_60%,transparent)] sm:gap-5">
                            <span className="inline-flex h-12 min-w-12 items-center justify-center rounded-[16px] bg-[color-mix(in_srgb,var(--site-on-paper)_14%,transparent)] px-3 text-[15px] font-extrabold tabular-nums">{cart.count}</span>
                            <span className="hidden whitespace-nowrap font-bold sm:inline">ürün sepette</span>
                            <span className={cn(serif, 'whitespace-nowrap text-[22px] tabular-nums')}>{formatSitePrice(cart.subtotal)}</span>
                            <span className="inline-flex h-12 items-center whitespace-nowrap rounded-[16px] bg-[var(--site-accent)] px-5 font-bold text-[var(--site-on-accent)]">Sepete git</span>
                        </Link>
                    </div>
                )}

                <InviteBand site={site} />
            </main>

            {sheetMenu && (
                <DeliverySetMenuSheet
                    menu={sheetMenu}
                    restaurant={name}
                    onClose={() => setSetMenuOpen(null)}
                    onAdd={(selections, quantity, note) => { cart.addSetMenuWith(sheetMenu.id, selections, quantity, note); setSetMenuOpen(null); }}
                />
            )}
        </SitePage>
    );
}

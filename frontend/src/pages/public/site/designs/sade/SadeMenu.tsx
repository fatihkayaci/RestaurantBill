import { useState } from 'react';
import { Link } from 'react-router-dom';
import { canReserveOnline } from '@/features/customerSite/types';
import type { OnlineSetMenu } from '@/features/delivery/types';
import { useSiteCart } from '@/features/delivery/useSiteCart';
import { cn } from '@/lib/utils';
import DeliverySetMenuSheet from '../../../delivery/DeliverySetMenuSheet';
import { SitePage } from '../../SiteFrame';
import type { MobileAction } from '../../siteActions';
import { BagIcon, CalendarIcon, PhoneIcon } from '../../SiteCards';
import { RESERVATION_PATH, productCount, serif } from '../../siteParts';
import { FAST_MINUTES, useMenuView } from '../../useMenuView';
import { formatSitePrice, telHref } from '../../siteTheme';
import { restaurantName } from '../../useSite';
import { EditableText, ExternalHint } from '../../siteEdit';
import { useSiteEdit } from '../../siteEditContext';
import type { DesignPageProps } from '../registry';
import { SadeInvite, SadeOpening } from './SadeBits';
import SadeMenuList from './SadeMenuList';
import { sdDek, sdDisplay, sdWrap } from './sadeParts';

// Sade menü sayfası: dergideki fiyat listesi. Açılışta dev "Menü", italik spot, alt çizgili arama ve yazı süzgeçleri;
// (varsa) menü kapağı tek büyük fotoğraf. Altında tipografik liste (SadeMenuList): genişte solda yapışkan
// "İçindekiler", sağda Romen rakamlı bölümler; dar ekranda yapışkan yazı şeridi. Online sipariş açıksa satırlarda
// "Ekle" / − adet +, hazır menüler seçim penceresiyle (paket siparişle aynı sepet); sepet doluyken altta sepet çubuğu.

export default function SadeMenu({ site }: DesignPageProps) {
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
    const total = productCount(site);

    const mobileActions: MobileAction[] = [];
    if (!showCartBar) {
        if (site.phone) mobileActions.push({ key: 'ara', label: 'Ara', icon: <PhoneIcon className="h-[18px] w-[18px]" />, href: telHref(site.phone) });
        if (canReserve) mobileActions.push({ key: 'rez', label: 'Masa ayırt', icon: <CalendarIcon className="h-[18px] w-[18px]" />, to: RESERVATION_PATH, primary: true });
        else if (canOrder) mobileActions.push({ key: 'paket', label: 'Paket sipariş', icon: <BagIcon className="h-[18px] w-[18px]" />, to: '/siparis', primary: true });
    }

    const filter = (on: boolean) => cn('inline-flex min-h-11 items-center gap-2 text-[15px] underline-offset-[7px] transition-colors',
        on ? 'font-semibold text-[var(--site-text)] underline decoration-[var(--site-accent)]' : 'text-[var(--site-sub)] hover:text-[var(--site-text)]');

    return (
        <SitePage site={site} current="menu" stickyHeader={false} mobileActions={mobileActions}>
            <main className="flex flex-1 flex-col">
                <SadeOpening id="sd-menu"
                    kicker={total > 0 ? `${name} · ${total} çeşit` : name}
                    title={<h1 id="sd-menu" className={cn(sdDisplay, 'text-[96px] sm:text-[140px] md:text-[176px]')}>Menü</h1>}
                    dek={(site.site.tagline || edit?.showEmpty) ? (
                        <EditableText as="p" field="tagline" value={site.site.tagline} placeholder="Alt başlık yazın"
                            className={cn(sdDek, 'max-w-[34ch] text-[22px] sm:text-[26px]')} />
                    ) : undefined}
                    image={site.site.menuHeroUrl || undefined} target={site.site.menuHeroUrl || edit?.showEmpty ? 'photo:hero-menu' : undefined} label="Menü kapağı">
                    {!edit && !menuEmpty && (
                        <div className="flex flex-col gap-3 pt-4 sm:flex-row sm:items-end sm:gap-10">
                            <label className="flex h-14 w-full max-w-[440px] items-center gap-3 border-b border-[var(--site-border-strong)] text-[var(--site-text)] transition-colors focus-within:border-[var(--site-text)]">
                                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--site-muted)" strokeWidth="1.8" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
                                <span className="sr-only">Menüde ara</span>
                                <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Menüde arayın"
                                    className="min-w-0 flex-1 border-0 bg-transparent text-[17px] text-[var(--site-text)] outline-none placeholder:text-[var(--site-muted)]" />
                            </label>
                            {(hasFeatured || hasFast) && (
                                <div className="flex flex-wrap gap-x-7">
                                    {hasFeatured && <button type="button" aria-pressed={onlyFeatured} onClick={() => setOnlyFeatured(v => !v)} className={filter(onlyFeatured)}>Ustanın seçimi</button>}
                                    {hasFast && <button type="button" aria-pressed={onlyFast} onClick={() => setOnlyFast(v => !v)} className={filter(onlyFast)}>{FAST_MINUTES} dakikada gelenler</button>}
                                </div>
                            )}
                        </div>
                    )}
                </SadeOpening>

                <ExternalHint source="menu">
                    <div className={cn(sdWrap, 'pb-20 pt-8 sm:pb-28')}>
                        {menuEmpty ? (
                            <p className={cn(serif, 'm-0 py-14 text-[28px] font-normal text-[var(--site-sub)]')}>Menü henüz hazırlanıyor.</p>
                        ) : (
                            <SadeMenuList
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
                                canAddProduct={p => { const d = cart.productFor(p.id); return !!d && !d.isOutOfStock; }}
                                canAddSetMenu={m => !!cart.setMenuFor(m.id)?.menu.isAvailable}
                                empty={nothingFound && (
                                    <div className="flex flex-col gap-2 py-14">
                                        <span className={cn(serif, 'text-[32px] font-normal leading-tight')}>{query.trim() ? `“${query.trim()}” için sonuç yok` : 'Sonuç yok'}</span>
                                        <span className="text-[var(--site-sub)]">Başka bir kelime deneyin ya da süzgeçleri kaldırın.</span>
                                    </div>
                                )}
                            />
                        )}
                    </div>
                </ExternalHint>

                {showCartBar && (
                    <div className="pointer-events-none sticky bottom-4 z-[5] flex justify-center px-3">
                        <Link to="/siparis" aria-label={`Sepete git: ${cart.count} ürün, ${formatSitePrice(cart.subtotal)}`}
                            className="pointer-events-auto flex min-h-14 max-w-full items-center gap-4 rounded-[2px] bg-[var(--site-text)] py-2 pl-5 pr-2 text-[var(--site-bg)] no-underline shadow-[0_18px_40px_-18px_rgba(0,0,0,0.6)] sm:gap-6">
                            <span className="whitespace-nowrap text-[15px]"><span className="font-semibold tabular-nums">{cart.count}</span> ürün</span>
                            <span className={cn(serif, 'whitespace-nowrap text-[22px] font-normal tabular-nums')}>{formatSitePrice(cart.subtotal)}</span>
                            <span className="inline-flex h-11 items-center whitespace-nowrap rounded-[2px] bg-[var(--site-accent)] px-5 text-[15px] font-semibold text-[var(--site-on-accent)]">Sepete git</span>
                        </Link>
                    </div>
                )}

                <SadeInvite site={site} />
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

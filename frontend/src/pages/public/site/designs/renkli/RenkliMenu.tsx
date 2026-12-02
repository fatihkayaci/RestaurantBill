import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { OnlineSetMenu } from '@/features/delivery/types';
import { useSiteCart } from '@/features/delivery/useSiteCart';
import { cn } from '@/lib/utils';
import DeliveryMenu from '../../../delivery/DeliveryMenu';
import DeliverySetMenuSheet from '../../../delivery/DeliverySetMenuSheet';
import { SitePage } from '../../SiteFrame';
import { productCount, serif } from '../../siteParts';
import { FAST_MINUTES, useMenuView } from '../../useMenuView';
import { formatSitePrice, lineMenuVariant } from '../../siteTheme';
import { restaurantName } from '../../useSite';
import { EditableText, ExternalHint } from '../../siteEdit';
import { useSiteEdit } from '../../siteEditContext';
import type { DesignPageProps } from '../registry';
import { Burst, CallBento, OpenTag, PosterHero, PosterTitle } from './RenkliBits';
import { rkWrap } from './renkliParts';

// "Renkli ve sıcak" menü sayfası: LOKANTA AFİŞİ. Kapak renginde afiş bloğu (dev "Menü", alt başlık, "şu an açık" etiketi,
// çeşit sayısı patlama rozeti; menü kapağı fotoğrafı varsa yanında blok). Altında etiket gibi süzgeçler ve arama, ortak
// menü (DeliveryMenu; sunumu tasarım kaydından: `lineMenuVariant`, Renkli dalı bağlanınca renkli afiş başlıkları ve
// delikli fiyat etiketli kartlar, RenkliMenuParts). −/+ adet ve hazır menü penceresi paket siparişle aynı; sepette ürün
// varken altta yapışkan mürekkep sepet çubuğu (hardal adet rozeti). En altta bento çağrı bandı.

export default function RenkliMenu({ site }: DesignPageProps) {
    const edit = useSiteEdit();
    const [setMenuOpen, setSetMenuOpen] = useState<OnlineSetMenu | null>(null);
    const cart = useSiteCart();
    const canOrder = cart.enabled;
    const { query, setQuery, onlyFeatured, setOnlyFeatured, onlyFast, setOnlyFast, products, groups, setMenus } = useMenuView(site);

    const name = restaurantName(site);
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

    const filter = (on: boolean) => cn('inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-extrabold transition-colors',
        on ? 'bg-[var(--site-text)] text-[var(--site-bg)]' : 'bg-[var(--site-card)] text-[var(--site-text)] hover:bg-[var(--site-mustard)]');

    return (
        <SitePage site={site} current="menu" stickyHeader={false} mobileActions={showCartBar ? [] : undefined}>
            <main className="flex flex-1 flex-col">
                <PosterHero id="rk-menu" kicker={name}
                    heading={<PosterTitle id="rk-menu">Menü</PosterTitle>}
                    lead={(site.site.tagline || edit?.showEmpty) ? <EditableText as="p" field="tagline" value={site.site.tagline} placeholder="Alt başlık yazın" className="m-0" /> : undefined}
                    aside={total > 0 ? (
                        <Burst tone="mustard" tilt={10} className="h-[96px] w-[96px] sm:h-[124px] sm:w-[124px]">
                            <span className={cn(serif, 'text-[28px] tabular-nums sm:text-[36px]')}>{total}</span>
                            <span className="text-[11px] font-extrabold sm:text-[13px]">çeşit</span>
                        </Burst>
                    ) : undefined}
                    photo={{ url: site.site.menuHeroUrl || undefined, target: 'photo:hero-menu', label: 'Menü kapağı', emptyHint: '+ Menü kapağı seç' }}>
                    <OpenTag site={site} tone="card" />
                </PosterHero>

                {!edit && !menuEmpty && (
                    <div className={cn(rkWrap, 'flex flex-col gap-3 pt-6 sm:flex-row sm:items-center')}>
                        <label className="flex h-14 w-full min-w-0 items-center gap-3 rounded-full bg-[var(--site-card)] px-5 text-[var(--site-text)] focus-within:outline focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-[var(--site-focus)] sm:max-w-[440px]">
                            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
                            <span className="sr-only">Menüde ara</span>
                            <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Menüde ara"
                                className="min-w-0 flex-1 border-0 bg-transparent text-[17px] font-semibold text-[var(--site-text)] outline-none placeholder:font-normal placeholder:text-[var(--site-muted)]" />
                        </label>
                        {(hasFeatured || hasFast) && (
                            <div className="flex flex-wrap gap-2">
                                {hasFeatured && <button type="button" aria-pressed={onlyFeatured} onClick={() => setOnlyFeatured(v => !v)} className={filter(onlyFeatured)}>Ustanın seçimi</button>}
                                {hasFast && <button type="button" aria-pressed={onlyFast} onClick={() => setOnlyFast(v => !v)} className={filter(onlyFast)}>{FAST_MINUTES} dakikada hazır</button>}
                            </div>
                        )}
                    </div>
                )}

                <ExternalHint source="menu">
                    <div className={cn(rkWrap, 'pb-10 pt-2 sm:pb-14')}>
                        {menuEmpty ? (
                            <p className={cn(serif, 'm-0 py-16 text-center text-[40px] leading-none')}>Menü hazırlanıyor</p>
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
                                variant={lineMenuVariant(site.site.design)}
                                canAddProduct={p => { const d = cart.productFor(p.id); return !!d && !d.isOutOfStock; }}
                                canAddSetMenu={m => !!cart.setMenuFor(m.id)?.menu.isAvailable}
                                empty={nothingFound && (
                                    <div className="flex flex-col items-start gap-2 py-14">
                                        <span className={cn(serif, 'text-[40px] leading-[0.95]')}>{query.trim() ? `“${query.trim()}” bulunamadı` : 'Sonuç yok'}</span>
                                        <span className="text-[var(--site-sub)]">Başka bir kelime deneyin ya da süzgeçleri kaldırın.</span>
                                    </div>
                                )}
                            />
                        )}
                    </div>
                </ExternalHint>

                {showCartBar && (
                    <div className="pointer-events-none sticky bottom-3 z-[5] flex justify-center px-3 pb-[env(safe-area-inset-bottom)]">
                        <Link to="/siparis" aria-label={`Sepete git: ${cart.count} ürün, ${formatSitePrice(cart.subtotal)}`}
                            className="rk-on-color pointer-events-auto flex h-[68px] w-full max-w-[520px] items-center gap-3 rounded-full bg-[var(--site-paper)] py-2 pl-2 pr-2 text-[var(--site-on-paper)] no-underline shadow-[0_16px_30px_-14px_rgba(0,0,0,0.6)] sm:gap-4">
                            <Burst tone="mustard" tilt={-8} className="h-[52px] w-[52px]"><span className="text-[17px] font-extrabold tabular-nums">{cart.count}</span></Burst>
                            <span className={cn(serif, 'min-w-0 flex-1 whitespace-nowrap text-[24px] leading-none tabular-nums')}>{formatSitePrice(cart.subtotal)}</span>
                            <span className="inline-flex h-[52px] items-center whitespace-nowrap rounded-full bg-[var(--site-accent)] px-5 text-[15px] font-extrabold text-[var(--site-on-accent)]">Sepete git</span>
                        </Link>
                    </div>
                )}

                <CallBento site={site} />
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

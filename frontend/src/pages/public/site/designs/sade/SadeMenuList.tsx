import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import type { OnlineMenuCategory, OnlineMenuProduct, OnlineSetMenu } from '@/features/delivery/types';
import { cn } from '@/lib/utils';
import { formatSitePrice } from '../../siteTheme';
import { serif } from '../../siteParts';
import { useSiteWindow } from '../../siteEditContext';
import { roman, sdKicker, sdLabel } from './sadeParts';

// Sade'nin menü sunumu: dergideki fiyat listesi gibi tipografik. Fotoğraf yok; her bölüm Romen rakamlı küçük etiket ve
// ince serif başlıkla açılır, ürünler kıl çizgiyle ayrılmış satırlar: solda ad (serif) ve açıklama, sağda fiyat ve
// altında sakin bir "Ekle" (sepetteyse − adet +). Kategori gezintisi kapsayıcı dar iken yapışkan yazı şeridi, genişken
// (container query, @4xl) solda yapışkan "İçindekiler" sütunu.
//
// DeliveryMenu ile AYNI girdileri alır: site Menü sayfası (SadeMenu) doğrudan kullanır; masa QR ve paket sipariş
// menüsünde DeliveryMenu `variant === 'sade'` iken bunu döndürerek bağlanabilir (ayrıntı: designs/sade/index.ts).

type MenuProduct = OnlineMenuProduct & { prepMinutes?: number | null };

export interface SadeMenuListProps<P extends MenuProduct> {
    categories: (Omit<OnlineMenuCategory, 'products'> & { products: P[] })[];
    setMenus?: OnlineSetMenu[];
    restaurant?: string;
    productQuantity: (productId: string) => number;
    setMenuQuantity?: (setMenuId: string) => number;
    onAddProduct: (product: P) => void;
    onRemoveProduct: (product: P) => void;
    onOpenSetMenu?: (menu: OnlineSetMenu) => void;
    onRemoveSetMenu?: (menu: OnlineSetMenu) => void;
    stickyTopClass?: string;
    featuredSection?: boolean;
    readOnly?: boolean;
    canAddProduct?: (product: P) => boolean;
    canAddSetMenu?: (menu: OnlineSetMenu) => boolean;
    empty?: ReactNode;
}

const SET_MENU_SECTION = 'menuler';
const FEATURED_SECTION = 'oneriler';
const noQuantity = () => 0;
const noop = () => {};
const always = () => true;
const sectionDomId = (id: string) => `paket-${id}`;

/** "Adana + İçecek seçimi + Patates". */
function menuContents(menu: OnlineSetMenu): string {
    return menu.slots
        .map(slot => (slot.isFixed || slot.options.length === 1) ? (slot.options[0]?.productName ?? slot.name) : `${slot.name} seçimi`)
        .join(' + ');
}

interface Section<P> { id: string; name: string; note?: string; menus: OnlineSetMenu[]; products: P[] }

export default function SadeMenuList<P extends MenuProduct>({
    categories, setMenus = [], productQuantity, setMenuQuantity = noQuantity, onAddProduct, onRemoveProduct,
    onOpenSetMenu = noop, onRemoveSetMenu, stickyTopClass = 'top-0', featuredSection = false, readOnly = false, empty,
    canAddProduct = always, canAddSetMenu = always,
}: SadeMenuListProps<P>) {
    const win = useSiteWindow();
    const featuredProducts = featuredSection ? categories.flatMap(c => c.products).filter(p => p.isFeatured && !p.isOutOfStock) : [];
    const featuredMenus = featuredSection ? setMenus.filter(m => m.isFeatured && m.isAvailable) : [];
    const sections: Section<P>[] = [
        ...(featuredProducts.length + featuredMenus.length > 0 ? [{ id: FEATURED_SECTION, name: 'Şefin önerileri', note: 'Mutfağın bugün önerdikleri.', menus: featuredMenus, products: featuredProducts }] : []),
        ...(setMenus.length > 0 ? [{ id: SET_MENU_SECTION, name: 'Menüler', note: 'Birkaç lezzet bir arada, seçimi size kalsın.', menus: setMenus, products: [] as P[] }] : []),
        ...categories.map(c => ({ id: c.id, name: c.name, note: c.availabilityLabel || undefined, menus: [] as OnlineSetMenu[], products: c.products })),
    ].filter(s => s.menus.length + s.products.length > 0);

    const sectionKey = sections.map(s => s.id).join('|');
    const [active, setActive] = useState<string | null>(null);
    const stripRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const ids = sectionKey ? sectionKey.split('|') : [];
        const doc = win.document;
        const elements = ids.map(id => doc.getElementById(sectionDomId(id))).filter((el): el is HTMLElement => !!el);
        if (elements.length === 0 || typeof IntersectionObserver === 'undefined') return;
        const visible = new Set<string>();
        const observer = new IntersectionObserver(entries => {
            for (const entry of entries) {
                const id = entry.target.id.slice('paket-'.length);
                if (entry.isIntersecting) visible.add(id); else visible.delete(id);
            }
            const first = ids.find(id => visible.has(id));
            if (first) setActive(first);
        }, { rootMargin: '-96px 0px -55% 0px' });
        elements.forEach(el => observer.observe(el));
        return () => observer.disconnect();
    }, [sectionKey, win]);

    // Dar şeritte işaretli sekme görünür kalsın (yalnız yatay kaydırma).
    useEffect(() => {
        const strip = stripRef.current;
        const tab = active ? strip?.querySelector<HTMLElement>(`[data-section="${active}"]`) : null;
        if (!strip || !tab || strip.scrollWidth <= strip.clientWidth) return;
        strip.scrollTo({ left: tab.offsetLeft - strip.clientWidth / 2 + tab.clientWidth / 2, behavior: 'smooth' });
    }, [active]);

    if (sections.length === 0) {
        if (empty) return <>{empty}</>;
        return (
            <div className="flex flex-col items-center gap-2 px-4 py-16 text-center">
                <p className={cn(serif, 'm-0 text-[30px] font-normal leading-tight')}>Menü henüz hazırlanmadı</p>
                <p className="m-0 max-w-xs text-[15px] text-[var(--site-sub)]">Restoran ürünlerini eklediğinde burada görünecek.</p>
            </div>
        );
    }

    const goTo = (e: MouseEvent<HTMLAnchorElement>, id: string) => {
        const target = win.document.getElementById(sectionDomId(id));
        if (!target) return;
        e.preventDefault();
        setActive(id);
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    const current = active ?? sections[0].id;

    return (
        <div className="@container">
            <div className="@4xl:grid @4xl:grid-cols-[210px_minmax(0,1fr)] @4xl:gap-16">
                {sections.length > 1 ? (
                    <nav aria-label="Menü kategorileri"
                        className={cn('sticky z-20 -mx-5 border-b border-[var(--site-border)] bg-[color-mix(in_srgb,var(--site-bg)_94%,transparent)] backdrop-blur-[10px] sm:-mx-10',
                            '@4xl:top-8 @4xl:mx-0 @4xl:self-start @4xl:border-b-0 @4xl:bg-transparent @4xl:backdrop-blur-none', stickyTopClass)}>
                        <p className={cn(sdLabel, 'hidden pb-4 @4xl:block')}>İçindekiler</p>
                        <div ref={stripRef}
                            className="flex gap-5 overflow-x-auto px-5 [scrollbar-width:none] sm:px-10 @4xl:flex-col @4xl:gap-0 @4xl:overflow-visible @4xl:border-t @4xl:border-[var(--site-border)] @4xl:px-0 [&::-webkit-scrollbar]:hidden">
                            {sections.map((section, i) => {
                                const selected = section.id === current;
                                return (
                                    <a key={section.id} href={`#${sectionDomId(section.id)}`} data-section={section.id} onClick={e => goTo(e, section.id)}
                                        aria-current={selected ? 'true' : undefined}
                                        className={cn('flex min-h-12 shrink-0 items-center gap-2.5 whitespace-nowrap border-b text-[15px] no-underline transition-colors',
                                            '@4xl:min-h-11 @4xl:whitespace-normal @4xl:border-[var(--site-border)] @4xl:py-2',
                                            selected ? 'border-[var(--site-text)] text-[var(--site-text)] @4xl:border-[var(--site-border)]' : 'border-transparent text-[var(--site-sub)] hover:text-[var(--site-text)]')}>
                                        <span aria-hidden="true" className={cn('hidden w-7 shrink-0 text-[12px] font-semibold tracking-[0.12em] @4xl:inline', selected ? 'text-[var(--site-accent-text)]' : 'text-[var(--site-muted)]')}>{roman(i + 1)}</span>
                                        <span className={cn(selected && 'font-semibold')}>{section.name}</span>
                                    </a>
                                );
                            })}
                        </div>
                    </nav>
                ) : <div />}

                <div className="flex min-w-0 flex-col gap-16 pb-6 pt-10 @4xl:pt-0">
                    {sections.map((section, i) => {
                        const total = section.menus.length + section.products.length;
                        const headId = `${sectionDomId(section.id)}-baslik`;
                        return (
                            <section key={section.id} id={sectionDomId(section.id)} aria-labelledby={headId} className="scroll-mt-20">
                                <div className="flex flex-col gap-2 border-b border-[var(--site-border-strong)] pb-5">
                                    <p className={sdKicker}><span aria-hidden="true">{roman(i + 1)} · </span>{total} çeşit</p>
                                    <h2 id={headId} className={cn(serif, 'm-0 break-words text-[36px] font-normal leading-[1.02] sm:text-[44px]')}>{section.name}</h2>
                                    {section.note && <p className={cn(serif, 'm-0 text-[18px] italic leading-snug text-[var(--site-sub)]')}>{section.note}</p>}
                                </div>
                                <ul className="m-0 list-none p-0">
                                    {section.menus.map(menu => {
                                        const qty = setMenuQuantity(menu.id);
                                        const soldOut = !menu.isAvailable;
                                        return (
                                            <li key={menu.id}>
                                                <SadeLine name={menu.name} description={menuContents(menu)} soldOut={soldOut} featured={menu.isFeatured} kind="Menü"
                                                    price={<SetPrice menu={menu} />} quantity={qty} canAdd={!readOnly && !soldOut && canAddSetMenu(menu)}
                                                    addLabel="Seç" onAdd={() => onOpenSetMenu(menu)}
                                                    onRemove={onRemoveSetMenu && !readOnly ? () => onRemoveSetMenu(menu) : undefined} />
                                            </li>
                                        );
                                    })}
                                    {section.products.map(product => {
                                        const qty = productQuantity(product.id);
                                        return (
                                            <li key={product.id}>
                                                <SadeLine name={product.name} description={product.description?.trim() ?? ''} soldOut={product.isOutOfStock}
                                                    featured={product.isFeatured} isNew={product.isNew} prep={product.prepMinutes}
                                                    price={formatSitePrice(product.price)} quantity={qty}
                                                    canAdd={!readOnly && !product.isOutOfStock && canAddProduct(product)} addLabel="Ekle"
                                                    onAdd={() => onAddProduct(product)} onRemove={!readOnly ? () => onRemoveProduct(product) : undefined} />
                                            </li>
                                        );
                                    })}
                                </ul>
                            </section>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}

function SetPrice({ menu }: { menu: OnlineSetMenu }) {
    const regular = menu.regularPrice ?? menu.price;
    const discounted = regular > menu.price && regular > 0;
    return (
        <>
            {discounted && <s className="mr-2 text-[14px] text-[var(--site-muted)]"><span className="sr-only">Normal fiyatı </span>{formatSitePrice(regular)}</s>}
            {formatSitePrice(menu.price)}
        </>
    );
}

/**
 * Tipografik menü satırı: solda ad (serif) + küçük etiketler + açıklama, sağda fiyat ve altında ekleme. Ana sayfanın
 * "Menüden" bölümü de aynı satırı kullanır.
 */
export function SadeLine({ name, description, soldOut, featured, isNew, kind, prep, price, quantity, canAdd, addLabel, onAdd, onRemove }: {
    name: string; description: string; soldOut: boolean; featured?: boolean; isNew?: boolean; kind?: string; prep?: number | null;
    price: ReactNode; quantity: number; canAdd: boolean; addLabel: string; onAdd: () => void; onRemove?: () => void;
}) {
    const tags = [kind, featured && !soldOut ? 'Ustanın seçimi' : null, isNew && !soldOut ? 'Yeni' : null, soldOut ? 'Bugünlük bitti' : null].filter(Boolean);
    const control = 'inline-flex h-11 min-w-11 items-center justify-center text-[var(--site-text)] transition-colors hover:text-[var(--site-accent-text)] disabled:opacity-35';
    return (
        <article className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-6 border-b border-[var(--site-border)] py-6">
            <div className="flex min-w-0 flex-col gap-1.5">
                {tags.length > 0 && <p className={cn(sdKicker, 'text-[11px]', soldOut && 'text-[var(--site-muted)]')}>{tags.join(' · ')}</p>}
                <h3 className={cn(serif, 'm-0 break-words text-[22px] font-normal leading-[1.15] sm:text-[24px]', soldOut && 'text-[var(--site-muted)]')}>{name}</h3>
                {description && <p className="m-0 text-[15px] leading-[1.6] text-[var(--site-sub)]">{description}</p>}
                {prep && prep > 0 && !soldOut ? <p className="m-0 text-[13px] text-[var(--site-muted)]">yaklaşık {prep} dakikada hazır</p> : null}
            </div>
            <div className="flex flex-col items-end gap-2">
                <span className={cn('whitespace-nowrap pt-0.5 text-[17px] font-medium tabular-nums', soldOut ? 'text-[var(--site-muted)] line-through decoration-1' : 'text-[var(--site-text)]')}>{price}</span>
                {quantity > 0 && onRemove ? (
                    <span className="-mr-2 inline-flex items-center border-b border-[var(--site-text)]">
                        <button type="button" onClick={onRemove} aria-label={`${name} bir azalt`} className={control}>
                            <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M5 12h14" /></svg>
                        </button>
                        <span aria-live="polite" className="min-w-5 text-center text-[15px] font-semibold tabular-nums">
                            {quantity}<span className="sr-only"> adet sepette</span>
                        </span>
                        <button type="button" onClick={onAdd} disabled={!canAdd} aria-label={`${name} bir tane daha`} className={control}>
                            <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
                        </button>
                    </span>
                ) : canAdd ? (
                    <button type="button" onClick={onAdd} aria-label={`${name}: ${addLabel.toLocaleLowerCase('tr-TR')}`}
                        className="-mr-1 inline-flex min-h-11 items-center gap-1.5 px-1 text-[14px] font-semibold text-[var(--site-accent-text)] underline decoration-[var(--site-accent-line)] underline-offset-[6px] transition-[text-decoration-color] hover:decoration-[var(--site-accent-text)]">
                        {addLabel}
                        <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
                    </button>
                ) : null}
            </div>
        </article>
    );
}

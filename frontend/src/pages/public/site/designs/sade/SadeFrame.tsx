import { useEffect, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { canReserveOnline, type PublicSite } from '@/features/customerSite/types';
import { RESERVATION_LOOKUP_PATH } from '@/features/customerSite/reservationCode';
import { useOnlineOrdering, useOnlineOrderingAvailable } from '@/features/delivery/useOnlineOrderingAvailable';
import { orderTrackingLabel, useOrderTrackingLink, useSiteCart } from '@/features/delivery/useSiteCart';
import { cn } from '@/lib/utils';
import { RESERVATION_PATH, instagramHandle, sans, serif, siteNav, untilTime } from '../../siteParts';
import { directionsUrl, telHref, whatsappHref } from '../../siteTheme';
import { fullAddress, hoursSummary, restaurantName, weekSchedule } from '../../useSite';
import { editExternal, useSiteEdit, useSiteWindow } from '../../siteEditContext';
import { useHideOnScroll, useScrolled } from '../../useScrolled';
import type { DesignFooterProps, DesignHeaderProps } from '../registry';
import { sdButton, sdLabel, sdWrap, timeOfDay } from './sadeParts';

// Sade'nin çerçevesi: dergi künyesi.
// - Üst menü: geniş ekranda en üstte ince bir "tarih satırı" (yer · bugünün saati), altında solda restoranın adı ince
//   serifle, sağda yazı bağlantılı sayfalar, "Sepet (2)" ve küçük mürekkep "Masa ayırt". Zemin sayfanın zemini; kayınca
//   yalnız kıl çizgi belirir. Telefonda ad + Sepet + "İçindekiler"; açılınca sayfalar numaralı, büyük serif liste.
// - Alt bilgi: dergi künyesi gibi; büyük ad, altında dört sütun (Adres, Saatler, İletişim, Sayfalar), en altta telif.

function placeLine(site: PublicSite): string {
    return [site.district, site.city].filter(Boolean).join(' · ');
}

export function SadeHeader({ site, current, sticky }: DesignHeaderProps) {
    const scrolled = useScrolled(sticky);
    const win = useSiteWindow();
    const edit = useSiteEdit();
    const nameX = editExternal(edit, 'restaurant');
    const reserveX = editExternal(edit, 'reservation');
    const orderX = editExternal(edit, 'online');
    const [open, setOpen] = useState(false);
    const panelId = useId();
    const name = restaurantName(site);
    const nav = siteNav(site);
    const canReserve = canReserveOnline(site);
    const cart = useSiteCart();
    const canOrder = cart.enabled;
    const trackPath = useOrderTrackingLink();
    const hidden = useHideOnScroll(sticky) && !open;
    const hours = hoursSummary(site);
    const place = placeLine(site);

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
        win.addEventListener('keydown', onKey);
        return () => win.removeEventListener('keydown', onKey);
    }, [open, win]);

    const close = () => setOpen(false);
    const toTop = () => { if (current === 'home') win.scrollTo({ top: 0, behavior: 'smooth' }); };
    const navLink = (on: boolean) => cn('inline-flex min-h-11 items-center text-[15px] no-underline underline-offset-[8px] transition-colors',
        on ? 'text-[var(--site-text)] underline decoration-[var(--site-accent)] decoration-1' : 'text-[var(--site-sub)] hover:text-[var(--site-text)]');
    const panelLinks: { key: string; to: string; label: string; on: boolean }[] = [
        { key: 'home', to: '/', label: 'Ana sayfa', on: current === 'home' },
        ...nav.map(item => ({ key: item.key, to: item.to, label: item.label, on: current === item.key })),
        ...(canOrder ? [{ key: 'siparis', to: '/siparis', label: 'Paket sipariş', on: current === 'siparis' }] : []),
        ...(trackPath ? [{ key: 'takip', to: trackPath, label: orderTrackingLabel(trackPath), on: false }] : []),
        ...(canReserve ? [{ key: 'sorgula', to: RESERVATION_LOOKUP_PATH, label: 'Rezervasyon sorgula', on: false }] : []),
    ];

    return (
        <div className={cn(sans, sticky ? 'sticky' : 'relative', 'top-0 z-50 bg-[var(--site-bg)] transition-[transform,box-shadow] duration-500 ease-out motion-reduce:transition-none',
            hidden && '-translate-y-full', (scrolled || open) && 'shadow-[0_1px_0_var(--site-border-mid)]')}>
            {(place || hours) && (
                <div className="hidden border-b border-[var(--site-border)] md:block">
                    <div className={cn(sdWrap, 'flex min-h-9 items-center justify-between gap-6 text-[12px] uppercase tracking-[0.2em] text-[var(--site-muted)]')}>
                        <span>{place}</span>
                        {hours && <span className="tabular-nums">{hours.label} {hours.text}</span>}
                    </div>
                </div>
            )}
            <header className={cn(sdWrap, 'text-[var(--site-text)]')}>
                <nav aria-label="Ana menü" className="flex min-h-[64px] items-center justify-between gap-4 md:min-h-[80px]">
                    <Link to="/" onClick={toTop} {...nameX}
                        className={cn('flex min-h-11 min-w-0 items-center text-[var(--site-text)] no-underline', nameX.className)}>
                        <span className={cn(serif, 'min-w-0 truncate text-[24px] font-normal leading-none sm:text-[26px] md:text-[32px]')}>{name}</span>
                    </Link>
                    <div className="flex shrink-0 items-center gap-3 sm:gap-5 lg:gap-7">
                        <div className="hidden items-center gap-7 lg:flex">
                            {nav.map(item => (
                                <Link key={item.key} to={item.to} aria-current={current === item.key ? 'page' : undefined} className={navLink(current === item.key)}>{item.label}</Link>
                            ))}
                            {trackPath && <Link to={trackPath} className={navLink(false)}>{orderTrackingLabel(trackPath)}</Link>}
                        </div>
                        {canOrder && (
                            <Link to="/siparis" aria-label={`Sepet, ${cart.count} ürün`} aria-current={current === 'siparis' ? 'page' : undefined} {...orderX}
                                className={cn(navLink(current === 'siparis'), 'gap-1 font-semibold text-[var(--site-text)]', orderX.className)}>
                                Sepet<span className="tabular-nums text-[var(--site-accent-text)]">({cart.count})</span>
                            </Link>
                        )}
                        {canReserve && (
                            <Link to={RESERVATION_PATH} aria-current={current === 'rezervasyon' ? 'page' : undefined} {...reserveX}
                                className={cn(sdButton.ink, 'hidden min-h-11 px-5 text-[14px] sm:inline-flex', reserveX.className)}>Masa ayırt</Link>
                        )}
                        <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-controls={panelId}
                            aria-label={open ? 'Sayfaları kapat' : 'İçindekiler: sayfalar'}
                            className="-mr-2 inline-flex min-h-11 min-w-11 items-center justify-center gap-2 text-[15px] font-semibold text-[var(--site-text)] sm:mr-0 lg:hidden">
                            <span aria-hidden="true" className="hidden sm:inline">{open ? 'Kapat' : 'İçindekiler'}</span>
                            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                                {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 8h16M4 16h16" />}
                            </svg>
                        </button>
                    </div>
                </nav>
                {open && (
                    <nav id={panelId} aria-label="Sayfalar" className="border-t border-[var(--site-border)] pb-8 pt-2 lg:hidden">
                        <ol className="m-0 flex list-none flex-col p-0">
                            {panelLinks.map((item, i) => (
                                <li key={item.key} className="border-b border-[var(--site-border)]">
                                    <Link to={item.to} onClick={close} aria-current={item.on ? 'page' : undefined}
                                        className="flex min-h-[60px] items-baseline gap-4 py-3 text-[var(--site-text)] no-underline">
                                        <span aria-hidden="true" className={cn('w-7 shrink-0 text-[12px] font-semibold tabular-nums tracking-[0.12em]', item.on ? 'text-[var(--site-accent-text)]' : 'text-[var(--site-muted)]')}>
                                            {String(i + 1).padStart(2, '0')}
                                        </span>
                                        <span className={cn(serif, 'text-[30px] font-normal leading-none', item.on && 'italic')}>{item.label}</span>
                                    </Link>
                                </li>
                            ))}
                        </ol>
                        {canReserve && <Link to={RESERVATION_PATH} onClick={close} className={cn(sdButton.ink, 'mt-6 w-full')}>Masa ayırt</Link>}
                    </nav>
                )}
            </header>
        </div>
    );
}

export function SadeFooter({ site, bottomBar, visit }: DesignFooterProps) {
    const edit = useSiteEdit();
    const fixedX = editExternal(edit, 'fixed');
    const ordering = useOnlineOrdering();
    const canOrder = useOnlineOrderingAvailable();
    const trackPath = useOrderTrackingLink();
    const name = restaurantName(site);
    const nav = siteNav(site);
    const canReserve = canReserveOnline(site);
    const c = site.site;
    const address = fullAddress(site);
    const rows = visit ? weekSchedule(site) : null;
    const lastOrder = ordering?.state === 'open' && ordering.lastOrderAt ? timeOfDay(ordering.lastOrderAt) : null;

    const footLink = 'inline-flex min-h-11 items-center text-[15px] text-[var(--site-on-footer)] no-underline underline-offset-[6px] hover:underline';
    const label = cn(sdLabel, 'mb-3 text-[var(--site-footer-muted)]');

    const contact: { key: string; label: string; value: string; href: string; external?: boolean }[] = [];
    if (visit && site.phone) contact.push({ key: 'tel', label: 'Telefon', value: site.phone, href: telHref(site.phone) });
    if (visit && c.whatsappPhone) contact.push({ key: 'wa', label: 'WhatsApp', value: c.whatsappPhone, href: whatsappHref(c.whatsappPhone), external: true });
    if (visit && c.instagramUrl) contact.push({ key: 'ig', label: 'Instagram', value: instagramHandle(c.instagramUrl), href: c.instagramUrl, external: true });

    const pages: { key: string; to: string; label: string }[] = [
        { key: 'home', to: '/', label: 'Ana sayfa' },
        ...nav,
        ...(canOrder ? [{ key: 'siparis', to: '/siparis', label: 'Paket sipariş' }] : []),
        ...(trackPath ? [{ key: 'takip', to: trackPath, label: 'Siparişim nerede?' }] : []),
        ...(canReserve ? [{ key: 'rez', to: RESERVATION_PATH, label: 'Masa ayırt' }, { key: 'sorgula', to: RESERVATION_LOOKUP_PATH, label: 'Rezervasyon sorgula' }] : []),
    ];

    return (
        <footer className={cn(sans, 'mt-auto border-t border-[var(--site-border-mid)] bg-[var(--site-footer-bg)] text-[var(--site-on-footer)]',
            bottomBar && 'pb-[calc(84px+env(safe-area-inset-bottom))] md:pb-0')}>
            <div className={cn(sdWrap, 'flex flex-col gap-14 pb-10 pt-16 sm:pt-20')}>
                <div className="flex flex-col gap-3">
                    <p className={cn(sdLabel, 'text-[var(--site-footer-muted)]')}>Künye</p>
                    <p className={cn(serif, 'm-0 break-words text-[44px] font-normal leading-[0.95] sm:text-[64px]')}>{name}</p>
                    {c.tagline && <p className={cn(serif, 'm-0 max-w-[44ch] text-[19px] italic leading-snug text-[var(--site-footer-muted)]')}>{c.tagline}</p>}
                </div>

                <div className="grid gap-10 border-t border-[var(--site-border-mid)] pt-10 sm:grid-cols-2 lg:grid-cols-4">
                    {visit && address && (
                        <div>
                            <p className={label}>Adres</p>
                            <p className="m-0 text-[15px] leading-relaxed">
                                {site.openAddress || address}
                                {site.openAddress && (site.district || site.city) && <><br />{[site.district, site.city].filter(Boolean).join(' / ')}</>}
                            </p>
                            <a href={directionsUrl(address)} target="_blank" rel="noopener noreferrer" className={cn(footLink, 'font-semibold underline decoration-[var(--site-accent-line)]')}>Yol tarifi al</a>
                        </div>
                    )}
                    {rows && (
                        <div>
                            <p className={label}>Saatler</p>
                            <dl className="m-0 flex flex-col gap-1 text-[15px]">
                                {rows.map(r => (
                                    <div key={r.day} className={cn('flex justify-between gap-4', r.isToday ? 'font-semibold' : 'text-[var(--site-footer-muted)]')}>
                                        <dt>{r.label}{r.isToday && <span className="sr-only"> (bugün)</span>}</dt>
                                        <dd className="m-0 tabular-nums">{r.text}</dd>
                                    </div>
                                ))}
                                {lastOrder && (
                                    <div className="flex justify-between gap-4 pt-1 text-[var(--site-footer-muted)]">
                                        <dt>Paket sipariş</dt><dd className="m-0 tabular-nums">{untilTime(lastOrder)}</dd>
                                    </div>
                                )}
                            </dl>
                            {c.hoursNote && <p className="m-0 mt-2 text-[13px] text-[var(--site-footer-muted)]">{c.hoursNote}</p>}
                        </div>
                    )}
                    {contact.length > 0 && (
                        <div>
                            <p className={label}>İletişim</p>
                            <ul className="m-0 flex list-none flex-col p-0">
                                {contact.map(row => (
                                    <li key={row.key}>
                                        <a href={row.href} target={row.external ? '_blank' : undefined} rel={row.external ? 'noopener noreferrer' : undefined} className={cn(footLink, 'gap-2')}>
                                            <span className="text-[var(--site-footer-muted)]">{row.label}</span>
                                            <span className="font-semibold tabular-nums">{row.value}</span>
                                        </a>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                    <nav aria-label="Alt menü">
                        <p className={label}>Sayfalar</p>
                        <ul className="m-0 flex list-none flex-col p-0">
                            {pages.map(p => <li key={p.key}><Link to={p.to} className={footLink}>{p.label}</Link></li>)}
                        </ul>
                    </nav>
                </div>

                <div className="flex flex-col gap-1 border-t border-[var(--site-border-mid)] pt-6 text-[13px] text-[var(--site-footer-muted)] sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-6">
                    <span {...fixedX} className={cn('inline-flex min-h-11 items-center', fixedX.className)}>© {new Date().getFullYear()} {name} ·&nbsp;<strong className="font-semibold text-[var(--site-on-footer)]">Sophram</strong>&nbsp;ile hazırlandı</span>
                    <Link to="/gizlilik-politikasi" {...fixedX} className={cn('inline-flex min-h-11 items-center hover:text-[var(--site-on-footer)]', fixedX.className)}>KVKK</Link>
                    <Link to="/login" {...fixedX} className={cn('inline-flex min-h-11 items-center hover:text-[var(--site-on-footer)]', fixedX.className)}>Personel girişi</Link>
                </div>
            </div>
        </footer>
    );
}

import { useEffect, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { canReserveOnline } from '@/features/customerSite/types';
import { RESERVATION_LOOKUP_PATH } from '@/features/customerSite/reservationCode';
import { useOnlineOrdering, useOnlineOrderingAvailable } from '@/features/delivery/useOnlineOrderingAvailable';
import { orderTrackingLabel, useOrderTrackingLink, useSiteCart } from '@/features/delivery/useSiteCart';
import { cn } from '@/lib/utils';
import { RESERVATION_PATH, instagramHandle, sans, serif, siteNav, untilTime } from '../../siteParts';
import { directionsUrl, telHref, whatsappHref } from '../../siteTheme';
import { fullAddress, restaurantName, weekSchedule } from '../../useSite';
import { editExternal, useSiteEdit, useSiteWindow } from '../../siteEditContext';
import { useScrolled } from '../../useScrolled';
import type { DesignFooterProps, DesignHeaderProps } from '../registry';
import { SteamMark, TodayChip, Wave } from './SicakBits';
import { scButton, scDark, scWrap } from './sicakUi';

// Sıcak'ın çerçevesi.
// - Üst menü: kafe tentesi gibi: krem bar, alt kenarı küçük yuvarlak tırtıllar halinde içeriğin üstüne sarkar. Solda buğu
//   işareti ve ad, ortada sayfalar (seçili olanın altı dalgalı çizgi), sağda Sepet ve "Masa ayırt". Telefonda ad + Sepet +
//   menü düğmesi; menü tentenin altında iri bağlantılarla açılır (bugünün saati de orada).
// - Alt bilgi: koyu "ocak" zemin; üst kenarı dalga (önceki bölümün üstüne biner), büyük "Afiyet olsun" satırı, adres,
//   gün gün saatler (bugün vurgu renginde), iletişim ve sayfalar; en altta sabit satır.

function timeOfDay(iso: string): string {
    return new Date(iso).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
}

/** Tentenin alt kenarı: bar renginde yarım daireler (genişliğe göre tekrar eder). */
const AWNING = {
    backgroundImage: 'radial-gradient(circle at 50% 0, var(--site-bg) 9.5px, transparent 10px)',
    backgroundSize: '22px 11px',
    backgroundRepeat: 'repeat-x',
} as const;

export function SicakHeader({ site, current, sticky }: DesignHeaderProps) {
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

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
        win.addEventListener('keydown', onKey);
        return () => win.removeEventListener('keydown', onKey);
    }, [open, win]);

    const close = () => setOpen(false);
    const toTop = () => { if (current === 'home') win.scrollTo({ top: 0, behavior: 'smooth' }); };
    const navLink = (on: boolean) => cn('inline-flex h-11 items-center px-3 text-[15px] font-semibold no-underline transition-colors',
        on ? 'text-[var(--site-text)] underline decoration-wavy decoration-[var(--site-accent)] decoration-2 underline-offset-[9px]' : 'text-[var(--site-sub)] hover:text-[var(--site-text)]');
    const panelLink = 'flex min-h-14 items-center justify-between gap-4 border-b border-dashed border-[var(--site-border-mid)] text-[26px] leading-none text-[var(--site-text)] no-underline';

    return (
        <div className={cn(sans, sticky ? 'sticky' : 'relative', 'top-0 z-50')}>
            <header className={cn('bg-[var(--site-bg)] text-[var(--site-text)] transition-shadow duration-300',
                (scrolled || open) && 'shadow-[0_10px_24px_-20px_color-mix(in_srgb,var(--site-text)_70%,transparent)]')}>
                <nav aria-label="Ana menü" className="mx-auto flex min-h-[64px] max-w-[1180px] items-center gap-2 px-4 sm:gap-3 sm:px-8 lg:min-h-[76px]">
                    <Link to="/" onClick={toTop} {...nameX}
                        className={cn('flex min-h-11 min-w-0 items-center gap-2.5 text-[var(--site-text)] no-underline', nameX.className)}>
                        <SteamMark className="h-9 w-9 sm:h-10 sm:w-10" />
                        <span className={cn(serif, 'min-w-0 truncate text-[20px] leading-none sm:text-[25px]')}>{name}</span>
                    </Link>
                    <div className="ml-auto hidden items-center gap-1 lg:flex">
                        {nav.map(item => (
                            <Link key={item.key} to={item.to} aria-current={current === item.key ? 'page' : undefined} className={navLink(current === item.key)}>{item.label}</Link>
                        ))}
                        {trackPath && <Link to={trackPath} className={navLink(false)}>{orderTrackingLabel(trackPath)}</Link>}
                    </div>
                    <div className="ml-auto flex shrink-0 items-center gap-2 lg:ml-3">
                        {canOrder && (
                            <Link to="/siparis" aria-label={`Sepet, ${cart.count} ürün`} aria-current={current === 'siparis' ? 'page' : undefined} {...orderX}
                                className={cn('inline-flex h-11 items-center gap-2 rounded-[14px] bg-[var(--site-alt)] pl-3.5 pr-1.5 text-sm font-bold text-[var(--site-text)] no-underline transition-colors hover:bg-[color-mix(in_srgb,var(--site-alt)_70%,var(--site-accent))] max-sm:pl-1.5', orderX.className)}>
                                <span className="max-sm:sr-only">Sepet</span>
                                <span className="inline-flex h-8 min-w-8 items-center justify-center rounded-[10px] bg-[var(--site-accent)] px-2 text-xs font-extrabold tabular-nums text-[var(--site-on-accent)]">{cart.count}</span>
                            </Link>
                        )}
                        {canReserve && (
                            <Link to={RESERVATION_PATH} aria-current={current === 'rezervasyon' ? 'page' : undefined} {...reserveX}
                                className={cn(scButton.accent, 'hidden min-h-11 rounded-[14px] px-5 text-sm sm:inline-flex', reserveX.className)}>Masa ayırt</Link>
                        )}
                        <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-controls={panelId}
                            aria-label={open ? 'Menüyü kapat' : 'Menüyü aç'}
                            className="flex h-11 w-11 items-center justify-center rounded-[14px] border-2 border-[var(--site-text)] text-[var(--site-text)] lg:hidden">
                            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                                {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 8c3-2 5 2 8 0s5-2 8 0M4 16c3-2 5 2 8 0s5-2 8 0" />}
                            </svg>
                        </button>
                    </div>
                </nav>
                {open && (
                    <nav id={panelId} aria-label="Sayfalar" className="mx-auto max-w-[1180px] px-4 pb-6 sm:px-8 lg:hidden">
                        <TodayChip site={site} className="mb-3" />
                        <div className="flex flex-col">
                            <Link to="/" onClick={close} aria-current={current === 'home' ? 'page' : undefined} className={cn(serif, panelLink)}>Ana sayfa</Link>
                            {nav.map(item => (
                                <Link key={item.key} to={item.to} onClick={close} aria-current={current === item.key ? 'page' : undefined} className={cn(serif, panelLink)}>
                                    {item.label}{current === item.key && <SteamMark className="h-7 w-7" />}
                                </Link>
                            ))}
                            {canOrder && <Link to="/siparis" onClick={close} className={cn(serif, panelLink)}>Paket sipariş</Link>}
                            {trackPath && <Link to={trackPath} onClick={close} className={cn(serif, panelLink)}>{orderTrackingLabel(trackPath)}</Link>}
                            {canReserve && <Link to={RESERVATION_LOOKUP_PATH} onClick={close} className={cn(serif, panelLink)}>Rezervasyon sorgula</Link>}
                        </div>
                        {canReserve && <Link to={RESERVATION_PATH} onClick={close} className={cn(scButton.accent, 'mt-5 w-full')}>Masa ayırt</Link>}
                    </nav>
                )}
            </header>
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-full h-[11px]" style={AWNING} />
        </div>
    );
}

export function SicakFooter({ site, bottomBar, visit }: DesignFooterProps) {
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
    const label = 'm-0 text-[15px] font-bold text-[var(--site-accent-text)]';
    const link = 'inline-flex min-h-11 items-center text-[15px] text-[var(--site-on-footer)] no-underline underline-offset-4 hover:underline';

    const contact: { key: string; label: string; href: string; external?: boolean }[] = [];
    if (visit && site.phone) contact.push({ key: 'tel', label: site.phone, href: telHref(site.phone) });
    if (visit && c.whatsappPhone) contact.push({ key: 'wa', label: `WhatsApp ${c.whatsappPhone}`, href: whatsappHref(c.whatsappPhone), external: true });
    if (visit && c.instagramUrl) contact.push({ key: 'ig', label: instagramHandle(c.instagramUrl), href: c.instagramUrl, external: true });

    return (
        <footer className={cn(sans, 'relative z-[1] mt-auto text-[var(--site-on-footer)]')}>
            {/* Dalga, üstteki bölümün üstüne biner (hangi renk olursa olsun). */}
            <div className="-mt-[30px] sm:-mt-[46px]"><Wave top="transparent" bottom="var(--site-footer-bg)" flip /></div>
            <div className={cn(scDark, 'bg-[var(--site-footer-bg)] pb-8 pt-8 text-[var(--site-on-footer)] sm:pt-10', bottomBar && 'pb-[calc(96px+env(safe-area-inset-bottom))] md:pb-8')}>
                <div className={scWrap}>
                    <div className="flex flex-col gap-5 border-b border-dashed border-[color-mix(in_srgb,var(--site-on-footer)_22%,transparent)] pb-8 sm:flex-row sm:items-end sm:justify-between">
                        <div className="flex min-w-0 items-center gap-3">
                            <SteamMark tone="light" className="h-12 w-12 sm:h-14 sm:w-14" />
                            <div className="min-w-0">
                                <p className={cn(serif, 'm-0 text-[34px] leading-none sm:text-[46px]')}>Afiyet olsun.</p>
                                <p className="m-0 mt-1.5 break-words text-[16px] text-[var(--site-footer-muted)]">{name}</p>
                            </div>
                        </div>
                        {canReserve && <Link to={RESERVATION_PATH} className={cn(scButton.accent, 'self-start sm:self-auto')}>Masa ayırt</Link>}
                    </div>

                    <div className="grid gap-10 pt-8 sm:grid-cols-2 md:grid-cols-[minmax(0,1.2fr)_repeat(3,minmax(0,1fr))] md:gap-8">
                        {visit && address ? (
                            <div className="flex flex-col gap-2">
                                <p className={label}>Adresimiz</p>
                                <a href={directionsUrl(address)} target="_blank" rel="noopener noreferrer" className="max-w-[32ch] text-[15px] leading-relaxed text-[var(--site-on-footer)] no-underline hover:underline">
                                    {site.openAddress || address}{site.openAddress && (site.district || site.city) && <>, {[site.district, site.city].filter(Boolean).join(' / ')}</>}
                                </a>
                                {visit && <TodayChip site={site} tone="dark" className="mt-2 self-start" />}
                            </div>
                        ) : <div className="hidden md:block" />}

                        {rows && (
                            <div className="flex flex-col gap-2">
                                <p className={label}>Saatlerimiz</p>
                                <dl className="m-0 flex flex-col">
                                    {rows.map(r => (
                                        <div key={r.day} className={cn('flex justify-between gap-3 py-1 text-[14px]', r.isToday ? 'font-bold text-[var(--site-accent-text)]' : 'text-[var(--site-footer-muted)]')}>
                                            <dt>{r.label}{r.isToday && <span className="sr-only"> (bugün)</span>}</dt>
                                            <dd className="m-0 tabular-nums">{r.text}</dd>
                                        </div>
                                    ))}
                                    {lastOrder && (
                                        <div className="flex justify-between gap-3 py-1 text-[14px] text-[var(--site-footer-muted)]">
                                            <dt>Paket sipariş</dt><dd className="m-0 tabular-nums">{untilTime(lastOrder)}</dd>
                                        </div>
                                    )}
                                </dl>
                                {c.hoursNote && <p className="m-0 text-[13px] text-[var(--site-footer-muted)]">{c.hoursNote}</p>}
                            </div>
                        )}

                        {contact.length > 0 && (
                            <div className="flex flex-col gap-2">
                                <p className={label}>Ulaşın</p>
                                <ul className="m-0 flex list-none flex-col p-0">
                                    {contact.map(row => (
                                        <li key={row.key}>
                                            <a href={row.href} target={row.external ? '_blank' : undefined} rel={row.external ? 'noopener noreferrer' : undefined} className={cn(link, 'break-all')}>{row.label}</a>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}

                        <nav aria-label="Alt menü" className="flex flex-col gap-2">
                            <p className={label}>Sayfalar</p>
                            <ul className="m-0 flex list-none flex-col p-0">
                                {nav.map(item => <li key={item.key}><Link to={item.to} className={link}>{item.label}</Link></li>)}
                                {canOrder && <li><Link to="/siparis" className={link}>Paket sipariş</Link></li>}
                                {trackPath && <li><Link to={trackPath} className={link}>Siparişim nerede?</Link></li>}
                                {canReserve && <li><Link to={RESERVATION_LOOKUP_PATH} className={link}>Rezervasyon sorgula</Link></li>}
                            </ul>
                        </nav>
                    </div>

                    <div className="mt-10 flex flex-wrap items-center justify-between gap-x-5 gap-y-1 border-t border-[color-mix(in_srgb,var(--site-on-footer)_16%,transparent)] pt-4 text-[13px] text-[var(--site-footer-muted)]">
                        <span {...fixedX} className={cn('inline-flex min-h-11 items-center', fixedX.className)}>© {new Date().getFullYear()} {name} ·&nbsp;<strong className="font-bold text-[var(--site-on-footer)]">Sophram</strong>&nbsp;ile hazırlandı</span>
                        <span className="flex gap-5">
                            <Link to="/gizlilik-politikasi" {...fixedX} className={cn('inline-flex min-h-11 items-center hover:text-[var(--site-on-footer)]', fixedX.className)}>KVKK</Link>
                            <Link to="/login" {...fixedX} className={cn('inline-flex min-h-11 items-center hover:text-[var(--site-on-footer)]', fixedX.className)}>Personel girişi</Link>
                        </span>
                    </div>
                </div>
            </div>
        </footer>
    );
}

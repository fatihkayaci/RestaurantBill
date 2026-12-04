import { useEffect, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { canReserveOnline, type PublicSite } from '@/features/customerSite/types';
import { RESERVATION_LOOKUP_PATH } from '@/features/customerSite/reservationCode';
import { useOnlineOrdering, useOnlineOrderingAvailable } from '@/features/delivery/useOnlineOrderingAvailable';
import { orderTrackingLabel, useOrderTrackingLink, useSiteCart } from '@/features/delivery/useSiteCart';
import { cn } from '@/lib/utils';
import { RESERVATION_PATH, instagramHandle, sans, serif, siteNav, untilTime } from '../../siteParts';
import { directionsUrl, initials, telHref, whatsappHref } from '../../siteTheme';
import { fullAddress, restaurantName, weekSchedule } from '../../useSite';
import { editExternal, useSiteEdit, useSiteWindow } from '../../siteEditContext';
import { useHideOnScroll } from '../../useScrolled';
import type { DesignFooterProps, DesignHeaderProps } from '../registry';
import { Burst, OpenTag, PhoneGlyph } from './RenkliBits';
import { RK_CYCLE, rkLabel, rkPoster, rkRound, rkRoundSm, rkTone, rkToneAccent, rkWrap, timeOfDay } from './renkliParts';

// "Renkli ve sıcak" çerçevesi.
// - Üst menü: kum zeminin üstünde yüzen MÜREKKEP rengi kalın şerit (yuvarlak köşeli). Solda hardal güneş rozetinde
//   logo ya da baş harfler, kalın ad ve semt; ortada sayfalar etiket gibi (açık sayfa hardal etiket); sağda hardal Sepet
//   (adet rozeti) ve vurgu renginde "Masa ayırt". Telefonda ad + Sepet + menü düğmesi; menü açılınca sayfalar renk renk
//   BENTO kutular (iki sütun), altında büyük "Ara" düğmesi.
// - Alt bilgi: alt bilgi renginde (zeytin) dev ad, "Afiyet olsun" patlama rozeti ve üç kutu: saatler (krem), telefon ve
//   iletişim (hardal), adres (mürekkep). Sayfa bağlantıları etiket etiket. En altta sabit satır.

function LogoMark({ site, size = 'md' }: { site: PublicSite; size?: 'md' | 'lg' }) {
    const name = restaurantName(site);
    const logo = site.site.logoUrl;
    const box = size === 'lg' ? 'h-[72px] w-[72px]' : 'h-12 w-12 sm:h-[54px] sm:w-[54px]';
    if (logo) {
        return (
            <span className={cn('flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--site-card)] p-1.5', box)}>
                <img src={logo} alt="" className="max-h-full max-w-full object-contain" />
            </span>
        );
    }
    return (
        <Burst tone="mustard" tilt={-10} className={box}>
            <span aria-hidden="true" className={cn(serif, size === 'lg' ? 'text-[24px]' : 'text-[17px] sm:text-[19px]')}>{initials(name)}</span>
        </Burst>
    );
}

export function RenkliHeader({ site, current, sticky }: DesignHeaderProps) {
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
    const place = [site.district, site.city].filter(Boolean).join(' · ');

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
        win.addEventListener('keydown', onKey);
        return () => win.removeEventListener('keydown', onKey);
    }, [open, win]);

    const close = () => setOpen(false);
    const toTop = () => { if (current === 'home') win.scrollTo({ top: 0, behavior: 'smooth' }); };
    const navLink = (on: boolean) => cn('inline-flex h-11 items-center whitespace-nowrap rounded-full px-4 text-[15px] font-extrabold no-underline transition-colors',
        on ? 'bg-[var(--site-mustard)] text-[var(--site-text)]' : 'text-[var(--site-on-paper-sub)] hover:bg-[color-mix(in_srgb,var(--site-on-paper)_12%,transparent)] hover:text-[var(--site-on-paper)]');

    const panelItems: { key: string; label: string; to: string; on: boolean }[] = [
        { key: 'home', label: 'Ana sayfa', to: '/', on: current === 'home' },
        ...nav.map(item => ({ key: item.key, label: item.label, to: item.to, on: current === item.key })),
    ];
    if (canOrder) panelItems.push({ key: 'siparis', label: 'Paket sipariş', to: '/siparis', on: current === 'siparis' });
    if (trackPath) panelItems.push({ key: 'takip', label: orderTrackingLabel(trackPath), to: trackPath, on: false });
    if (canReserve) panelItems.push({ key: 'sorgula', label: 'Rezervasyon sorgula', to: RESERVATION_LOOKUP_PATH, on: current === 'rezervasyon-sorgula' });

    return (
        <div className={cn(sans, sticky ? 'sticky' : 'relative', 'top-0 z-50 px-2 pt-2 transition-transform duration-500 ease-out motion-reduce:transition-none sm:px-4 sm:pt-3', hidden && '-translate-y-[120%]')}>
            <header className={cn('rk-on-color mx-auto max-w-[1380px] bg-[var(--site-paper)] text-[var(--site-on-paper)] shadow-[0_14px_30px_-18px_rgba(0,0,0,0.55)]', rkRoundSm)}>
                <nav aria-label="Ana menü" className="flex min-h-[68px] items-center gap-2 py-2 pl-2 pr-2 sm:min-h-[76px] sm:gap-3 sm:pl-3">
                    <Link to="/" onClick={toTop} {...nameX}
                        className={cn('flex min-h-11 min-w-0 flex-1 items-center gap-3 text-[var(--site-on-paper)] no-underline lg:flex-none', nameX.className)}>
                        <LogoMark site={site} />
                        <span className="flex min-w-0 flex-col">
                            <span className={cn(serif, 'line-clamp-2 break-words text-[20px] leading-[0.98] sm:text-[24px]')}>{name}</span>
                            {place && <span className={cn('mt-0.5 hidden truncate sm:block', rkLabel, 'text-[11px] text-[var(--site-mustard-text)]')}>{place}</span>}
                        </span>
                    </Link>
                    <div className="hidden min-w-0 flex-1 items-center justify-center gap-1 lg:flex">
                        <Link to="/" onClick={toTop} aria-current={current === 'home' ? 'page' : undefined} className={navLink(current === 'home')}>Ana sayfa</Link>
                        {nav.map(item => (
                            <Link key={item.key} to={item.to} aria-current={current === item.key ? 'page' : undefined} className={navLink(current === item.key)}>{item.label}</Link>
                        ))}
                        {trackPath && <Link to={trackPath} className={navLink(false)}>{orderTrackingLabel(trackPath)}</Link>}
                    </div>
                    {canOrder && (
                        <Link to="/siparis" aria-label={`Sepet, ${cart.count} ürün`} aria-current={current === 'siparis' ? 'page' : undefined} {...orderX}
                            className={cn('inline-flex h-12 shrink-0 items-center gap-2 rounded-full bg-[var(--site-mustard)] pl-4 pr-1.5 text-sm font-extrabold text-[var(--site-text)] no-underline transition-[filter] hover:brightness-105', orderX.className)}>
                            Sepet
                            <span className="inline-flex h-9 min-w-9 items-center justify-center rounded-full bg-[var(--site-text)] px-2 text-[13px] tabular-nums text-[var(--site-mustard)]">{cart.count}</span>
                        </Link>
                    )}
                    {canReserve && (
                        <Link to={RESERVATION_PATH} aria-current={current === 'rezervasyon' ? 'page' : undefined} {...reserveX}
                            className={cn('hidden h-12 shrink-0 items-center whitespace-nowrap rounded-full bg-[var(--site-accent)] px-5 text-sm font-extrabold text-[var(--site-on-accent)] no-underline transition-[filter] hover:brightness-105 lg:inline-flex', reserveX.className)}>
                            Masa ayırt
                        </Link>
                    )}
                    <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-controls={panelId}
                        aria-label={open ? 'Menüyü kapat' : 'Menüyü aç'}
                        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--site-on-paper)_14%,transparent)] text-[var(--site-on-paper)] lg:hidden">
                        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
                            {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h10M4 17h16" />}
                        </svg>
                    </button>
                </nav>
            </header>

            {open && (
                <nav id={panelId} aria-label="Sayfalar" className="mx-auto mt-2 max-h-[calc(100svh-96px)] max-w-[1380px] overflow-y-auto overflow-x-hidden lg:hidden">
                    <ul className="m-0 grid list-none grid-cols-2 gap-2 p-0">
                        {panelItems.map((item, i) => {
                            const tone = item.on ? 'paper' : RK_CYCLE[i % RK_CYCLE.length];
                            return (
                                <li key={item.key} className={cn('min-w-0', panelItems.length % 2 === 1 && i === 0 && 'col-span-2')}>
                                    <Link to={item.to} onClick={close} aria-current={item.on ? 'page' : undefined}
                                        className={cn('rk-on-color flex min-h-[92px] items-end p-3.5 no-underline', rkRoundSm, rkTone[tone], tone === 'card' && 'shadow-[inset_0_0_0_2px_var(--site-border-mid)]')}>
                                        <span className={cn(serif, 'min-w-0 break-words text-[clamp(18px,5.3vw,26px)] leading-[0.95]')}>{item.label}</span>
                                    </Link>
                                </li>
                            );
                        })}
                    </ul>
                    <div className={cn('mt-2 flex flex-col gap-3 bg-[var(--site-card)] p-4', rkRoundSm)}>
                        <OpenTag site={site} tone="mustard" className="self-start" />
                        {site.phone && (
                            <a href={telHref(site.phone)} className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-[var(--site-text)] px-6 text-[15px] font-extrabold text-[var(--site-bg)] no-underline">
                                <PhoneGlyph className="h-5 w-5" />Ara: {site.phone}
                            </a>
                        )}
                        {canReserve && (
                            <Link to={RESERVATION_PATH} onClick={close} className="inline-flex min-h-[52px] items-center justify-center rounded-full bg-[var(--site-accent)] px-6 text-[15px] font-extrabold text-[var(--site-on-accent)] no-underline">Masa ayırt</Link>
                        )}
                    </div>
                </nav>
            )}
        </div>
    );
}

export function RenkliFooter({ site, bottomBar, visit }: DesignFooterProps) {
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
    const hasContact = visit && Boolean(site.phone || c.whatsappPhone || c.instagramUrl);
    const tagLink = 'inline-flex min-h-11 items-center rounded-full bg-[color-mix(in_srgb,var(--site-on-footer)_12%,transparent)] px-4 text-sm font-extrabold text-[var(--site-on-footer)] no-underline transition-colors hover:bg-[var(--site-mustard)] hover:text-[var(--site-text)]';
    const tileCount = (rows ? 1 : 0) + (hasContact ? 1 : 0) + (visit && address ? 1 : 0);

    return (
        <footer className={cn(sans, 'rk-on-color mt-auto bg-[var(--site-footer-bg)] text-[var(--site-on-footer)]', bottomBar && 'pb-[calc(84px+env(safe-area-inset-bottom))] md:pb-0')}>
            <div className={cn(rkWrap, 'flex flex-col gap-8 py-12 sm:py-16')}>
                <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
                    <div className="flex min-w-0 items-center gap-4">
                        <LogoMark site={site} size="lg" />
                        <p className={cn(rkPoster, 'min-w-0 text-[44px] sm:text-[64px] lg:text-[80px]')}>{name}</p>
                    </div>
                    <Burst tone="mustard" tilt={8} className="hidden h-[124px] w-[124px] md:inline-flex">
                        <span className={cn(serif, 'text-[22px]')}>Afiyet olsun</span>
                    </Burst>
                </div>

                {tileCount > 0 && (
                    <div className={cn('grid gap-3 sm:gap-4', tileCount >= 2 && 'md:grid-cols-2', tileCount >= 3 && 'lg:grid-cols-3')}>
                        {rows && (
                            <section aria-labelledby="rk-alt-saat" className={cn('flex min-w-0 flex-col gap-3 p-5 sm:p-6', rkRound, rkTone.card)}>
                                <h2 id="rk-alt-saat" className={cn('m-0', rkLabel, rkToneAccent.card)}>Çalışma saatleri</h2>
                                <dl className="m-0 flex flex-col gap-0.5">
                                    {rows.map(r => (
                                        <div key={r.day} className={cn('flex items-baseline justify-between gap-4 rounded-full px-3 py-1 text-[15px]',
                                            r.isToday ? 'bg-[var(--site-mustard)] font-extrabold text-[var(--site-text)]' : 'text-[var(--site-sub)]')}>
                                            <dt>{r.label}{r.isToday && <span className="sr-only"> (bugün)</span>}</dt>
                                            <dd className="m-0 tabular-nums">{r.text}</dd>
                                        </div>
                                    ))}
                                    {lastOrder && (
                                        <div className="flex items-baseline justify-between gap-4 px-3 py-1 text-[15px] text-[var(--site-sub)]">
                                            <dt>Paket sipariş</dt><dd className="m-0 font-bold tabular-nums text-[var(--site-text)]">{untilTime(lastOrder)}</dd>
                                        </div>
                                    )}
                                </dl>
                                {c.hoursNote && <p className="m-0 px-3 text-[13px] text-[var(--site-sub)]">{c.hoursNote}</p>}
                            </section>
                        )}
                        {hasContact && (
                            <section aria-labelledby="rk-alt-ilt" className={cn('flex min-w-0 flex-col gap-3 p-5 sm:p-6', rkRound, rkTone.mustard)}>
                                <h2 id="rk-alt-ilt" className={cn('m-0', rkLabel)}>Telefon ve iletişim</h2>
                                {site.phone && (
                                    <a href={telHref(site.phone)} className={cn(serif, 'inline-flex min-h-11 w-fit items-center break-all text-[34px] leading-none text-[var(--site-text)] no-underline tabular-nums hover:underline sm:text-[40px]')}>
                                        <span className="sr-only">Ara: </span>{site.phone}
                                    </a>
                                )}
                                <div className="mt-auto flex flex-wrap gap-2">
                                    {c.whatsappPhone && <a href={whatsappHref(c.whatsappPhone)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-full bg-[var(--site-text)] px-4 text-sm font-extrabold text-[var(--site-mustard)] no-underline">WhatsApp</a>}
                                    {c.instagramUrl && <a href={c.instagramUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-full bg-[var(--site-text)] px-4 text-sm font-extrabold text-[var(--site-mustard)] no-underline">{instagramHandle(c.instagramUrl)}</a>}
                                </div>
                            </section>
                        )}
                        {visit && address && (
                            <section aria-labelledby="rk-alt-adres" className={cn('flex min-w-0 flex-col gap-3 p-5 sm:p-6', rkRound, rkTone.paper)}>
                                <h2 id="rk-alt-adres" className={cn('m-0', rkLabel, rkToneAccent.paper)}>Adres</h2>
                                <p className="m-0 text-[17px] font-semibold leading-snug">{address}</p>
                                <a href={directionsUrl(address)} target="_blank" rel="noopener noreferrer"
                                    className="mt-auto inline-flex min-h-11 w-fit items-center rounded-full bg-[var(--site-mustard)] px-5 text-sm font-extrabold text-[var(--site-text)] no-underline">Yol tarifi al</a>
                            </section>
                        )}
                    </div>
                )}

                <nav aria-label="Alt menü" className="flex flex-wrap gap-2">
                    <Link to="/" className={tagLink}>Ana sayfa</Link>
                    {nav.map(item => <Link key={item.key} to={item.to} className={tagLink}>{item.label}</Link>)}
                    {canOrder && <Link to="/siparis" className={tagLink}>Paket sipariş</Link>}
                    {trackPath && <Link to={trackPath} className={tagLink}>Siparişim nerede?</Link>}
                    {canReserve && <Link to={RESERVATION_LOOKUP_PATH} className={tagLink}>Rezervasyon sorgula</Link>}
                </nav>
            </div>

            <div className="border-t border-[color-mix(in_srgb,var(--site-on-footer)_18%,transparent)]">
                <div className={cn(rkWrap, 'flex flex-wrap items-center gap-x-5 py-4 text-[13px] text-[var(--site-footer-muted)]')}>
                    <span {...fixedX} className={cn('inline-flex min-h-11 items-center', fixedX.className)}>© {new Date().getFullYear()} {name} ·&nbsp;<strong className="font-bold text-[var(--site-on-footer)]">Sophram</strong>&nbsp;ile hazırlandı</span>
                    <Link to="/gizlilik-politikasi" {...fixedX} className={cn('inline-flex min-h-11 items-center hover:text-[var(--site-on-footer)]', fixedX.className)}>KVKK</Link>
                    <Link to="/login" {...fixedX} className={cn('inline-flex min-h-11 items-center hover:text-[var(--site-on-footer)]', fixedX.className)}>Personel girişi</Link>
                </div>
            </div>
        </footer>
    );
}

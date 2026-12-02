import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { canReserveOnline, type PublicSite } from '@/features/customerSite/types';
import { useSiteCart } from '@/features/delivery/useSiteCart';
import { cn } from '@/lib/utils';
import { StockImageLabel } from '../../../components/StockImageLabel';
import { RESERVATION_PATH, serif } from '../../siteParts';
import { directionsUrl, telHref } from '../../siteTheme';
import { fullAddress } from '../../useSite';
import { EditableBlock, EmptySlot, ExternalHint } from '../../siteEdit';
import { useSiteEdit } from '../../siteEditContext';
import { todayHours } from '../esnaf/esnafParts';
import { burstClip, rkGap, rkLabel, rkPoster, rkRound, rkTagBase, rkTone, rkToneAccent, rkToneSub, rkWrap, type RkTone } from './renkliParts';
import './renkli.css';

// "Renkli ve sıcak" düzeninin küçük parçaları: güneş patlaması rozeti, etiket, "şu an açık" etiketi, alt sayfaların afiş
// kapağı ve sayfa sonundaki bento çağrı bandı.

/** Güneş patlaması rozeti (afişteki fiyat/yıl yıldızı). Dekor; içindeki yazı okunur kalır. */
export function Burst({ children, tone = 'mustard', tilt = -8, className, style }: {
    children: ReactNode; tone?: RkTone; tilt?: number; className?: string; style?: CSSProperties;
}) {
    return (
        <span className={cn('rk-sticker inline-flex aspect-square shrink-0 items-center justify-center p-2 text-center leading-[0.95]', rkTone[tone], className)}
            style={{ clipPath: burstClip(), '--rk-tilt': `${tilt}deg`, ...style } as CSSProperties}>
            <span className="flex flex-col items-center">{children}</span>
        </span>
    );
}

/** Etiket rozeti: yuvarlak, büyük harf; `hole` ile solunda etiket deliği. */
export function Tag({ children, tone = 'card', hole = false, tilt, className }: {
    children: ReactNode; tone?: RkTone; hole?: boolean; tilt?: number; className?: string;
}) {
    return (
        <span className={cn(rkTagBase, rkTone[tone], hole && 'rk-hole', tilt !== undefined && 'rk-sticker', className)}
            style={tilt !== undefined ? { '--rk-tilt': `${tilt}deg` } as CSSProperties : undefined}>
            {children}
        </span>
    );
}

/** "Şu an açık · 11:00 – 23:00" etiketi (bugünün saati); saat girilmemişse çizilmez. */
export function OpenTag({ site, tone = 'card', className }: { site: PublicSite; tone?: RkTone; className?: string }) {
    const today = todayHours(site);
    if (!today) return null;
    return (
        <EditableBlock target="hours" label="Çalışma saatleri" className="rounded-full">
            <span className={cn(rkTagBase, 'min-h-10 gap-2 px-4 text-[13px] normal-case tracking-normal', rkTone[tone], className)}>
                {today.open !== null && (
                    <span aria-hidden="true" className={cn('h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-current', today.open ? 'bg-[var(--site-dot-ok)]' : 'bg-[var(--site-dot-bad)]')} />
                )}
                <span className="whitespace-nowrap font-extrabold">{today.label}</span>
                {today.hours && <span className="whitespace-nowrap font-semibold tabular-nums">{today.hours}</span>}
            </span>
        </EditableBlock>
    );
}

export interface PosterPhoto { url?: string; target: string; label: string; emptyHint: string }

/**
 * Alt sayfaların afiş kapağı: kapak renginde büyük blok (köşede güneş ışınları), üst etiket, dev başlık, kısa giriş,
 * düğmeler; yanında (telefonda altında) sayfanın kapak fotoğrafı bloğu ya da rozetler. Fotoğraf yoksa blok tek başına.
 */
export function PosterHero({ id, kicker, heading, lead, aside, photo, tone = 'cover', children }: {
    id: string; kicker?: ReactNode; heading: ReactNode; lead?: ReactNode; aside?: ReactNode; photo?: PosterPhoto; tone?: RkTone; children?: ReactNode;
}) {
    const edit = useSiteEdit();
    const hasPhoto = Boolean(photo?.url);
    const showSlot = Boolean(photo && !photo.url && edit?.showEmpty);
    return (
        <section aria-labelledby={id} className={cn(rkWrap, 'pt-3 sm:pt-4')}>
            <div className={cn('grid', rkGap, (hasPhoto || showSlot) && 'lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]')}>
                <div className={cn('rk-on-color relative flex min-h-[300px] flex-col justify-end overflow-hidden p-6 sm:min-h-[380px] sm:p-10 lg:p-12', rkRound, rkTone[tone])}>
                    <span aria-hidden="true" className="rk-rays pointer-events-none absolute inset-0" />
                    {aside && <div className="relative z-[1] mb-2 flex flex-col items-end gap-2 sm:absolute sm:right-8 sm:top-8 sm:mb-0">{aside}</div>}
                    <div className={cn('relative flex min-w-0 flex-col items-start gap-4 sm:gap-5', aside && 'sm:pr-[130px] lg:pr-[150px]')}>
                        {kicker && <p className={cn('m-0', rkLabel, rkToneAccent[tone])}>{kicker}</p>}
                        {heading}
                        {lead && <div className={cn('max-w-[46ch] text-[17px] font-semibold leading-snug sm:text-[19px]', rkToneSub[tone])}>{lead}</div>}
                        {children}
                    </div>
                </div>
                {photo && hasPhoto && (
                    <EditableBlock target={photo.target} label={photo.label} chip="Fotoğrafı değiştir" className={rkRound}>
                        <div className={cn('relative h-full min-h-[220px] overflow-hidden bg-[var(--site-placeholder)]', rkRound)}>
                            <img src={photo.url} alt="" className="absolute inset-0 h-full w-full object-cover" />
                            {photo.url!.includes('/shared/stock/') && <StockImageLabel className="bottom-3 right-3" />}
                        </div>
                    </EditableBlock>
                )}
                {photo && showSlot && <EmptySlot target={photo.target} title={photo.emptyHint} className={cn('min-h-[200px] bg-[var(--site-card)]', rkRound)} />}
            </div>
        </section>
    );
}

/** Afiş başlığı (h1): dev ve sıkı. */
export function PosterTitle({ id, children, className }: { id: string; children: ReactNode; className?: string }) {
    return <h1 id={id} className={cn(rkPoster, 'text-balance text-[64px] sm:text-[104px] lg:text-[132px]', className)}>{children}</h1>;
}

interface CallTile { key: string; tone: RkTone; label: string; title: string; to?: string; href?: string; external?: boolean }

/**
 * Sayfa sonundaki bento çağrı bandı: büyük başlık bloğu + verisi olan eylem blokları (Masa ayırt / Sipariş ver,
 * telefon, yol tarifi). Düzenleyicide çizilmez (bilgiler başka sayfalardan gelir).
 */
export function CallBento({ site, title = 'Sizi bekliyoruz' }: { site: PublicSite; title?: string }) {
    const cart = useSiteCart();
    const address = fullAddress(site);
    const tiles: CallTile[] = [];
    if (canReserveOnline(site)) tiles.push({ key: 'rez', tone: 'accent', label: 'Rezervasyon', title: 'Masa ayırtın', to: RESERVATION_PATH });
    else if (cart.enabled) tiles.push({ key: 'paket', tone: 'accent', label: 'Paket sipariş', title: 'Sipariş verin', to: '/siparis' });
    if (site.phone) tiles.push({ key: 'ara', tone: 'paper', label: 'Telefon', title: site.phone, href: telHref(site.phone) });
    if (address) tiles.push({ key: 'yol', tone: 'mustard', label: 'Yol tarifi', title: site.district || site.city || 'Haritada aç', href: directionsUrl(address), external: true });
    if (tiles.length === 0) return null;
    return (
        <ExternalHint source="restaurant">
            <section aria-labelledby="rk-cagri" className={cn(rkWrap, 'py-10 sm:py-14')}>
                <div className={cn('grid', rkGap, tiles.length === 2 ? 'md:grid-cols-3' : 'md:grid-cols-2', tiles.length >= 3 && 'lg:grid-cols-4')}>
                    <div className={cn('rk-on-color relative flex min-h-[180px] items-end overflow-hidden p-6 sm:p-8', rkRound, rkTone.cover)}>
                        <span aria-hidden="true" className="rk-rays pointer-events-none absolute inset-0" />
                        <h2 id="rk-cagri" className={cn(rkPoster, 'relative text-[44px] sm:text-[54px]')}>{title}</h2>
                    </div>
                    {tiles.map(t => {
                        const body = (
                            <>
                                <span className={cn(rkLabel, rkToneAccent[t.tone])}>{t.label}</span>
                                <span className={cn(serif, 'mt-auto break-words text-[30px] leading-[0.95] tabular-nums sm:text-[34px]', t.key === 'ara' && 'lg:whitespace-nowrap lg:text-[clamp(22px,2.1vw,32px)]')}>{t.title}</span>
                                <svg aria-hidden="true" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="absolute right-5 top-5"><path d="M7 17 17 7M8 7h9v9" /></svg>
                            </>
                        );
                        const cls = cn('rk-lift rk-on-color relative flex min-h-[150px] flex-col gap-4 p-6 no-underline sm:min-h-[180px] sm:p-7', rkRound, rkTone[t.tone]);
                        return t.to
                            ? <Link key={t.key} to={t.to} className={cls}>{body}</Link>
                            : <a key={t.key} href={t.href} target={t.external ? '_blank' : undefined} rel={t.external ? 'noopener noreferrer' : undefined} className={cls}>{body}</a>;
                    })}
                </div>
            </section>
        </ExternalHint>
    );
}

/** Telefon simgesi. */
export function PhoneGlyph({ className }: { className?: string }) {
    return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className}>
            <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z" />
        </svg>
    );
}

import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { canReserveOnline, type PublicSite } from '@/features/customerSite/types';
import { useSiteCart } from '@/features/delivery/useSiteCart';
import { cn } from '@/lib/utils';
import { StockImageLabel } from '../../../components/StockImageLabel';
import { RESERVATION_PATH } from '../../siteParts';
import { telHref } from '../../siteTheme';
import { EditableBlock } from '../../siteEdit';
import { useSiteEdit } from '../../siteEditContext';
import { drawingFor, scButton, scTitle, scallopPath, todayLine, type DishDrawing } from './sicakUi';

// Sıcak'ın küçük parçaları: dalgalı bölüm ayracı, dantel kenarlı tabak (fotoğraflı ya da çizimli), buğu işareti, bölüm
// başlığı, "Bugün açığız" çipi ve sayfa sonundaki "Sofranız hazır" bandı. Bütün renkler --site-* değişkenlerinden.

const SCALLOP = scallopPath(30, 47);
const SCALLOP_SMALL = scallopPath(20, 46);

/**
 * Dalgalı ayraç: üstteki bölümün renginden alttakinin rengine yumuşak bir dalgayla geçer. `flip`: dalganın tepeleri
 * ters (art arda iki ayraç aynı görünmesin).
 */
export function Wave({ top, bottom, flip = false, className }: { top: string; bottom: string; flip?: boolean; className?: string }) {
    return (
        <div aria-hidden="true" className={cn('relative h-[30px] w-full overflow-hidden sm:h-[46px]', className)} style={{ background: top }}>
            <svg viewBox="0 0 1440 46" preserveAspectRatio="none" className={cn('absolute inset-0 block h-full w-full', flip && '-scale-x-100')}>
                <path fill={bottom} d="M0 22C80 6 160 6 240 22S400 38 480 22 640 6 720 22 880 38 960 22 1120 6 1200 22 1360 38 1440 22V46H0Z" />
            </svg>
        </div>
    );
}

/** Buğu işareti: kâse ve üstünde üç kıvrımlı buğu çizgisi (üst menü ve alt bilgide adın yanında). */
export function SteamMark({ className, tone = 'accent' }: { className?: string; tone?: 'accent' | 'light' }) {
    const ink = tone === 'light' ? 'var(--site-on-paper)' : 'var(--site-text)';
    // Koyu zeminde vurgunun koyu zemine uygun tonu (Kömür temasında kâse kaybolmasın).
    const hue = tone === 'light' ? 'var(--site-accent-on-dark)' : 'var(--site-accent)';
    return (
        <svg aria-hidden="true" viewBox="0 0 40 40" className={cn('shrink-0', className)} fill="none" strokeLinecap="round">
            <g stroke={hue} strokeWidth="2.4" className="rb-sc-steam">
                <path d="M14 15c-2-2.5 2-4.5 0-7" />
                <path d="M20 15c-2-2.5 2-4.5 0-7" />
                <path d="M26 15c-2-2.5 2-4.5 0-7" />
            </g>
            <path d="M6 20h28c0 8-6 13-14 13S6 28 6 20Z" fill={hue} />
            <path d="M4 20h32" stroke={ink} strokeWidth="2.4" />
        </svg>
    );
}

/** Tabağın içindeki çizgi çizim (viewBox 100): kâse, fincan, dilim, tencere; ince kalem, vurgu rengi buğu. */
function DishArt({ kind }: { kind: DishDrawing }) {
    const ink = 'var(--site-text)';
    const steam = (
        <g stroke="var(--site-accent)" strokeWidth="3" strokeLinecap="round" fill="none" className="rb-sc-steam">
            <path d="M40 34c-3-4 3-7 0-11" /><path d="M50 32c-3-4 3-7 0-11" /><path d="M60 34c-3-4 3-7 0-11" />
        </g>
    );
    switch (kind) {
        case 'bowl':
            return (
                <g strokeLinecap="round" strokeLinejoin="round">
                    {steam}
                    <path d="M24 46h52c0 15-11 24-26 24S24 61 24 46Z" fill="var(--site-mustard)" stroke={ink} strokeWidth="2.6" />
                    <path d="M42 70h16" stroke={ink} strokeWidth="2.6" />
                    <path d="M31 52c6 3 12 3 19 0s13-3 19 0" stroke="var(--site-accent)" strokeWidth="2.4" fill="none" />
                </g>
            );
        case 'cup':
            return (
                <g strokeLinecap="round" strokeLinejoin="round">
                    {steam}
                    <path d="M30 42h34v14c0 10-7 16-17 16s-17-6-17-16Z" fill="var(--site-mustard)" stroke={ink} strokeWidth="2.6" />
                    <path d="M64 47c8 0 10 4 10 7s-3 7-10 7" stroke={ink} strokeWidth="2.6" fill="none" />
                    <path d="M24 76h46" stroke={ink} strokeWidth="2.6" />
                </g>
            );
        case 'slice':
            return (
                <g strokeLinecap="round" strokeLinejoin="round">
                    <path d="M26 64 70 40v24Z" fill="var(--site-mustard)" stroke={ink} strokeWidth="2.6" />
                    <path d="M26 64 70 40l4 4-44 24Z" fill="var(--site-accent)" stroke={ink} strokeWidth="2.6" />
                    <path d="M42 64v-6M54 64v-12M64 64v-14" stroke={ink} strokeOpacity="0.35" strokeWidth="2" />
                    <circle cx="66" cy="33" r="5" fill="var(--site-accent)" stroke={ink} strokeWidth="2.2" />
                    <path d="M66 28c1-4 4-5 6-5" stroke={ink} strokeWidth="2" fill="none" />
                </g>
            );
        case 'pot':
            return (
                <g strokeLinecap="round" strokeLinejoin="round">
                    {steam}
                    <path d="M28 44h44v18c0 6-4 10-10 10H38c-6 0-10-4-10-10Z" fill="var(--site-mustard)" stroke={ink} strokeWidth="2.6" />
                    <path d="M22 50h6M72 50h6" stroke={ink} strokeWidth="3" />
                    <path d="M26 44h48" stroke={ink} strokeWidth="2.6" />
                    <path d="M46 40h8" stroke="var(--site-accent)" strokeWidth="4" />
                </g>
            );
    }
}

/**
 * Dantel kenarlı yuvarlak tabak: kart renginde tırtıklı kenar, içinde ince delik sırası; ortada fotoğraf (yuvarlak) ya
 * da ada göre çizim (`blank`: boş, içerik `children` ile). `size`: "lg" ince tırtıl ve delik sırası, "sm" kalın tırtıl
 * (küçük tabakta da okunsun).
 */
export function ScallopPlate({ image, alt = '', stock = false, drawing, name = '', size = 'lg', className, dim = false, eager = false, blank = false, children }: {
    image?: string | null; alt?: string; stock?: boolean; drawing?: DishDrawing; name?: string; size?: 'lg' | 'sm';
    /** true: tabağın içi boş (şeftali); içerik `children` ile (rakam, baş harfler, portre). */
    blank?: boolean;
    className?: string; dim?: boolean; eager?: boolean; children?: ReactNode;
}) {
    const path = size === 'sm' ? SCALLOP_SMALL : SCALLOP;
    return (
        <span className={cn('relative block aspect-square', className)}>
            <svg aria-hidden="true" viewBox="0 0 100 100" className="absolute inset-0 h-full w-full overflow-visible drop-shadow-[0_10px_14px_color-mix(in_srgb,var(--site-text)_22%,transparent)]">
                <path d={path} fill="var(--site-card)" stroke="color-mix(in srgb, var(--site-accent) 30%, var(--site-card))" strokeWidth="0.8" />
                {size === 'lg' && <circle cx="50" cy="50" r="42.5" fill="none" stroke="color-mix(in srgb, var(--site-accent) 34%, var(--site-card))" strokeWidth="1.4" strokeDasharray="0.1 3.1" strokeLinecap="round" />}
            </svg>
            <span className={cn('absolute overflow-hidden rounded-full', size === 'sm' ? 'inset-[10%]' : 'inset-[11%]', !image && 'bg-[var(--site-alt)]')}>
                {image ? (
                    <img src={image} alt={alt} loading={eager ? 'eager' : 'lazy'} className={cn('block h-full w-full object-cover', dim && 'opacity-50 grayscale')} />
                ) : blank ? null : (
                    <svg aria-hidden="true" viewBox="0 0 100 100" className={cn('block h-full w-full', dim && 'opacity-50 grayscale')}>
                        <DishArt kind={drawing ?? drawingFor(name)} />
                    </svg>
                )}
            </span>
            {image && stock && (size === 'lg' ? <StockImageLabel className="bottom-[16%] right-[18%]" /> : <span className="sr-only"> (temsili görsel)</span>)}
            {children}
        </span>
    );
}

/** Bölüm başlığı: küçük etiket, başlık, isteğe bağlı açıklama ve sağda bağlantı. */
export function ScHeading({ id, kicker, title, note, aside, center = false, className }: {
    id: string; kicker?: ReactNode; title: ReactNode; note?: ReactNode; aside?: ReactNode; center?: boolean; className?: string;
}) {
    return (
        <div className={cn('flex flex-col gap-4', center ? 'items-center text-center' : 'sm:flex-row sm:items-end sm:justify-between', className)}>
            <div className={cn('flex min-w-0 flex-col gap-2.5', center && 'items-center')}>
                {kicker && <p className="m-0 inline-flex items-center gap-2 text-[15px] font-bold text-[var(--site-accent-text)]"><SteamDot />{kicker}</p>}
                <h2 id={id} className={cn(scTitle, 'text-balance')}>{title}</h2>
                {note && <p className="m-0 max-w-[52ch] text-base leading-relaxed text-[var(--site-sub)] sm:text-[17px]">{note}</p>}
            </div>
            {aside && <div className="shrink-0">{aside}</div>}
        </div>
    );
}

/** Etiketin önündeki küçük buğu kıvrımı. */
function SteamDot() {
    return (
        <svg aria-hidden="true" viewBox="0 0 16 16" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M5 14c-2-3 2-5 0-8M11 14c-2-3 2-5 0-8" />
        </svg>
    );
}

/** "● Bugün açığız 09:00 – 23:00" çipi (gerçek saatten). `tone="dark"`: koyu bant üstünde. Saat yoksa çizilmez. */
export function TodayChip({ site, className, tone = 'light' }: { site: PublicSite; className?: string; tone?: 'light' | 'dark' }) {
    const line = todayLine(site);
    const edit = useSiteEdit();
    if (!line) return edit?.showEmpty ? <EditableBlock target="hours" label="Çalışma saatleri"><span className="text-sm font-bold">+ Çalışma saatlerini ekle</span></EditableBlock> : null;
    const dark = tone === 'dark';
    return (
        <EditableBlock target="hours" label="Çalışma saatleri" className="rounded-full">
            <p className={cn('m-0 inline-flex min-h-10 flex-wrap items-center gap-x-2 rounded-full px-4 text-[15px]',
                dark ? 'bg-[color-mix(in_srgb,var(--site-on-paper)_12%,transparent)] text-[var(--site-on-paper)]' : 'bg-[var(--site-card)] text-[var(--site-text)] shadow-[inset_0_0_0_1px_var(--site-border)]', className)}>
                <span aria-hidden="true" className={cn('h-2.5 w-2.5 shrink-0 rounded-full',
                    line.open ? 'bg-[var(--site-dot-ok)]' : line.open === false ? 'bg-[var(--site-dot-bad)]' : 'bg-[var(--site-accent)]')} />
                <span className="font-semibold">{line.label}</span>
                {line.hours && <span className="font-bold tabular-nums">{line.hours}</span>}
            </p>
        </EditableBlock>
    );
}

/**
 * Sayfa sonundaki "Sofranız hazır" bandı (şeftali, üstü dalgalı): masa ayırt, paket sipariş, ara. Alt bilginin dalgası
 * bandın altına biner. Düzenleyicide ya da hiçbiri yoksa çizilmez.
 */
export function InviteBand({ site, title = 'Sofranız hazır, sizi bekliyoruz.', from = 'var(--site-bg)' }: { site: PublicSite; title?: string; from?: string }) {
    const edit = useSiteEdit();
    const cart = useSiteCart();
    const canReserve = canReserveOnline(site);
    if (edit || (!canReserve && !cart.enabled && !site.phone)) return null;
    const note = canReserve && cart.enabled
        ? 'Masanızı ayırtın ya da sıcak sıcak kapınıza gelsin.'
        : canReserve ? 'Gününüzü ve saatinizi seçin, masanızı hazırlayalım.'
            : cart.enabled ? 'Paket siparişiniz sıcak sıcak kapınıza gelsin.'
                : 'Bir telefon uzağınızdayız.';
    return (
        <section aria-labelledby="sc-davet" className="mt-auto">
            <Wave top={from} bottom="var(--site-alt)" />
            <div className="bg-[var(--site-alt)] pb-20 pt-8 sm:pb-28 sm:pt-10">
                <div className="mx-auto flex max-w-[1180px] flex-col items-start gap-6 px-4 sm:px-8 md:flex-row md:items-center md:justify-between">
                    <div className="flex max-w-[620px] items-start gap-4">
                        <SteamMark className="mt-1 h-12 w-12 sm:h-14 sm:w-14" />
                        <div className="flex flex-col gap-2">
                            <h2 id="sc-davet" className={cn(scTitle, 'text-balance')}>{title}</h2>
                            <p className="m-0 text-[17px] leading-relaxed text-[var(--site-sub)]">{note}</p>
                        </div>
                    </div>
                    <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
                        {canReserve && <Link to={RESERVATION_PATH} className={scButton.accent}>Masa ayırt</Link>}
                        {cart.enabled && <Link to="/siparis" className={canReserve ? scButton.soft : scButton.accent}>Paket sipariş ver</Link>}
                        {!canReserve && !cart.enabled && site.phone && <a href={telHref(site.phone)} className={scButton.accent}>Ara: {site.phone}</a>}
                    </div>
                </div>
            </div>
        </section>
    );
}

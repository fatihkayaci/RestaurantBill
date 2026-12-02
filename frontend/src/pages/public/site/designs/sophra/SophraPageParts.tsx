import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { PublicSite } from '@/features/customerSite/types';
import { useOnlineOrdering } from '@/features/delivery/useOnlineOrderingAvailable';
import { cn } from '@/lib/utils';
import { StockImageLabel } from '../../../components/StockImageLabel';
import { serif, untilTime } from '../../siteParts';
import { weekSchedule } from '../../useSite';
import { EditableBlock, EmptySlot } from '../../siteEdit';
import { useSiteEdit, type SiteEditTarget } from '../../siteEditContext';
import { PinGlyph } from './SophraIcons';
import { spButton, spCard, spEyebrow, spWrap } from './sophraParts';

// Sophra alt sayfalarının (Hakkımızda, Mekân, İletişim, Rezervasyon) ortak parçaları: ana sayfa kapağının küçük kardeşi
// olan sayfa kapağı (koyu perde, altın üst satır, serif başlık ve altında altın kıvrım, dalgalı alt kenar), içeriği
// olmayan sayfanın kartı, süs harita kartı (isteyince Google Haritalar) ve koyu çalışma saatleri kartı.
// Renkler yalnız --site-* değişkenlerinden.

/** Bölümlerin dikey boşluğu (ana sayfa bölümleriyle aynı). */
export const spSectionY = 'py-14 sm:py-20';

/** Başlığın altındaki el çizimi altın kıvrım (ana sayfa kapağındaki). */
export function SpSwash({ className }: { className?: string }) {
    return (
        <svg aria-hidden="true" viewBox="0 0 220 14" preserveAspectRatio="none" className={cn('mt-2 block h-3 w-[min(200px,55%)] text-[var(--site-mustard-text)]', className)}>
            <path d="M2 10c40-7 120-10 216-4" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </svg>
    );
}

/**
 * Alt sayfa kapağı: tam genişlik fotoğraf (yoksa kapak renginde çapraz çizgili zemin), telefonda alttan, geniş ekranda
 * soldan koyulaşan perde; üst satır, h1, giriş, düğmeler ve (varsa) küçük bilgi satırı. Alt kenar ana sayfadaki gibi
 * yumuşak dalga. Düzenleyicide fotoğrafa tıklanınca sayfanın kapağı değişir; sayfanın kendi kapağı yoksa köşede "+ … seç".
 */
export function SophraPageHero({ id, eyebrow, title, lead, photo, target, label, ownPhoto, emptyHint, actions, meta }: {
    id: string; eyebrow?: ReactNode; title: ReactNode; lead?: ReactNode; photo: string; target: SiteEditTarget; label: string;
    /** Sayfanın kendi kapağı seçili mi (değilse düzenleyicide "+ … seç" görünür). */
    ownPhoto: boolean; emptyHint: string; actions?: ReactNode; meta?: ReactNode;
}) {
    const edit = useSiteEdit();
    return (
        <section aria-labelledby={id} className="relative isolate flex min-h-[400px] flex-col overflow-hidden bg-[var(--site-hero-deep)] text-[var(--site-on-paper)] sm:min-h-[440px] lg:min-h-[480px]">
            <EditableBlock target={target} label={label} chip="Fotoğrafı değiştir" className="!absolute inset-0 -z-10">
                <div className="absolute inset-0 -z-10">
                    {photo ? (
                        <img src={photo} alt="" aria-hidden="true" fetchPriority="high" className="absolute inset-0 h-full w-full object-cover object-[center_45%]" />
                    ) : (
                        <span className="absolute inset-0 bg-[var(--site-hero-bg)] bg-[repeating-linear-gradient(135deg,color-mix(in_srgb,var(--site-on-paper)_5%,transparent)_0_1px,transparent_1px_22px)]" />
                    )}
                    <span className="absolute inset-0 bg-[linear-gradient(to_top,var(--site-hero-deep)_12%,color-mix(in_srgb,var(--site-hero-deep)_78%,transparent)_55%,color-mix(in_srgb,var(--site-hero-deep)_45%,transparent))] lg:bg-[linear-gradient(to_right,color-mix(in_srgb,var(--site-hero-deep)_94%,transparent)_0%,color-mix(in_srgb,var(--site-hero-deep)_66%,transparent)_45%,color-mix(in_srgb,var(--site-hero-deep)_15%,transparent)_80%)]" />
                    {photo.includes('/shared/stock/') && <StockImageLabel className="bottom-auto right-4 top-4" />}
                </div>
            </EditableBlock>
            {edit && !ownPhoto && (
                <span className="pointer-events-none absolute right-4 top-4 z-[1] whitespace-nowrap rounded-full border border-dashed border-[var(--site-paper-line-strong)] bg-[var(--site-paper)] px-4 py-2 text-[14px] font-semibold">
                    {emptyHint}
                </span>
            )}
            <div className={cn(spWrap, 'relative flex flex-1 flex-col justify-end pb-[72px] pt-12 sm:pb-24 sm:pt-16 lg:justify-center lg:pb-28',
                edit && 'pointer-events-none [&_[data-edit-external]]:pointer-events-auto [&_[data-edit-target]]:pointer-events-auto [&_[data-edit-text]]:pointer-events-auto')}>
                <div className="flex max-w-[680px] flex-col items-start gap-5">
                    {eyebrow && <p className="m-0 text-[13px] font-bold uppercase tracking-[0.2em] text-[var(--site-mustard-text)]">{eyebrow}</p>}
                    <h1 id={id} className={cn(serif, 'm-0 text-balance break-words text-[42px] leading-[1.04] sm:text-[54px] lg:text-[clamp(54px,5vw,70px)]')}>
                        {title}
                        <SpSwash />
                    </h1>
                    {lead}
                    {actions && <div className="mt-1 flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:flex-wrap">{actions}</div>}
                    {meta && <div className="mt-1 flex flex-wrap items-center gap-x-5 gap-y-3 text-[15px]">{meta}</div>}
                </div>
            </div>
            <svg aria-hidden="true" viewBox="0 0 1440 90" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 -bottom-px h-[40px] w-full sm:h-[64px]">
                <path d="M0 58C200 90 420 92 700 66S1180 8 1440 30V90H0Z" fill="var(--site-bg)" />
            </svg>
        </section>
    );
}

/** Kapak giriş cümlesinin sınıfı. */
export const spHeroLead = 'm-0 max-w-[52ch] text-[17px] leading-relaxed text-[var(--site-on-paper-sub)] sm:text-[18px]';

/** Kapaktaki açık/kapalı satırı (gerçek veriden): nokta, "Şu an açık", bugünün saati. */
export function SpOpenStatus({ site }: { site: PublicSite }) {
    const today = weekSchedule(site)?.find(r => r.isToday) ?? null;
    if (site.isOpenNow === null && !today) return null;
    return (
        <span className="inline-flex items-center gap-2">
            {site.isOpenNow !== null && (
                <>
                    <span aria-hidden="true" className={cn('h-2.5 w-2.5 rounded-full', site.isOpenNow ? 'bg-[var(--site-dot-ok)]' : 'bg-[var(--site-dot-bad)]')} />
                    <span className="font-bold">{site.isOpenNow ? 'Şu an açık' : 'Şu an kapalı'}</span>
                </>
            )}
            {today && <span className="tabular-nums text-[var(--site-on-paper-sub)]">{today.isOpen ? `Bugün ${today.text}` : 'Bugün kapalı'}</span>}
        </span>
    );
}

/** İçeriği girilmemiş sayfa ya da kapalı özellik: kart içinde kısa yazı, (varsa) ek satır ve Ana sayfa / Menü düğmeleri. */
export function SophraEmpty({ label, text, children }: { label: string; text: string; children?: ReactNode }) {
    return (
        <div className={cn(spWrap, spSectionY)}>
            <div className={cn(spCard, 'mx-auto flex max-w-[760px] flex-col items-center gap-5 px-6 py-12 text-center sm:px-12 sm:py-16')}>
                <p className={spEyebrow}>{label}</p>
                <p className={cn(serif, 'm-0 text-balance text-[32px] leading-[1.1] sm:text-[42px]')}>{text}</p>
                {children}
                <div className="flex flex-col gap-3 pt-2 sm:flex-row">
                    <Link to="/" className={spButton.outline}>Ana sayfa</Link>
                    <Link to="/menu" className={spButton.accent}>Menüyü gör</Link>
                </div>
            </div>
        </div>
    );
}

/**
 * Süs harita kartı (ana sayfanın iletişim bölümündeki): ince ızgara, iki yol, vurgu renginde iğne ve adres etiketi.
 * "Haritayı göster" ile gerçek Google haritası yüklenir (önceden yüklenmez). Düzenleyicide düğme yok.
 */
export function SophraMap({ address, label, className }: { address: string; label: string; className?: string }) {
    const edit = useSiteEdit();
    const [on, setOn] = useState(false);
    return (
        <div className={cn('relative min-h-[300px] overflow-hidden rounded-[24px] border border-[var(--site-border)] bg-[var(--site-alt)]', className)}>
            {on ? (
                <iframe title={`Harita: ${address}`} src={`https://www.google.com/maps?q=${encodeURIComponent(address)}&output=embed`}
                    loading="lazy" referrerPolicy="no-referrer-when-downgrade" className="absolute inset-0 h-full w-full border-0" />
            ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[linear-gradient(var(--site-line)_1px,transparent_1px),linear-gradient(90deg,var(--site-line)_1px,transparent_1px)] bg-[length:28px_28px] p-6 text-center">
                    <span aria-hidden="true" className="absolute left-[-10%] right-[-10%] top-[58%] h-3 -rotate-[8deg] bg-[var(--site-card)]" />
                    <span aria-hidden="true" className="absolute bottom-[-10%] left-[62%] top-[-10%] w-2.5 rotate-[12deg] bg-[var(--site-card)]" />
                    <span aria-hidden="true" className="relative flex h-14 w-14 items-center justify-center rounded-full bg-[var(--site-accent)] text-[var(--site-on-accent)] shadow-[0_0_0_10px_color-mix(in_srgb,var(--site-accent)_18%,transparent)]"><PinGlyph className="h-6 w-6" /></span>
                    <span className="relative max-w-[32ch] rounded-xl bg-[var(--site-card)] px-3 py-1.5 text-[15px] font-semibold">{label}</span>
                    {!edit && (
                        <>
                            <button type="button" onClick={() => setOn(true)} className={cn(spButton.outline, 'relative bg-[var(--site-card)]')}>Haritayı göster</button>
                            <span className="relative text-[12px] text-[var(--site-muted)]">Harita Google Haritalar’dan yüklenir.</span>
                        </>
                    )}
                </div>
            )}
        </div>
    );
}

function timeOfDay(iso: string): string {
    return new Date(iso).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
}

/**
 * Koyu çalışma saatleri kartı (ana sayfadaki Google puanı kartının dilinde): gün gün (bugün altınla işaretli), açık/kapalı,
 * saat notu ve online sipariş açıksa son sipariş saati. Saat yoksa düzenleyicide boş yer tutucu.
 */
export function SophraHoursCard({ site, id, className }: { site: PublicSite; id: string; className?: string }) {
    const edit = useSiteEdit();
    const ordering = useOnlineOrdering();
    const rows = weekSchedule(site);
    if (!rows) return <EmptySlot target="hours" title="+ Çalışma saatlerini ekle" />;
    const lastOrder = ordering?.state === 'open' && ordering.lastOrderAt ? timeOfDay(ordering.lastOrderAt) : null;
    return (
        <EditableBlock target="hours" label="Çalışma saatleri" className="rounded-[24px]">
            <section aria-labelledby={id} className={cn('flex flex-col gap-4 rounded-[24px] bg-[var(--site-paper)] p-6 text-[var(--site-on-paper)] sm:p-8', className)}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 id={id} className={cn(serif, 'm-0 text-[28px] leading-none sm:text-[32px]')}>Çalışma saatleri</h2>
                    {site.isOpenNow !== null && (
                        <span className="inline-flex shrink-0 items-center gap-2 rounded-full border border-[var(--site-paper-line-strong)] px-3 py-1 text-[13px] font-bold">
                            <span aria-hidden="true" className={cn('h-2 w-2 rounded-full', site.isOpenNow ? 'bg-[var(--site-dot-ok)]' : 'bg-[var(--site-dot-bad)]')} />
                            {site.isOpenNow ? 'Şu an açık' : 'Şu an kapalı'}
                        </span>
                    )}
                </div>
                <dl className="m-0 flex flex-col">
                    {rows.map(r => (
                        <div key={r.day} className={cn('-mx-3 flex justify-between gap-4 rounded-[12px] px-3 py-2 text-[15px]',
                            r.isToday ? 'bg-[color-mix(in_srgb,var(--site-on-paper)_9%,transparent)] font-bold' : 'text-[var(--site-on-paper-sub)]')}>
                            <dt>{r.label}{r.isToday && <span className="text-[var(--site-mustard-text)]"> · bugün</span>}</dt>
                            <dd className="m-0 tabular-nums">{r.text}</dd>
                        </div>
                    ))}
                </dl>
                {site.site.hoursNote && <p className="m-0 text-[14px] leading-relaxed text-[var(--site-on-paper-sub)]">{site.site.hoursNote}</p>}
                {lastOrder && !edit && (
                    <div className="flex justify-between gap-4 border-t border-dashed border-[var(--site-paper-line-strong)] pt-3 text-[14px]">
                        <span className="text-[var(--site-on-paper-sub)]">Paket sipariş</span>
                        <span className="font-bold">{untilTime(lastOrder)}</span>
                    </div>
                )}
            </section>
        </EditableBlock>
    );
}

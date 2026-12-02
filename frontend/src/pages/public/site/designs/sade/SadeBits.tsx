import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { canReserveOnline, type PublicSite } from '@/features/customerSite/types';
import { cn } from '@/lib/utils';
import { StockImageLabel } from '../../../components/StockImageLabel';
import { RESERVATION_PATH } from '../../siteParts';
import { telHref } from '../../siteTheme';
import { EditableBlock, EmptySlot } from '../../siteEdit';
import { useSiteEdit } from '../../siteEditContext';
import { sdButton, sdColumn, sdKicker, sdTitle, sdWrap } from './sadeParts';

// Sade'nin küçük parçaları: sayfa başlığı (dergi açılışı), büyük fotoğraf + alt yazı, bölüm başlığı, kapanış daveti.

/**
 * Sayfanın açılışı: küçük etiket, dev ince başlık, italik spot; altında (varsa) sayfa genişliğinde tek büyük fotoğraf.
 * Fotoğraf yoksa yer tutulmaz (sayfa yazıyla açılır); düzenleyicide boş yer tutucu.
 */
export function SadeOpening({ id, kicker, title, dek, image, target, label, caption, children }: {
    id: string; kicker?: ReactNode; title: ReactNode; dek?: ReactNode; image?: string; target?: string; label?: string;
    caption?: ReactNode; children?: ReactNode;
}) {
    return (
        <section aria-labelledby={id} className="pb-4">
            <div className={cn(sdWrap, 'flex flex-col gap-6 pb-12 pt-14 sm:pb-16 sm:pt-24')}>
                {kicker && <div className={sdKicker}>{kicker}</div>}
                {title}
                {dek}
                {children}
            </div>
            {target && <SadePhoto image={image} target={target} label={label ?? 'Fotoğraf'} caption={caption} />}
        </section>
    );
}

/** Sayfa genişliğinde büyük fotoğraf ve altında ince alt yazı. Fotoğraf yoksa (düzenleyici dışında) hiç çizilmez. */
export function SadePhoto({ image, target, label, caption, ratio = 'aspect-[4/3] sm:aspect-[16/9]', className }: {
    image?: string; target: string; label: string; caption?: ReactNode; ratio?: string; className?: string;
}) {
    const edit = useSiteEdit();
    if (!image && !edit?.showEmpty) return null;
    return (
        <figure className={cn(sdWrap, 'my-0', className)}>
            {image ? (
                <EditableBlock target={target} label={label} chip="Fotoğrafı değiştir">
                    <div className="relative">
                        <img src={image} alt="" className={cn('block w-full bg-[var(--site-placeholder)] object-cover', ratio)} />
                        {image.includes('/shared/stock/') && <StockImageLabel className="bottom-3 right-3" />}
                    </div>
                </EditableBlock>
            ) : (
                <EmptySlot target={target} title={`+ ${label} ekle`} className={cn('rounded-none', ratio)} />
            )}
            {caption && <figcaption className="mt-3 border-b border-[var(--site-border)] pb-3 text-[13px] text-[var(--site-muted)]">{caption}</figcaption>}
        </figure>
    );
}

/** Bölüm başlığı: üstte kıl çizgi, küçük etiket, ince serif başlık, isteğe bağlı italik not. Sola dayalı. */
export function SadeHeading({ id, kicker, title, note, className }: { id: string; kicker?: ReactNode; title: ReactNode; note?: ReactNode; className?: string }) {
    return (
        <div className={cn('flex flex-col gap-3 border-t border-[var(--site-border-strong)] pt-6', className)}>
            {kicker && <p className={sdKicker}>{kicker}</p>}
            <h2 id={id} className={sdTitle}>{title}</h2>
            {note && <div className="m-0 max-w-[52ch] font-[family-name:var(--site-serif)] text-[19px] italic leading-snug text-[var(--site-sub)]">{note}</div>}
        </div>
    );
}

/**
 * Kapanış daveti: dar sütunda büyük italik cümle ve iki sakin düğme (rezervasyon açıksa "Masa ayırt", telefon varsa
 * "Ara"). İkisi de yoksa ya da düzenleyicide çizilmez.
 */
export function SadeInvite({ site, title = 'Sofranız hazır olsun.' }: { site: PublicSite; title?: string }) {
    const edit = useSiteEdit();
    const canReserve = canReserveOnline(site);
    if (edit || (!canReserve && !site.phone)) return null;
    return (
        <section aria-labelledby="sd-davet" className="border-t border-[var(--site-border-mid)] py-20 sm:py-28">
            <div className={cn(sdColumn, 'flex flex-col items-start gap-6')}>
                <p className={sdKicker}>{canReserve ? 'Rezervasyon' : 'Telefonla'}</p>
                <h2 id="sd-davet" className="m-0 font-[family-name:var(--site-serif)] text-[40px] font-normal italic leading-[1.05] sm:text-[56px]">{title}</h2>
                <p className="m-0 max-w-[46ch] text-[17px] leading-relaxed text-[var(--site-sub)]">
                    {canReserve ? 'Gününüzü, saatinizi ve kaç kişi olacağınızı seçin; onaylanınca masanız sizi bekler.' : 'Masa ayırtmak için arayın; size uygun saati birlikte bulalım.'}
                </p>
                <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
                    {canReserve && <Link to={RESERVATION_PATH} className={sdButton.ink}>Masa ayırt</Link>}
                    {site.phone && <a href={telHref(site.phone)} className={canReserve ? sdButton.line : sdButton.ink}>Ara: {site.phone}</a>}
                </div>
            </div>
        </section>
    );
}

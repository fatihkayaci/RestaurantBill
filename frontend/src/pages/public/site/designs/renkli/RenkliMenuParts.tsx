import type { CSSProperties, ReactNode } from 'react';
import { Minus, Plus } from 'lucide-react';
import { RbClock } from '@/components/icons';
import { cn } from '@/lib/utils';
import { ImageSlot } from '../../SiteChrome';
import { formatSitePrice } from '../../siteTheme';
import { serif } from '../../siteParts';
import { burstClip, rkRoundSm, rkTone, toneFor, type RkTone } from './renkliParts';
import './renkli.css';

// Ortak menünün (DeliveryMenu, variant "renkli") ve ana sayfadaki "Bugün menüde" bloğunun Renkli parçaları:
// - Bölüm başlığı: renkli afiş şeridi (rengi kategorinin adına göre sabit), dev ad, yanında "8 çeşit" patlama rozeti.
// - Ürün: krem kart, solda kare fotoğraf (yoksa kategori renginde baş harf bloğu), sağ üstte delikli FİYAT ETİKETİ
//   (hardal, hafif eğik), altında açıklama, süre, "Ustanın seçimi" etiketi ve sağ altta + / − adet.
// Site Menü sayfası, masa QR menüsü ve paket sipariş menüsü aynı parçaları kullanabilir (bağlama: README / rapor).

const HEADER_TONES: RkTone[] = ['cover', 'menu', 'mustard', 'paper', 'accent'];
const LETTER_TONES: RkTone[] = ['mustard', 'menu', 'cover', 'accent'];

/** Bölüm başlığı: renkli afiş şeridi. */
export function RenkliCategoryHeader({ id, name, total, note, level = 'h2' }: { id: string; name: string; total: number; note?: ReactNode; level?: 'h2' | 'h3' }) {
    const Heading = level;
    const tone = toneFor(name, HEADER_TONES);
    return (
        <div className={cn('rk-on-color relative flex items-center justify-between gap-4 overflow-hidden px-5 py-4 sm:px-7 sm:py-5', rkRoundSm, rkTone[tone])}>
            <span aria-hidden="true" className="rk-rays pointer-events-none absolute inset-0" />
            <div className="relative min-w-0">
                <Heading id={id} className={cn(serif, 'm-0 break-words text-[30px] leading-[0.92] tracking-[-0.03em] sm:text-[40px]')}>{name}</Heading>
                {note && <p className="m-0 mt-1.5 text-sm font-semibold opacity-90">{note}</p>}
            </div>
            <span className={cn('rk-sticker relative inline-flex h-[62px] w-[62px] shrink-0 flex-col items-center justify-center text-center leading-none sm:h-[72px] sm:w-[72px]', rkTone[tone === 'mustard' || tone === 'accent' ? 'paper' : 'mustard'])}
                style={{ clipPath: burstClip(12, 0.82), '--rk-tilt': '10deg' } as CSSProperties}>
                <span className={cn(serif, 'text-[22px] tabular-nums sm:text-[26px]')}>{total}</span>
                <span className="text-[10px] font-extrabold uppercase tracking-[0.06em]">çeşit</span>
            </span>
        </div>
    );
}

export interface RenkliItem {
    id: string;
    name: string;
    price: number;
    imageUrl: string;
    isStockImage: boolean;
    description?: string;
    soldOut: boolean;
    featured: boolean;
    prepMinutes?: number | null;
    quantity: number;
    /** true: ekleme düğmesi yok (sipariş kapalı ya da ürün paket menüsünde yok). */
    readOnly: boolean;
    onAdd: () => void;
    onRemove: () => void;
}

/** Ürün kartları: telefonda tek sütun, genişte iki (kapsayıcı genişse üç) sütun. */
export function RenkliItems({ items, restaurant, className }: { items: RenkliItem[]; restaurant: string; className?: string }) {
    return (
        <div className={cn('@container', className)}>
            <ul className="m-0 grid list-none gap-3 p-0 @2xl:grid-cols-2 @6xl:grid-cols-3">
                {items.map(item => <li key={item.id} className="min-w-0"><RenkliItemCard item={item} restaurant={restaurant} /></li>)}
            </ul>
        </div>
    );
}

export function RenkliItemCard({ item, restaurant }: { item: RenkliItem; restaurant: string }) {
    const { name, soldOut, quantity, readOnly } = item;
    const inCart = quantity > 0;
    const description = item.description?.trim();
    const prep = item.prepMinutes && item.prepMinutes > 0 ? item.prepMinutes : null;
    const letterTone = toneFor(name, LETTER_TONES);
    return (
        <article className={cn('relative flex h-full gap-3.5 bg-[var(--site-card)] p-3 text-[var(--site-text)] transition-shadow sm:gap-4', rkRoundSm,
            inCart && 'shadow-[inset_0_0_0_3px_var(--site-accent)]')}>
            <div className="w-[88px] shrink-0 sm:w-[104px]">
                {item.imageUrl ? (
                    <>
                        <ImageSlot src={item.imageUrl} alt={name} restaurant={restaurant} logoTextClassName="text-[min(11px,13cqw)]"
                            className={cn('aspect-square h-auto w-full rounded-[16px] object-cover', soldOut && 'opacity-50 grayscale')} />
                        {item.isStockImage && <span className="sr-only"> (temsili görsel)</span>}
                    </>
                ) : (
                    <span aria-hidden="true" className={cn(serif, 'flex aspect-square w-full items-center justify-center rounded-[16px] text-[44px] leading-none sm:text-[52px]', rkTone[letterTone], soldOut && 'opacity-50')}>
                        {name.trim().charAt(0).toLocaleUpperCase('tr-TR')}
                    </span>
                )}
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="flex items-start justify-between gap-2">
                    <h3 className={cn(serif, 'm-0 min-w-0 break-words pt-0.5 text-[19px] leading-[1.1] tracking-[-0.02em] sm:text-[21px]', soldOut && 'text-[var(--site-sub)]')}>{name}</h3>
                    <span className={cn('rk-sticker rk-hole inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full py-1 pl-2 pr-3 text-[15px] font-extrabold tabular-nums',
                        soldOut ? 'bg-[var(--site-alt)] text-[var(--site-sub)] line-through decoration-1' : 'bg-[var(--site-mustard)] text-[var(--site-text)]')}
                        style={{ '--rk-tilt': '4deg' } as CSSProperties}>
                        {formatSitePrice(item.price)}
                    </span>
                </div>
                {description && <p className="m-0 line-clamp-2 text-sm leading-snug text-[var(--site-sub)]">{description}</p>}
                <div className="mt-auto flex min-h-11 items-end justify-between gap-2 pt-1">
                    <span className="flex min-w-0 flex-wrap items-center gap-1.5 text-[12px] font-extrabold">
                        {soldOut && <span className="rounded-full bg-[var(--site-alt)] px-2 py-0.5 text-[var(--site-sub)]">Bugünlük bitti</span>}
                        {!soldOut && item.featured && <span className="rounded-full bg-[var(--site-paper)] px-2 py-0.5 text-[var(--site-on-paper)]">Ustanın seçimi</span>}
                        {!soldOut && prep && (
                            <span className="inline-flex items-center gap-1 font-semibold text-[var(--site-sub)]"><RbClock className="h-3.5 w-3.5" aria-hidden="true" />~{prep} dk<span className="sr-only"> hazırlanma süresi</span></span>
                        )}
                    </span>
                    {soldOut && !inCart ? null : readOnly && !inCart ? null : inCart ? (
                        <span className="flex shrink-0 items-center rounded-full bg-[var(--site-accent)] text-[var(--site-on-accent)]">
                            <button type="button" onClick={item.onRemove} aria-label={`${name} bir azalt`} className="flex h-11 w-10 items-center justify-center rounded-full">
                                <Minus className="h-4 w-4" strokeWidth={2.6} aria-hidden="true" />
                            </button>
                            <span className="min-w-5 text-center text-[15px] font-extrabold tabular-nums" aria-live="polite">{quantity}</span>
                            <button type="button" onClick={item.onAdd} disabled={soldOut || readOnly} aria-label={`${name} bir artır`} className="flex h-11 w-10 items-center justify-center rounded-full disabled:opacity-40">
                                <Plus className="h-4 w-4" strokeWidth={2.6} aria-hidden="true" />
                            </button>
                        </span>
                    ) : (
                        <button type="button" onClick={item.onAdd} aria-label={`${name} sepete ekle`}
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--site-accent)] text-[var(--site-on-accent)] transition-[transform,filter] hover:brightness-105 active:scale-95 motion-reduce:transition-none">
                            <Plus className="h-5 w-5" strokeWidth={2.8} aria-hidden="true" />
                        </button>
                    )}
                </div>
            </div>
        </article>
    );
}

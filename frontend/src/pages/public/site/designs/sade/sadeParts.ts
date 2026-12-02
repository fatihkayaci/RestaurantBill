import { cn } from '@/lib/utils';
import { serif } from '../../siteParts';

// "Sade" düzeninin ortak sınıfları. Dil: bir yemek dergisinin sayfası. Tek sütun ağırlıklı akış, bol boşluk, ince
// serif başlıklar (tasarımın yazısı Instrument Serif, tek ağırlık), küçük büyük harfli etiketler, kıl çizgiler. Kutu,
// gölge, renkli bant yok; vurgu rengi yalnız ince ayrıntıda (etiket, numara, alt çizgi). Bütün renkler --site-*
// değişkenlerinden (her tema ve özel vurgu rengiyle çalışsın).

/** Sayfa genişliği (başlık, fotoğraf, künye satırı). */
export const sdWrap = 'mx-auto w-full max-w-[1120px] px-5 sm:px-10';
/** Okuma sütunu: dergi metni genişliği. */
export const sdColumn = 'mx-auto w-full max-w-[680px] px-5 sm:px-10';
/** Bölümler arası dikey boşluk. */
export const sdSection = 'py-20 sm:py-28';

/** Dev başlık (sayfanın adı, restoranın adı): ince serif, sıkı satır. */
export const sdDisplay = cn(serif, 'm-0 break-words font-normal [line-height:0.95] tracking-[-0.02em]');
/** Bölüm başlığı. */
export const sdTitle = cn(serif, 'm-0 break-words text-[38px] font-normal leading-[1.02] sm:text-[52px]');
/** Spot (başlığın altındaki giriş cümlesi): italik serif. */
export const sdDek = cn(serif, 'm-0 font-normal italic [line-height:1.3] text-[var(--site-sub)]');
/** Küçük büyük harfli etiket (dergideki bölüm adı). */
export const sdKicker = 'm-0 text-[12px] font-semibold uppercase tracking-[0.24em] text-[var(--site-accent-text)]';
/** Etiketin soluk hâli (künye satırı başlıkları). */
export const sdLabel = 'm-0 text-[12px] font-semibold uppercase tracking-[0.2em] text-[var(--site-muted)]';
/** Gövde metni. */
export const sdBody = 'm-0 text-[17px] [line-height:1.8] text-[var(--site-sub)]';
/** Kıl çizgi. */
export const sdRule = 'border-0 border-t border-[var(--site-border-mid)]';

const buttonBase = 'inline-flex min-h-[52px] items-center justify-center gap-2 whitespace-nowrap px-7 text-[15px] font-semibold no-underline transition-[background-color,color,border-color,opacity] duration-200';
export const sdButton = {
    /** Mürekkep rengi dolu düğme (köşeli, sakin). */
    ink: cn(buttonBase, 'rounded-[2px] bg-[var(--site-text)] text-[var(--site-bg)] hover:opacity-85'),
    /** Vurgu renginde dolu düğme. */
    accent: cn(buttonBase, 'rounded-[2px] bg-[var(--site-accent)] text-[var(--site-on-accent)] hover:opacity-90'),
    /** İnce çizgili düğme. */
    line: cn(buttonBase, 'rounded-[2px] border border-[var(--site-border-strong)] text-[var(--site-text)] hover:border-[var(--site-text)]'),
};

/** Yazı bağlantısı: alt çizgili, okla. */
export const sdLink = 'group inline-flex min-h-11 items-center gap-2 text-[15px] font-semibold text-[var(--site-text)] underline decoration-[var(--site-accent-line)] decoration-1 underline-offset-[7px] transition-[text-decoration-color] hover:decoration-[var(--site-text)]';

/** Romen rakamı (bölüm numarası: I, II, III …). */
export function roman(n: number): string {
    const table: [number, string][] = [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
    let out = '';
    let rest = Math.max(1, Math.min(39, n));
    for (const [v, s] of table) while (rest >= v) { out += s; rest -= v; }
    return out;
}

/** Kategori şeridinin sekmesi: altı ince çizgili yazı. */
export function sadeTabClass(selected: boolean): string {
    return cn('flex h-11 shrink-0 items-center border-b px-1 text-[15px] no-underline transition-colors',
        selected ? 'border-[var(--site-text)] font-semibold text-[var(--site-text)]' : 'border-transparent text-[var(--site-sub)] hover:text-[var(--site-text)]');
}

/** "?tarih=2026-11-14&saat=19:00&kisi=2" → rezervasyon akışının başlangıç seçimi. */
export function reservationChoice(params: URLSearchParams): { date: string; time: string; partySize: number } | undefined {
    const date = params.get('tarih');
    const time = params.get('saat');
    const partySize = Number(params.get('kisi'));
    return date && /^\d{4}-\d{2}-\d{2}$/.test(date) && time && /^\d{2}:\d{2}$/.test(time) && partySize > 0
        ? { date, time, partySize } : undefined;
}

/** "14:30" biçiminde saat (ISO'dan). */
export function timeOfDay(iso: string): string {
    return new Date(iso).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
}

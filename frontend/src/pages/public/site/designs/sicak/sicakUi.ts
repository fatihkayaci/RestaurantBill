import type { CSSProperties } from 'react';
import type { PublicProduct, PublicSite } from '@/features/customerSite/types';
import { cn } from '@/lib/utils';
import { serif } from '../../siteParts';
import { weekSchedule } from '../../useSite';

// "Sıcak" düzeninin ortak sınıfları ve yardımcıları. Dil: ev yemeği / mahalle kafesi. Şeftali ve krem bantlar birbirine
// DALGALI ayraçlarla geçer; fotoğraflar DANTEL kenarlı (tırtıklı) yuvarlak tabakta; köşeler yumuşak, dil samimi
// ("Bugün ocakta", "Afiyet olsun"). Bütün renkler --site-* değişkenlerinden (tema ve özel vurgu her birleşimde çalışsın).
// Bahçe Kahvaltısı'ndan farkı: orada yukarıdan bakılmış sofra, kareli örtü, yaprak ve güneş; burada buğusu tüten tek
// büyük tabak, dantel kenar, dalga ve koyu "ocak" bantları.

/** İçerik genişliği. */
export const scWrap = 'mx-auto w-full max-w-[1180px] px-4 sm:px-8';
/** Okuma genişliği. */
export const scNarrow = 'mx-auto w-full max-w-[740px] px-4 sm:px-8';

/** Büyük başlık (tasarımın başlık yazı tipi). */
export const scDisplay = cn(serif, 'm-0 break-words [line-height:0.98] tracking-[-0.025em]');
/** Bölüm başlığı. */
export const scTitle = cn(serif, 'm-0 break-words [line-height:1.05] text-[32px] tracking-[-0.02em] sm:text-[42px] md:text-[48px]');

/** Bölüm başlığının üstündeki küçük, samimi etiket ("Bugün ocakta"). */
export const scKicker = 'm-0 inline-flex items-center gap-2 text-[15px] font-bold text-[var(--site-accent-text)]';

const buttonBase = 'inline-flex min-h-[52px] items-center justify-center gap-2 whitespace-nowrap rounded-[18px] px-6 text-[15px] font-bold no-underline transition-[transform,filter,background-color,border-color,color] duration-200 active:scale-[0.98] motion-reduce:transition-none';
export const scButton = {
    /** Vurgu rengi dolu düğme. */
    accent: cn(buttonBase, 'bg-[var(--site-accent)] text-[var(--site-on-accent)] shadow-[0_6px_0_-2px_color-mix(in_srgb,var(--site-accent)_45%,var(--site-text))] hover:brightness-105'),
    /** Krem, ince çizgili düğme. */
    soft: cn(buttonBase, 'border-2 border-[var(--site-text)] bg-transparent text-[var(--site-text)] hover:bg-[var(--site-text)] hover:text-[var(--site-bg)]'),
    /** Koyu bant üstünde açık düğme. */
    onDark: cn(buttonBase, 'border-2 border-[var(--site-on-paper)] bg-transparent text-[var(--site-on-paper)] hover:bg-[var(--site-on-paper)] hover:text-[var(--site-paper)]'),
};

/** Vurgu renginde metin bağlantısı (altı dalgalı çizgi). */
export const scLink = 'inline-flex min-h-11 items-center gap-1.5 text-[15px] font-bold text-[var(--site-accent-text)] underline decoration-wavy decoration-[1.5px] underline-offset-[6px] transition-colors hover:text-[var(--site-text)]';

/** Koyu bant ("ocak") sınıfı: açık yazı, vurgu yazısı koyu zemine uygun ton. */
export const scDark = 'bg-[var(--site-paper)] text-[var(--site-on-paper)] [--site-accent-text:var(--site-accent-on-dark)]';

/**
 * Uzun adlar sığsın: boy, kapsayıcının genişliğine (`@container`, cqi) ve en uzun sözcüğün (ya da iki satıra bölünmüş
 * adın) harf sayısıyla yazı tipinin harf genişliğine göre. Kapsayıcıda `@container` sınıfı olmalı.
 */
export function nameStyle(name: string, charWidth: number, { max = 112, min = 34 } = {}): CSSProperties {
    const longest = Math.max(5, ...name.split(/\s+/).map(w => w.length), Math.ceil(name.length / 2.4));
    return { fontSize: `min(${max}px, max(${min}px, ${(94 / (longest * charWidth)).toFixed(2)}cqi))` };
}

// ── Bugün ────────────────────────────────────────────────────────────────────────────────────────

export interface TodayLine {
    /** "Bugün açığız", "Bugün kapalıyız" */
    label: string;
    /** "09:00 – 23:00"; kapalıysa null. */
    hours: string | null;
    /** Şu an açık mı (nokta rengi); bilinmiyorsa null. */
    open: boolean | null;
}

/** Bugünün satırı (gerçek saatlerden); saat girilmemişse null. */
export function todayLine(site: PublicSite): TodayLine | null {
    const today = weekSchedule(site)?.find(r => r.isToday);
    if (!today) return null;
    if (!today.isOpen) return { label: 'Bugün kapalıyız', hours: null, open: false };
    const label = site.isOpenNow === false ? 'Şu an kapalıyız' : 'Bugün açığız';
    return { label, hours: today.text, open: site.isOpenNow };
}

// ── Ocaktakiler ──────────────────────────────────────────────────────────────────────────────────

/** "Bugün ocakta": öne çıkan ürünler; yoksa fotoğraflı ilkler, o da yoksa ilk ürünler (tükenenler sona). */
export function stoveProducts(site: PublicSite, count: number): PublicProduct[] {
    const all = site.categories.flatMap(c => c.products);
    const featured = all.filter(p => p.isFeatured);
    const rest = all.filter(p => !p.isFeatured).sort((a, b) => Number(Boolean(b.imageUrl)) - Number(Boolean(a.imageUrl)));
    return [...featured, ...rest].sort((a, b) => Number(a.isOutOfStock) - Number(b.isOutOfStock)).slice(0, count);
}

// ── Çizimler ─────────────────────────────────────────────────────────────────────────────────────

export type DishDrawing = 'bowl' | 'cup' | 'slice' | 'pot';
const DRAWINGS: DishDrawing[] = ['bowl', 'cup', 'slice', 'pot'];

/** Ada göre sabit bir çizim (fotoğrafsız ürün her yerde aynı tabakla). İçecek/tatlı sözcükleri doğru çizimi seçer. */
export function drawingFor(name: string): DishDrawing {
    const n = name.toLocaleLowerCase('tr-TR');
    if (/(çay|kahve|latte|espresso|limonata|ayran|şerbet|içecek|salep|sahlep|kakao|çikolata sıcak)/.test(n)) return 'cup';
    if (/(tatlı|pasta|kek|turta|cheesecake|baklava|sütlaç|kurabiye|börek|dilim)/.test(n)) return 'slice';
    if (/(çorba|mercimek|ezogelin|kase|bowl|salata)/.test(n)) return 'bowl';
    if (/(güveç|tencere|yahni|kuru fasulye|nohut|pilav|sulu|türlü|musakka)/.test(n)) return 'pot';
    let h = 0;
    for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return DRAWINGS[h % DRAWINGS.length];
}

/**
 * Dantel kenarlı tabağın SVG yolu (viewBox 0–100): `bumps` tırtıl, dış yarıçap 50. Her tırtıl komşu iki nokta arasında
 * dışa doğru bir yay.
 */
export function scallopPath(bumps = 28, radius = 47): string {
    const pts: [number, number][] = [];
    for (let i = 0; i < bumps; i++) {
        const a = (i / bumps) * Math.PI * 2 - Math.PI / 2;
        pts.push([50 + radius * Math.cos(a), 50 + radius * Math.sin(a)]);
    }
    const chord = 2 * radius * Math.sin(Math.PI / bumps);
    const r = (chord / 2) * 1.08;
    const f = (n: number) => n.toFixed(2);
    let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
    for (let i = 1; i <= bumps; i++) {
        const [x, y] = pts[i % bumps];
        d += `A${f(r)} ${f(r)} 0 0 1 ${f(x)} ${f(y)}`;
    }
    return `${d}Z`;
}

import type { PublicSite } from '@/features/customerSite/types';
import { cn } from '@/lib/utils';
import { fullAddress, hoursText } from './useSite';

// Restoran sitesinin ortak parçaları: yazı tipleri, sınıf dizileri, hareket CSS'i ve hangi sayfanın gösterileceği
// (restoranın girmediği veri uydurulmaz). Bütün renkler temanın CSS değişkenlerinden (siteTheme.ts → siteRootStyle).

/** Başlık yazı tipi: tasarımın serif'i (`--site-serif`; Renkli: Fraunces kalın, sıkı aralık; Sade: Instrument Serif,
 *  tek ağırlık — kök stil sahte kalını kapatır). */
export const serif = 'font-[family-name:var(--site-serif,Fraunces,Georgia,serif)] font-(--site-serif-weight,700) tracking-[var(--site-serif-tracking,-0.02em)]';
/** Gövde yazı tipi: tasarımın `--site-sans`'ı (Renkli ve Sade: Manrope; Elit: Montserrat). */
export const sans = "font-[family-name:var(--site-sans,Manrope,system-ui,sans-serif)]";
/** Klavye odağı (DESIGN.md §5): açık yüzeyde koyu, koyu yüzeyde açık 2 px çizgi; dolu düğmede de görünür. */
const focusOutline = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--site-text)]';
/** Bölüm üst satırı (Tema 2): küçük, aralıklı büyük harf, vurgu yazısı renginde. */
export const eyebrow = 'text-xs font-bold uppercase tracking-[0.28em] text-[var(--site-accent-text)]';
/** Tema 2 bölüm başlığı (serif, büyük); italik parça vurgu yazısı renginde (.rb-site kuralı). */
export const sectionTitle = "font-[family-name:var(--site-serif,Fraunces,Georgia,serif)] font-(--site-serif-weight,700) tracking-[var(--site-serif-tracking,-0.02em)] m-0 text-[48px] leading-[0.95] md:text-[clamp(48px,5.4vw,80px)]";
/** Bölümlerin ortak genişliği ve kenar boşluğu (tasarım: 1320 px, 32 px; telefonda 16 px). */
export const sectionWrap = 'mx-auto w-full max-w-[1320px] px-4 sm:px-8';
export const line = 'border-[var(--site-line)]';
export const footLabel = 'text-xs font-bold uppercase tracking-[0.2em] text-[var(--site-muted)]';
/** İkincil gövde yazısı. */
export const subText = 'text-[var(--site-sub)]';
/** Üstüne gelince soldan sağa çizilen alt çizgi. */
export const underlineLink = 'bg-[linear-gradient(currentColor,currentColor)] bg-[length:0%_1px] bg-[position:0_100%] bg-no-repeat pb-0.5 transition-[background-size] duration-300 hover:bg-[length:100%_1px] focus-visible:bg-[length:100%_1px] motion-reduce:transition-none';
/** "Devamı →" bağlantıları: alt çizgili, ok üstüne gelince kayar. */
export const moreLink = `group inline-flex min-h-11 items-center gap-2 self-start text-body font-bold text-[var(--site-text)] underline-offset-4 hover:underline ${focusOutline}`;
export const moreArrow = 'inline-block transition-transform duration-300 group-hover:translate-x-1 motion-reduce:transition-none';

// ── Kart dili (SiteCards.tsx bileşenleriyle birlikte; bütün alt sayfalar ve ana sayfa kullanır) ──
/** Yuvarlak köşeli kart yüzeyi (bilgi kartları). Büyük kartlarda `siteCardLg`. */
export const siteCard = 'rounded-[22px] border border-[var(--site-border)] bg-[var(--site-card)] text-[var(--site-text)]';
/** Büyük kart yüzeyi (form, uzun içerik): daha geniş köşe. */
export const siteCardLg = 'rounded-[22px] border border-[var(--site-border)] bg-[var(--site-card)] text-[var(--site-text)] md:rounded-[28px]';
/** Koyu kart yüzeyi (sepet, rezervasyon gibi çağrılar). İçinde vurgu yazısı koyu zemine göre açılır. */
export const siteCardDark = 'rounded-[24px] bg-[var(--site-paper)] text-[var(--site-on-paper)] [--site-accent-text:var(--site-accent-on-dark)]';

/** Kart etiketi: küçük, aralıklı büyük harf. */
export const cardLabel = 'text-xs font-bold uppercase tracking-[0.16em] text-[var(--site-muted)]';
/** Kartın büyük değeri (telefon, saat, kullanıcı adı): serif. */
export const cardValue = cn(serif, 'text-[26px] leading-none md:text-[32px]');
/** Kart içindeki metin bağlantısı ("Yol tarifi al →", "Menüyü gör →"). */
export const cardLink = `inline-flex min-h-11 items-center self-start text-body font-bold text-[var(--site-text)] underline underline-offset-4 transition-colors hover:text-[var(--site-accent-text)] ${focusOutline}`;

const buttonBase = 'inline-flex h-11 items-center justify-center gap-2 self-start whitespace-nowrap rounded-full px-5 text-body font-bold no-underline transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--site-text)] focus-visible:ring-offset-2';
/** Kart düğmeleri: `outline` açık kartta ikincil, `dark` haritadaki koyu hap, `accent` vurgu renginde ana eylem, `ghost` koyu kartta ikincil. */
export const cardButton = {
    outline: cn(buttonBase, 'border border-[var(--site-border-strong)] text-[var(--site-text)] hover:border-[var(--site-text)]'),
    dark: cn(buttonBase, 'bg-[var(--site-paper)] text-[var(--site-on-paper)] hover:opacity-90'),
    accent: cn(buttonBase, 'bg-[var(--site-accent)] font-extrabold text-[var(--site-on-accent)] hover:opacity-90'),
    ghost: cn(buttonBase, 'border border-[var(--site-paper-line-strong)] text-[var(--site-on-paper)] hover:bg-white/10'),
    /** Koyu panelin ana düğmesi (açık zemin, koyu yazı). */
    light: cn(buttonBase, 'bg-[var(--site-on-paper)] font-extrabold text-[var(--site-paper)] hover:opacity-90'),
} as const;

/** Kapağın ana düğmesi (Tema 2: vurgu renginde büyük hap). */
export const heroAccentButton = `inline-flex h-14 items-center justify-center whitespace-nowrap rounded-full bg-[var(--site-accent)] px-[30px] text-body font-extrabold text-[var(--site-on-accent)] no-underline transition-opacity hover:opacity-90 ${focusOutline}`;
/** Kapağın ikincil düğmesi (ince çizgili hap). */
export const heroOutlineButton = `inline-flex h-14 items-center justify-center whitespace-nowrap rounded-full border border-[var(--site-border-strong)] px-[30px] text-body font-bold text-[var(--site-text)] no-underline transition-colors hover:border-[var(--site-text)] ${focusOutline}`;
/** Başlıktaki küçük hap (Sepet, Masa ayırt) ve yuvarlak ikon düğmesi. */
export const headerPill = `inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-[var(--site-border-mid)] px-4 text-body font-bold text-[var(--site-text)] no-underline transition-colors hover:border-[var(--site-text)] ${focusOutline}`;
export const headerAccentPill = `inline-flex h-11 items-center justify-center whitespace-nowrap rounded-full bg-[var(--site-accent)] px-5 text-body font-extrabold text-[var(--site-on-accent)] no-underline transition-opacity hover:opacity-90 ${focusOutline}`;
export const iconCircle = `flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--site-border-mid)] text-[var(--site-text)] transition-colors hover:border-[var(--site-text)] ${focusOutline}`;

// Kayan şeritler ve dönen rozet; hareket azaltma tercihinde durur.
export const MOTION_CSS = `
@keyframes rb-kay{from{transform:translateX(0)}to{transform:translateX(-50%)}}
@keyframes rb-don{from{transform:rotate(0)}to{transform:rotate(360deg)}}
.rb-kay{animation:rb-kay 34s linear infinite}
.rb-kay-yavas{animation:rb-kay 70s linear infinite}
.rb-don{animation:rb-don 18s linear infinite}
@media (prefers-reduced-motion: reduce){.rb-kay,.rb-kay-yavas,.rb-don{animation:none}}
.rb-site :is(h1,h2,h3,blockquote) .italic,.rb-site em.rb-accent{color:var(--site-accent-text);font-weight:600}
[data-site-design=elit] .rb-site :is(h1,h2,h3,blockquote) .italic,[data-site-design=elit] .rb-site em.rb-accent{color:inherit;font-weight:inherit}
`;

/** `siparis`: paket sipariş akışı (/siparis ve sipariş takibi); menü listesinde değil, başlığın "Paket sipariş" düğmesi. */
export type SitePageKey = 'home' | 'menu' | 'hakkimizda' | 'mekan' | 'iletisim' | 'rezervasyon' | 'rezervasyon-sorgula' | 'siparis' | 'bulunamadi' | 'qr-gecersiz';

export function productCount(site: PublicSite): number {
    return site.categories.reduce((sum, c) => sum + c.products.length, 0);
}

/**
 * Hakkımızda her zaman gösterilebilir: yazı yoksa "Bizi menümüzden tanıyın" (menüden tanıtım), usta bilgisi varsa
 * usta kartı, ekip varsa ekip. Yalnız hiçbir şey yoksa (yazı, usta, ekip, ürün) bağlantı gizlenir.
 */
export function hasAboutPage(site: PublicSite): boolean {
    const c = site.site;
    return Boolean(c.storyTitle || c.about || c.founderName || teamOnSite(site).length > 0 || productCount(site) > 0);
}

/** Sitede çizilen ekip üyeleri: adı olanlar (adı silinmiş, fotoğrafı korunan üye yalnız düzenleyicide görünür). */
export function teamOnSite(site: PublicSite) {
    return (site.site.teamMembers ?? []).filter(m => m.name.trim());
}

/** Mekân: fotoğraf, başlık, olanak, nasıl gelinir ya da masalı bölüm varsa; fotoğraf yoksa harita ve sözle anlatılır. */
export function hasVenuePage(site: PublicSite): boolean {
    const c = site.site;
    return Boolean(c.headline || c.tagline || c.aboutImageUrl || c.galleryImageUrls.length > 0
        || c.amenities.length > 0 || c.directionsNote || site.regions.length > 0);
}

export function hasContactPage(site: PublicSite): boolean {
    return Boolean(fullAddress(site) || site.phone || site.site.instagramUrl || site.site.whatsappPhone || hoursText(site));
}

export interface SiteNavItem {
    key: SitePageKey;
    to: string;
    label: string;
}

/** Üst ve alt menüdeki sayfalar; içeriği olmayan sayfa listede yer almaz. */
export function siteNav(site: PublicSite): SiteNavItem[] {
    return [
        { key: 'menu' as const, to: '/menu', label: 'Menü', show: true },
        { key: 'hakkimizda' as const, to: '/hakkimizda', label: 'Hakkımızda', show: hasAboutPage(site) },
        { key: 'mekan' as const, to: '/mekan', label: 'Mekân', show: hasVenuePage(site) },
        { key: 'iletisim' as const, to: '/iletisim', label: 'İletişim', show: hasContactPage(site) },
    ].filter(item => item.show).map(({ key, to, label }) => ({ key, to, label }));
}

export const RESERVATION_PATH = '/rezervasyon';

/** Ana sayfadaki hızlı seçiciden gelinirse rezervasyon sayfasının başlangıç seçimi (?tarih&saat&kisi). */
export function reservationHref(choice?: { date: string; time: string; partySize: number }): string {
    if (!choice) return RESERVATION_PATH;
    const params = new URLSearchParams({ tarih: choice.date, saat: choice.time, kisi: String(choice.partySize) });
    return `${RESERVATION_PATH}?${params.toString()}`;
}

export function instagramHandle(url: string): string {
    const handle = url.replace(/\/+$/, '').split('/').pop();
    return handle ? `@${handle}` : 'Instagram';
}

/** Sitenin olanak listesi (admin'de seçilir; backend SiteContent.AmenityKeys ile aynı sıra). */
export const SITE_AMENITIES: { key: string; label: string }[] = [
    { key: 'avlu', label: 'Avlu / bahçe' },
    { key: 'teras', label: 'Teras' },
    { key: 'otopark', label: 'Otopark' },
    { key: 'vale', label: 'Vale' },
    { key: 'cocuk', label: 'Çocuk dostu' },
    { key: 'wifi', label: 'Ücretsiz Wi-Fi' },
    { key: 'engelli', label: 'Engelli erişimi' },
    { key: 'evcil', label: 'Evcil hayvan dostu' },
    { key: 'canli-muzik', label: 'Canlı müzik' },
    { key: 'vejetaryen', label: 'Vejetaryen seçenek' },
    { key: 'kartla-odeme', label: 'Kartla ödeme' },
    { key: 'bebek-sandalyesi', label: 'Bebek sandalyesi' },
    { key: 'aile-salonu', label: 'Aile salonu' },
    { key: 'sigara-alani', label: 'Sigara içilebilir alan' },
    { key: 'ozel-gun', label: 'Grup ve özel gün organizasyonu' },
];

export function amenityLabel(key: string): string | null {
    return SITE_AMENITIES.find(a => a.key === key)?.label ?? null;
}

/**
 * "1987'den beri": Türkçe ayrılma eki sayının okunuşunun son sözcüğüne göre (yedi → 'den, dokuz → 'dan, dört → 'ten,
 * altmış → 'tan; yüz ve bin → 'den).
 */
export function sinceYear(year: number): string {
    const ones = ['', 'den', 'den', 'ten', 'ten', 'ten', 'dan', 'den', 'den', 'dan'];
    const tens = ['', 'dan', 'den', 'dan', 'tan', 'den', 'tan', 'ten', 'den', 'dan'];
    const suffix = year % 10 !== 0 ? ones[year % 10] : year % 100 !== 0 ? tens[(year % 100) / 10] : 'den';
    return `${year}'${suffix} beri`;
}

/** 4.7 → "4,7" */
export function formatRating(value: number): string {
    return value.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

/** Arama için: küçük harf, aksanlar ve Türkçe harfler sadeleşir ("Köfte" → "kofte"). */
export function foldText(text: string): string {
    return text.toLocaleLowerCase('tr-TR').replace(/ı/g, 'i').normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
}

/** Sayının okunuşuna göre yönelme eki: 38 → "e" (otuz sekiz → sekize), 30 → "a", 22 → "ye", 0 → "a". */
export function dativeSuffix(n: number): string {
    const ones = ['', 'e', 'ye', 'e', 'e', 'e', 'ya', 'ye', 'e', 'a'];
    const tens = ['a', 'a', 'ye', 'a', 'a', 'ye', 'a', 'e', 'e', 'a'];
    const v = Math.abs(Math.trunc(n)) % 100;
    if (v % 10 !== 0) return ones[v % 10];
    if (v === 0 && n !== 0) return 'e'; // yüz, bin → yüze, bine
    return tens[v / 10];
}

/**
 * "21:30'a kadar", "22:00'ye kadar", "23:15'e kadar": Türkçe yönelme eki saatin okunuşunun son sözcüğüne göre
 * (otuz → 'a, yirmi iki → 'ye, on beş → 'e).
 */
export function untilTime(hhmm: string): string {
    const [h, m] = hhmm.split(':').map(Number);
    return `${hhmm}'${dativeSuffix(m !== 0 ? m : h)} kadar`;
}

/** Ürünlerin girilmiş hazırlık sürelerinin ortalaması (dk, yuvarlanmış); hiç süre yoksa null. */
export function averagePrepMinutes(site: PublicSite): number | null {
    const preps = site.categories.flatMap(c => c.products).map(p => p.prepMinutes).filter((m): m is number => !!m);
    return preps.length ? Math.round(preps.reduce((a, b) => a + b, 0) / preps.length) : null;
}

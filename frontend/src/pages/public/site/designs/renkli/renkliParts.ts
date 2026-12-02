import type { CSSProperties } from 'react';
import { cn } from '@/lib/utils';
import { serif } from '../../siteParts';
import { resolveFont } from '../../siteTheme';

// "Renkli ve sıcak" düzeninin ortak sınıfları. Dil: mahalle lokantasının AFİŞİ. Kum zeminde kutu kutu (bento) dizilmiş
// büyük renkli bloklar, kalın Fraunces başlıklar, yapıştırılmış etiket gibi eğik rozetler, köşede güneş ışını deseni.
// Esnaf'ın kalın çizgili köşeli tabelasından (çerçeve yok, yuvarlak bloklar), Bahçe'nin yumuşak yeşilinden ve
// Meyhane'nin gecesinden ayrı: düz, cesur renk alanları ve etiketler.
// Bütün renkler --site-* değişkenlerinden (tema ve özel vurgu her birleşimde çalışsın). Desenler renkli.css'te (`rk-*`).

/** İçerik genişliği: bento ızgarası kenarlara yakın, bloklar arası dar oluk. */
export const rkWrap = 'mx-auto w-full max-w-[1380px] px-3 sm:px-5 lg:px-8';
/** Okuma genişliği. */
export const rkNarrow = 'mx-auto w-full max-w-[820px] px-3 sm:px-5';
/** Bento oluğu. */
export const rkGap = 'gap-3 sm:gap-4';
/** Blok köşesi. */
export const rkRound = 'rounded-[26px] md:rounded-[34px]';
/** Küçük blok köşesi. */
export const rkRoundSm = 'rounded-[20px] md:rounded-[24px]';

/** Afiş başlığı: kalın, çok sıkı satır. */
// Satır yüksekliği renkli.css'te (rk-poster): cn() sonradan gelen yazı boyu sınıfıyla leading-* sınıfını düşürür.
export const rkPoster = cn(serif, 'rk-poster m-0 break-words tracking-[-0.035em]');
/** Bölüm başlığı. */
export const rkTitle = cn(serif, 'm-0 break-words text-[38px] leading-[0.92] tracking-[-0.03em] sm:text-[48px] lg:text-[60px]');
/** Etiket satırı (küçük büyük harf). */
export const rkLabel = 'text-[12px] font-extrabold uppercase tracking-[0.16em]';

/** Blokların renkleri (zemin + üstündeki yazı). Kapak ve menü kutusu temadan; hardal, kiremit, mürekkep paletten. */
export type RkTone = 'cover' | 'menu' | 'mustard' | 'paper' | 'terracotta' | 'card' | 'accent' | 'story';

export const rkTone: Record<RkTone, string> = {
    cover: 'bg-[var(--site-cover-bg)] text-[var(--site-on-cover)]',
    menu: 'bg-[var(--site-menu-box)] text-[var(--site-on-menu-box)]',
    mustard: 'bg-[var(--site-mustard)] text-[var(--site-text)]',
    paper: 'bg-[var(--site-paper)] text-[var(--site-on-paper)]',
    terracotta: 'bg-[var(--site-terracotta)] text-[var(--site-on-terracotta)]',
    card: 'bg-[var(--site-card)] text-[var(--site-text)]',
    accent: 'bg-[var(--site-accent)] text-[var(--site-on-accent)]',
    story: 'bg-[var(--site-story)] text-[var(--site-on-paper)]',
};

/** Bloğun üstündeki vurgu yazısı (etiket, küçük başlık): koyu bloklarda açık hardal, açık bloklarda vurgu yazısı. */
export const rkToneAccent: Record<RkTone, string> = {
    cover: 'text-[var(--site-cover-accent)]',
    menu: 'text-[var(--site-mustard-text)]',
    mustard: 'text-[var(--site-text)]',
    paper: 'text-[var(--site-mustard-text)]',
    terracotta: 'text-[var(--site-on-terracotta-soft)]',
    card: 'text-[var(--site-accent-text)]',
    accent: 'text-[var(--site-on-accent)]',
    story: 'text-[var(--site-mustard-text)]',
};

/** Bloğun üstündeki ikincil yazı. */
export const rkToneSub: Record<RkTone, string> = {
    cover: 'text-[color-mix(in_srgb,var(--site-on-cover)_84%,transparent)]',
    menu: 'text-[var(--site-on-menu-box-sub)]',
    mustard: 'text-[var(--site-text)]',
    paper: 'text-[var(--site-on-paper-sub)]',
    terracotta: 'text-[var(--site-on-terracotta)]',
    card: 'text-[var(--site-sub)]',
    accent: 'text-[var(--site-on-accent)]',
    story: 'text-[var(--site-on-paper-sub)]',
};

/** Sırayla dönen blok renkleri (rakamlar, değerler, kategori başlıkları): yan yana iki blok aynı renk olmasın. */
export const RK_CYCLE: RkTone[] = ['mustard', 'menu', 'card', 'cover', 'paper', 'accent'];

/** Ada göre sabit renk (kategori başlığı her sayfada aynı renkte kalsın). */
export function toneFor(name: string, cycle: RkTone[] = RK_CYCLE): RkTone {
    let h = 0;
    for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return cycle[h % cycle.length];
}

const buttonBase = 'inline-flex min-h-[52px] items-center justify-center gap-2 whitespace-nowrap rounded-full px-6 text-[15px] font-extrabold no-underline transition-[filter,background-color,color,transform] duration-150 hover:-translate-y-0.5 active:translate-y-0 motion-reduce:transform-none';
export const rkButton = {
    /** Koyu blokta ana düğme: hardal. */
    pop: cn(buttonBase, 'bg-[var(--site-pop)] text-[var(--site-on-pop)] hover:brightness-105'),
    /** Açık zeminde ana düğme: vurgu rengi (özel vurgu da). */
    accent: cn(buttonBase, 'bg-[var(--site-accent)] text-[var(--site-on-accent)] hover:brightness-105'),
    /** Açık zeminde koyu düğme. */
    ink: cn(buttonBase, 'bg-[var(--site-text)] text-[var(--site-bg)] hover:brightness-125'),
    /** Herhangi bir blokta çizgili düğme (yazı rengini alır). */
    line: cn(buttonBase, 'border-2 border-current bg-transparent text-inherit hover:bg-[color-mix(in_srgb,currentColor_12%,transparent)]'),
};

/** Altı kalın çizgili metin bağlantısı (yazı rengini alır). */
export const rkLink = 'inline-flex min-h-11 items-center gap-1.5 text-[15px] font-extrabold text-inherit underline decoration-[3px] underline-offset-[6px] transition-[text-decoration-color] hover:decoration-[var(--site-accent)]';

/** Etiket (rozet) zemini: küçük, büyük harfli, yuvarlak. */
export const rkTagBase = 'inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-extrabold uppercase tracking-[0.1em]';

/** Kategori şeridinin sekmesi (ortak menü, variant "renkli"): renkli etiket; seçili olan mürekkep. */
export function renkliTabClass(selected: boolean): string {
    return cn('flex h-11 shrink-0 items-center rounded-full px-4 text-[15px] font-extrabold no-underline transition-[background-color,color,transform] duration-150',
        selected ? 'bg-[var(--site-text)] text-[var(--site-bg)]'
            : 'bg-[var(--site-card)] text-[var(--site-text)] hover:-translate-y-0.5 hover:bg-[var(--site-mustard)] motion-reduce:transform-none');
}

/** Güneş patlaması rozetinin kesiti (yıldız çokgen). */
export function burstClip(points = 14, inner = 0.84): string {
    const out: string[] = [];
    for (let i = 0; i < points * 2; i++) {
        const r = i % 2 === 0 ? 50 : 50 * inner;
        const a = (Math.PI * i) / points - Math.PI / 2;
        out.push(`${(50 + r * Math.cos(a)).toFixed(2)}% ${(50 + r * Math.sin(a)).toFixed(2)}%`);
    }
    return `polygon(${out.join(',')})`;
}

/** Afişteki dev adın boyu: kutunun genişliğine (container query, `cqi`) sığsın; uzun ad sözcük sözcük kırılır. */
export function posterFit(name: string, font: string | undefined, max = 168, min = 44): CSSProperties {
    const width = resolveFont(font, 'renkli').charWidth.bold;
    const longestWord = Math.max(3, ...name.split(/\s+/).map(w => w.length));
    const basis = name.length <= 12 ? Math.max(4, name.length) : Math.max(longestWord, Math.min(12, name.length / 2));
    return { fontSize: `min(${max}px, max(${min}px, ${(96 / (basis * width)).toFixed(2)}cqi))` };
}

/** Saat biçimi (14:30). */
export function timeOfDay(iso: string): string {
    return new Date(iso).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
}

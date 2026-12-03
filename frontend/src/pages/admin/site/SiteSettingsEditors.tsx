import { useRef, type ReactNode } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Check, ImagePlus } from 'lucide-react';
import { RbPlus, RbTrash } from '@/components/icons';
import type { PublicSite, SiteDayHours, SiteHomeSection, SiteMilestone, SiteReview, SiteValue } from '@/features/customerSite/types';
import { SortableList, SortableRow } from '@/components/dnd/SortableList';
import { Button } from '@/components/ui/button';
import { SegmentedControl } from '@/components/ui/chip';
import { NativeSelect } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { inputClass, labelClass } from '@/lib/formStyles';
import { cn } from '@/lib/utils';
import {
    ALL_SITE_FONTS_HREF, DEFAULT_DESIGN, DEFAULT_THEME, SITE_DESIGNS, SITE_DESIGN_KEYS, SITE_FONTS, SITE_FONTS_HREF, SITE_FONT_KEYS,
    designFontKey, designThemes, resolveDesign, resolveSiteColors, resolveTheme, type SiteDesignKey, type SiteFontPair,
} from '@/pages/public/site/siteTheme';
import { HOME_SECTION_INFO, homeSectionHasContent, resolveHomeSections } from '@/pages/public/site/homeSections';
import { timeOptions } from '../settings/hoursTime';

// "Restoran sitesi" ayar sayfasının düzenleyicileri: tasarım, tema, haftalık saat, mekân galerisi ve kısa liste alanları.

const smallButton = 'inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50';

export function Field({ id, label, hint, count, max, children }: { id: string; label: string; hint?: string; count?: number; max?: number; children: ReactNode }) {
    return (
        <div>
            <div className="flex items-baseline justify-between gap-2">
                <label htmlFor={id} className={labelClass}>{label}</label>
                {max !== undefined && <span className="text-xs text-muted-foreground">{count}/{max}</span>}
            </div>
            {children}
            {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
        </div>
    );
}

export function Panel({ id, title, description, children }: { id?: string; title: string; description?: string; children: ReactNode }) {
    return (
        <section id={id} className="scroll-mt-24 space-y-4 rounded-xl border border-border bg-card p-5 transition-shadow">
            <div>
                <h2 className="text-base font-semibold text-foreground">{title}</h2>
                {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
            </div>
            {children}
        </section>
    );
}

// ── Tasarım ve tema ──────────────────────────────────────────────────────────────────────────────

/**
 * Sitenin tasarımı: her kart tasarımın kendi düzeninin küçük bir maketini o anki tema ve vurgu rengiyle çizer. Varsayılan
 * tasarım "" olarak kaydedilir.
 */
export function DesignPicker({ design, theme, accent, onDesign }: {
    design: string; theme: string; accent: string; onDesign: (key: string) => void;
}) {
    const selected = resolveDesign(design);
    return (
        <div role="radiogroup" aria-label="Site tasarımı" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {/* Kartlardaki yazı örneği için iki tasarımın serif'i (tarayıcı yalnız kullanılanı indirir). */}
            <link rel="stylesheet" href={SITE_FONTS_HREF} precedence="default" />
            {SITE_DESIGN_KEYS.map(key => {
                const d = SITE_DESIGNS[key];
                const c = resolveSiteColors(accent, theme, key);
                const t = c.theme;
                const on = selected === key;
                return (
                    <button key={key} type="button" role="radio" aria-checked={on}
                        onClick={() => onDesign(key === DEFAULT_DESIGN ? '' : key)}
                        className={cn('flex flex-col gap-2.5 rounded-xl border-2 p-2.5 text-left transition-colors',
                            on ? 'border-foreground' : 'border-border hover:border-foreground/40')}>
                        {key === 'sophra' ? <SophraMock accent={c.accent} cover={t.hero} />
                            : key === 'elit' ? <EliteMock accent={c.pop} accentText={c.accentText} />
                            : key === 'sicak' ? <SicakMock accent={c.accent} onAccent={c.onAccent} accentText={c.accentText} cover={t.cover ?? t.hero} />
                            : key === 'sade' ? <SadeMock accentText={c.accentText} pop={c.pop} onPop={c.onPop} />
                            : key === 'meyhane' ? <MeyhaneMock accent={c.accent} accentText={c.accentText} cover={t.hero} />
                            : key === 'esnaf' ? <EsnafMock accentText={c.accentText} cover={t.hero} menuBox={t.menuBox} />
                            : key === 'bahce' ? <BahceMock accent={c.accent} accentText={c.accentText} cover={t.hero} />
                            : <RenkliMock accent={c.accent} onAccent={c.onAccent} cover={t.cover ?? t.hero} menuBox={t.menuBox}
                                heroAccent={c.heroAccent} mustardText={c.mustardText} />}
                        <span className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-foreground">{d.label}</span>
                            {on && <Check className="h-4 w-4 text-foreground" aria-hidden="true" />}
                        </span>
                        <span className="text-xs leading-snug text-muted-foreground">{d.description}</span>
                    </button>
                );
            })}
        </div>
    );
}

/**
 * Sophra maketi (varsayılan): koyu üst menü, tam genişlik fotoğraf hissi veren koyu kapak (başlık, altın çizgi, iki düğme),
 * dalgalı alt kenar, kapağa binen kategori kartları, dört ürün kartı ve koyu alt bilgi.
 */
function SophraMock({ accent, cover }: { accent: string; cover: string }) {
    const P = SITE_DESIGNS.sophra.palette;
    const font = SITE_FONTS[P.font];
    return (
        <span aria-hidden="true" className="flex h-[148px] flex-col overflow-hidden rounded-lg" style={{ background: P.bg }}>
            <span className="relative flex h-[78px] shrink-0 flex-col gap-1 px-2.5 pt-1.5"
                style={{ background: `linear-gradient(90deg, ${cover} 30%, ${cover}99 60%, ${P.mustard}55), ${cover}`, color: P.onPaper }}>
                <span className="flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-full border" style={{ borderColor: P.mustard }} />
                    <span className="h-1 w-8 rounded-full" style={{ background: P.onPaper }} />
                    <span className="ml-auto h-2.5 w-7 rounded-full" style={{ background: accent }} />
                </span>
                <span className="mt-1 text-[13px] leading-[0.95]" style={{ fontFamily: font.heading, letterSpacing: font.tracking }}>Ocak<br />Kadıköy</span>
                <span className="h-[2px] w-8 rounded-full" style={{ background: P.mustard }} />
                <span className="flex gap-1">
                    <span className="h-2.5 w-9 rounded-full" style={{ background: accent, boxShadow: `0 0 0 1px ${P.onPaper}33` }} />
                    <span className="h-2.5 w-9 rounded-full" style={{ background: P.onPaper }} />
                </span>
                <svg viewBox="0 0 100 10" preserveAspectRatio="none" className="absolute inset-x-0 -bottom-px h-3 w-full"><path d="M0 7C20 11 40 11 55 7S85 1 100 3V10H0Z" fill={P.bg} /></svg>
            </span>
            <span className="relative -mt-2 flex gap-1 px-2.5">
                {[0, 1, 2, 3, 4].map(i => (
                    <span key={i} className="flex h-5 flex-1 items-end justify-center rounded-[3px] pb-0.5" style={{ background: P.card, boxShadow: `0 2px 4px -2px ${P.fg}55` }}>
                        <span className="h-1 w-3/5 rounded-full" style={{ background: P.fg }} />
                    </span>
                ))}
            </span>
            <span className="flex flex-1 gap-1 px-2.5 py-1.5">
                {[0, 1, 2, 3].map(i => (
                    <span key={i} className="flex flex-1 flex-col overflow-hidden rounded-[3px]" style={{ background: P.card, border: `1px solid ${P.fg}14` }}>
                        <span className="h-3" style={{ background: P.placeholder }} />
                        <span className="mx-1 mt-1 h-1 w-3/4 rounded-full" style={{ background: P.fg }} />
                        <span className="mx-1 mt-auto mb-1 flex items-center justify-between">
                            <span className="h-1 w-3 rounded-full" style={{ background: P.fg }} />
                            <span className="h-1.5 w-1.5 rounded-full" style={{ background: accent }} />
                        </span>
                    </span>
                ))}
            </span>
            <span className="h-3 shrink-0" style={{ background: P.footer }} />
        </span>
    );
}

/**
 * Elit tasarımın maketi: koyu tam genişlik kapak (aralıklı ad, italik ikinci satır, ince vurgu çizgileri, köşesiz
 * düğme), krem bantta noktalı menü satırları ve koyu alt bilgi. `accent`: koyu zemindeki vurgu; `accentText`: kremdeki.
 */
function EliteMock({ accent, accentText }: { accent: string; accentText: string }) {
    const P = SITE_DESIGNS.elit.palette;
    return (
        <span aria-hidden="true" className="flex h-[148px] flex-col overflow-hidden rounded-lg" style={{ background: P.bg }}>
            <span className="relative flex flex-[3] flex-col items-center justify-center gap-1 px-2" style={{ background: P.paper, color: P.onPaper }}>
                <span className="absolute inset-0 opacity-60" style={{ background: 'linear-gradient(180deg, rgba(0,0,0,0.25), transparent 40%, rgba(0,0,0,0.3))' }} />
                <span className="relative flex items-center gap-1.5">
                    <span className="h-px w-4" style={{ background: accent }} />
                    <span className="text-[6px] uppercase tracking-[0.3em]" style={{ color: accent, fontFamily: SITE_FONTS[P.font].body }}>Kadıköy</span>
                    <span className="h-px w-4" style={{ background: accent }} />
                </span>
                <span className="relative text-center text-[19px] leading-[0.95]" style={{ fontFamily: SITE_FONTS[P.font].heading, fontWeight: 400 }}>
                    Ocak<br /><em>Kadıköy</em>
                </span>
                <span className="relative mt-1 h-2.5 w-12" style={{ background: accent }} />
            </span>
            <span className="flex flex-[2] flex-col justify-center gap-1.5 px-3" style={{ background: P.alt }}>
                {[0, 1].map(i => (
                    <span key={i} className="flex items-end gap-1">
                        <span className="h-1.5 w-10 rounded-full" style={{ background: P.fg }} />
                        <span className="mb-px flex-1 border-b border-dotted" style={{ borderColor: P.muted }} />
                        <span className="h-1.5 w-5 rounded-full" style={{ background: accentText }} />
                    </span>
                ))}
            </span>
            <span className="h-3 shrink-0" style={{ background: P.footer, borderTop: `1px solid ${accent}` }} />
        </span>
    );
}

/** Renkli maketinin rozeti: 12 köşeli patlama (yıldız) yüzdeleri. */
const BURST_CLIP = `polygon(${Array.from({ length: 24 }, (_, i) => {
    const a = (i * Math.PI) / 12;
    const r = i % 2 ? 36 : 50;
    return `${(50 + r * Math.sin(a)).toFixed(1)}% ${(50 - r * Math.cos(a)).toFixed(1)}%`;
}).join(', ')})`;

/**
 * Renkli ve sıcak maketi (kendi düzeni, mahalle lokantası afişi): koyu yuvarlak üst şerit; kapak renginde güneş ışınlı
 * büyük afiş bloğu (kalın ad, hardal düğme, sağ üstte hardal patlama rozeti); yanında fotoğraf yeri ve koyu telefon bloğu;
 * altında dört renkli kutu (vurgu, menü kutusu, krem, hardal).
 */
function RenkliMock({ accent, onAccent, cover, menuBox, heroAccent, mustardText }: {
    accent: string; onAccent: string; cover: string; menuBox: string; heroAccent: string; mustardText: string;
}) {
    const P = SITE_DESIGNS.renkli.palette;
    const font = SITE_FONTS[P.font];
    const tiles: [string, string][] = [[accent, onAccent], [menuBox, P.onMenuBox], [P.card, P.fg], [P.mustard, P.fg]];
    return (
        <span aria-hidden="true" className="flex h-[148px] flex-col gap-1 overflow-hidden rounded-lg p-1.5" style={{ background: P.bg }}>
            <span className="flex h-4 shrink-0 items-center gap-1 rounded-full px-1" style={{ background: P.paper }}>
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: P.mustard }} />
                <span className="h-1 w-8 rounded-full" style={{ background: P.onPaper }} />
                <span className="ml-auto h-2 w-5 rounded-full" style={{ background: P.mustard }} />
                <span className="h-2 w-6 rounded-full" style={{ background: accent }} />
            </span>
            <span className="flex min-h-0 flex-1 gap-1">
                <span className="relative flex flex-[3] flex-col justify-end gap-1 overflow-hidden rounded-[10px] p-1.5"
                    style={{ background: `repeating-conic-gradient(from 0deg at 100% 0%, ${P.onHero}14 0deg 5deg, transparent 5deg 10deg), ${cover}`, color: P.onHero }}>
                    <span className="absolute right-1 top-1 flex h-7 w-7 rotate-12 items-center justify-center" style={{ background: P.mustard, clipPath: BURST_CLIP }}>
                        <span className="h-1 w-3 rounded-full" style={{ background: P.fg }} />
                    </span>
                    <span className="h-1 w-6 rounded-full" style={{ background: heroAccent }} />
                    <span className="text-[17px] leading-[0.85]" style={{ fontFamily: font.heading, fontWeight: 800, letterSpacing: font.tracking }}>Ocak<br />Kadıköy</span>
                    <span className="flex gap-1">
                        <span className="h-2.5 w-8 rounded-full" style={{ background: P.mustard }} />
                        <span className="h-2.5 w-6 rounded-full" style={{ boxShadow: `inset 0 0 0 1px ${P.onHero}` }} />
                    </span>
                </span>
                <span className="flex flex-[2] flex-col gap-1">
                    <span className="flex-1 rounded-[10px]" style={{ background: `linear-gradient(160deg, ${P.card}, ${P.placeholder} 70%)` }} />
                    <span className="flex flex-1 flex-col justify-end gap-1 rounded-[10px] p-1.5" style={{ background: P.paper }}>
                        <span className="h-1 w-3/5 rounded-full" style={{ background: mustardText }} />
                        <span className="h-1.5 w-full rounded-full" style={{ background: P.onPaper }} />
                    </span>
                </span>
            </span>
            <span className="flex h-[30px] shrink-0 gap-1">
                {tiles.map(([bg, fg], i) => (
                    <span key={i} className="flex flex-1 flex-col justify-between rounded-[8px] p-1" style={{ background: bg, boxShadow: bg === P.card ? `inset 0 0 0 1px ${P.fg}14` : undefined }}>
                        <span className="h-[3px] w-3/5 rounded-full opacity-70" style={{ background: fg }} />
                        <span className="h-1.5 w-4/5 rounded-full" style={{ background: fg }} />
                    </span>
                ))}
            </span>
        </span>
    );
}

/**
 * Sade maketi (kendi düzeni, dergi/editoryal): açık zemin, ince üst satır (ad ve köşeli koyu düğme), sola dayalı ince
 * serif dev ad, tek büyük fotoğraf yeri ve altında künye çizgisi, kıl çizgilerle ayrılmış menü satırları (ad …… fiyat).
 * Kutu ve gölge yok.
 */
function SadeMock({ accentText, pop, onPop }: { accentText: string; pop: string; onPop: string }) {
    const P = SITE_DESIGNS.sade.palette;
    const font = SITE_FONTS[P.font];
    const hair = `1px solid ${P.fg}26`;
    return (
        <span aria-hidden="true" className="flex h-[148px] flex-col overflow-hidden rounded-lg px-3 pb-1.5 pt-2" style={{ background: P.bg }}>
            <span className="flex h-3 shrink-0 items-center gap-1.5">
                <span className="h-1 w-9 rounded-full" style={{ background: P.fg }} />
                <span className="ml-auto h-[3px] w-4 rounded-full" style={{ background: P.muted }} />
                <span className="h-[3px] w-4 rounded-full" style={{ background: P.muted }} />
                <span className="flex h-2.5 w-7 items-center justify-center" style={{ background: pop }}>
                    <span className="h-[2px] w-4" style={{ background: onPop }} />
                </span>
            </span>
            <span className="mt-1.5 h-[2px] w-10 shrink-0" style={{ background: P.muted }} />
            <span className="mt-0.5 shrink-0 whitespace-nowrap text-[23px] leading-none" style={{ fontFamily: font.heading, fontWeight: 400, letterSpacing: font.tracking, color: P.fg }}>
                Ocak Kadıköy
            </span>
            <span className="mt-1 min-h-0 flex-1" style={{ background: `linear-gradient(170deg, ${P.alt}, ${P.placeholder})` }} />
            <span className="flex shrink-0 items-center gap-1.5 py-1" style={{ borderBottom: hair }}>
                <span className="h-[2px] w-6" style={{ background: accentText }} />
                <span className="h-[2px] w-10" style={{ background: P.muted }} />
                <span className="ml-auto h-[2px] w-5" style={{ background: P.muted }} />
            </span>
            {[0, 1, 2].map(i => (
                <span key={i} className="flex h-[11px] shrink-0 items-end gap-1 pb-[3px]" style={{ borderBottom: hair }}>
                    <span className="h-1" style={{ background: P.fg, width: [48, 36, 42][i] }} />
                    <span className="mb-px flex-1 border-b border-dotted" style={{ borderColor: P.muted }} />
                    <span className="h-1 w-4" style={{ background: accentText }} />
                </span>
            ))}
        </span>
    );
}

/**
 * Sıcak tasarımın maketi (kendi düzeni): tente gibi tırtıllı üst kenarlı şeftali kapak; solda kalın ad ve iki düğme, sağda
 * dantel (tırtıklı) kenarlı beyaz yuvarlak tabak, noktalı iç halka ve vurgu renginde yuvarlak rozet; dalgalı ayraçla
 * krem zemine geçiş, altında ince çizgili beyaz ürün kartları (yuvarlak tabak + fiyat) ve koyu alt bilgi.
 */
function SicakMock({ accent, onAccent, accentText, cover }: { accent: string; onAccent: string; accentText: string; cover: string }) {
    const P = SITE_DESIGNS.sicak.palette;
    const font = SITE_FONTS[P.font];
    const lace = Array.from({ length: 20 }, (_, i) => {
        const a = (i * Math.PI) / 10;
        return [50 + 42 * Math.cos(a), 50 + 42 * Math.sin(a)];
    });
    return (
        <span aria-hidden="true" className="flex h-[148px] flex-col overflow-hidden rounded-lg" style={{ background: P.bg }}>
            <span className="flex h-4 shrink-0 items-center gap-1 px-2.5">
                <span className="h-2 w-2 rounded-full" style={{ background: accent }} />
                <span className="h-1 w-8 rounded-full" style={{ background: P.fg }} />
                <span className="ml-auto h-2.5 w-7 rounded-full" style={{ background: accent }} />
            </span>
            <span className="relative flex min-h-0 flex-[3] items-center gap-2 px-2.5 pb-1.5 pt-2" style={{ background: cover }}>
                {/* Tente: üst kenarda zemin renginde sarkan yarım daireler. */}
                <span className="absolute inset-x-0 top-0 h-1.5"
                    style={{ background: `radial-gradient(circle at 50% 0, ${P.bg} 3px, transparent 3.5px) 0 0 / 8px 6px repeat-x` }} />
                <span className="flex flex-1 flex-col gap-1.5">
                    <span className="text-[17px] leading-[0.95]" style={{ fontFamily: font.heading, fontWeight: 700, letterSpacing: font.tracking, color: P.fg }}>
                        Ocak<br />Kadıköy
                    </span>
                    <span className="flex gap-1">
                        <span className="flex h-3 w-11 items-center justify-center rounded-md" style={{ background: accent, boxShadow: `0 1.5px 0 ${P.fg}55` }}>
                            <span className="h-1 w-6 rounded-full" style={{ background: onAccent }} />
                        </span>
                        <span className="h-3 w-9 rounded-md" style={{ background: P.mustard, boxShadow: `0 1.5px 0 ${P.fg}33` }} />
                    </span>
                </span>
                <span className="relative h-[62px] w-[62px] shrink-0">
                    <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" style={{ filter: `drop-shadow(0 2px 3px ${P.fg}26)` }}>
                        {lace.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={8.5} fill={P.card} />)}
                        <circle cx={50} cy={50} r={42} fill={P.card} />
                        <circle cx={50} cy={50} r={37} fill="none" stroke={P.mustard} strokeWidth={2.5} strokeDasharray="0.1 5" strokeLinecap="round" />
                    </svg>
                    <span className="absolute inset-[19%] rounded-full" style={{ background: `radial-gradient(circle at 35% 35%, ${P.mustard}, ${accent})` }} />
                    <span className="absolute -right-1 -top-1 h-4 w-4 rounded-full" style={{ background: accent, boxShadow: `0 0 0 1.5px ${P.card}` }} />
                </span>
                <svg viewBox="0 0 100 10" preserveAspectRatio="none" className="absolute inset-x-0 -bottom-px h-2 w-full">
                    <path d="M0 6C12 1 25 1 37 5S62 10 75 5 92 1 100 4V10H0Z" fill={P.bg} />
                </svg>
            </span>
            <span className="flex flex-[2] items-center gap-1.5 px-2.5">
                {[0, 1].map(i => (
                    <span key={i} className="flex flex-1 items-center gap-1 rounded-md px-1 py-1" style={{ background: P.card, border: `1px solid ${P.mustard}` }}>
                        <span className="h-4 w-4 shrink-0 rounded-full" style={{ background: P.placeholder }} />
                        <span className="flex flex-1 flex-col gap-0.5">
                            <span className="h-1 w-3/4 rounded-full" style={{ background: P.fg }} />
                            <span className="h-1 w-1/3 rounded-full" style={{ background: accentText }} />
                        </span>
                    </span>
                ))}
            </span>
            <span className="h-3 shrink-0" style={{ background: P.footer }} />
        </span>
    );
}

/**
 * Meyhane Gecesi maketi (kendi düzeni): kapak renginde gece kapağı, tepede lamba dizisi, ortada çift çizgili tabelada ad;
 * altında "bu akşam" şeridi, meze tepsisi (yuvarlak kâseler) ve noktalı fiyat satırı; en altta krem adisyon fişi.
 */
function MeyhaneMock({ accent, accentText, cover }: { accent: string; accentText: string; cover: string }) {
    const P = SITE_DESIGNS.meyhane.palette;
    const font = SITE_FONTS[P.font];
    return (
        <span aria-hidden="true" className="flex h-[148px] flex-col overflow-hidden rounded-lg" style={{ background: P.bg }}>
            <span className="relative flex flex-[3] flex-col items-center justify-center"
                style={{ background: `radial-gradient(110px 50px at 50% 0%, ${accentText}40, transparent 75%), ${cover}`, color: P.fg }}>
                <span className="absolute inset-x-2 top-1.5 flex justify-between">
                    {[0, 1, 2, 3, 4, 5, 6].map(i => (
                        <span key={i} className="h-1.5 w-1 rounded-full" style={{ background: accentText, boxShadow: `0 0 6px 1px ${accentText}AA`, marginTop: [0, 3, 5, 6, 5, 3, 0][i] }} />
                    ))}
                </span>
                <span className="mt-2 px-2 py-1 text-center text-[15px] leading-[0.95]"
                    style={{ fontFamily: font.heading, letterSpacing: font.tracking, border: `1px solid ${accent}AA`, outline: `1px solid ${P.fg}33`, outlineOffset: 2 }}>
                    Ocak <span style={{ color: accentText, textShadow: `0 0 10px ${accent}88` }}>Kadıköy</span>
                </span>
            </span>
            <span className="flex flex-[3] flex-col justify-center gap-1.5 px-3">
                <span className="flex justify-center gap-1.5">
                    {[0, 1, 2, 3].map(i => <span key={i} className="h-4 w-4 rounded-full" style={{ background: P.placeholder, boxShadow: `0 0 0 1px ${P.fg}44` }} />)}
                </span>
                <span className="flex items-end gap-1">
                    <span className="h-1.5 w-10 rounded-full" style={{ background: P.fg }} />
                    <span className="mb-px flex-1 border-b border-dotted" style={{ borderColor: P.muted }} />
                    <span className="h-1.5 w-5 rounded-full" style={{ background: accentText }} />
                </span>
            </span>
            <span className="flex h-5 shrink-0 justify-center pt-1" style={{ background: P.footer }}>
                <span className="h-full w-12" style={{ background: P.fg }} />
            </span>
        </span>
    );
}

/**
 * Esnaf Tabelası maketi (kendi düzeni): kapak renginde dükkân tabelası (dar kalın büyük harf ad, sağda telefon), çini
 * şerit; tabela kapakta dev ad ve sarı düğme, yanında menü kutusu renginde "Bugün ne yesek?" panosu (sarı fiyatlar);
 * altında kalın çerçeveli fiyat panoları (menü kutusu renginde başlık, fiyat vurgu renginde) ve çinili mürekkep tezgâh.
 */
function EsnafMock({ accentText, cover, menuBox }: { accentText: string; cover: string; menuBox: string }) {
    const P = SITE_DESIGNS.esnaf.palette;
    const font = SITE_FONTS[P.font];
    const yellow = P.pop ?? P.mustard;
    // Çini şerit: krem zeminde menü kutusu renginde kafes, tabela renginde benek.
    const tiles = {
        background: `radial-gradient(circle, ${cover} 0 1px, transparent 1.5px) center / 6px 6px, `
            + `linear-gradient(45deg, transparent 40%, ${menuBox} 40% 60%, transparent 60%) center / 6px 6px, `
            + `linear-gradient(-45deg, transparent 40%, ${menuBox} 40% 60%, transparent 60%) center / 6px 6px, ${P.onHero}`,
        borderBlock: `1px solid ${P.fg}`,
    };
    const heading = { fontFamily: font.heading, letterSpacing: font.tracking };
    return (
        <span aria-hidden="true" className="flex h-[148px] flex-col overflow-hidden rounded-lg" style={{ background: P.bg }}>
            <span className="flex h-[20px] shrink-0 items-center justify-between gap-2 px-2" style={{ background: cover, color: P.onHero }}>
                <span className="text-[11px] uppercase leading-none" style={heading}>Ocak Kebap</span>
                <span className="h-1.5 w-9 rounded-sm" style={{ background: P.heroAccent ?? yellow }} />
            </span>
            <span className="h-1.5 shrink-0" style={tiles} />
            <span className="flex min-h-0 flex-[3] items-center gap-2 px-2 py-1.5" style={{ background: cover, color: P.onHero }}>
                <span className="flex flex-1 flex-col gap-1.5">
                    <span className="text-[21px] uppercase leading-[0.85]" style={heading}>Ocak<br />Kebap</span>
                    <span className="h-3 w-12 rounded-sm" style={{ background: yellow }} />
                </span>
                <span className="flex w-[46%] flex-col gap-1 rounded-sm px-1.5 py-1.5" style={{ background: menuBox, border: `2px solid ${P.onHero}` }}>
                    {[0, 1, 2].map(i => (
                        <span key={i} className="flex items-center justify-between gap-1">
                            <span className="h-1 w-3/5 rounded-sm" style={{ background: P.onMenuBox }} />
                            <span className="h-1.5 w-4 rounded-sm" style={{ background: yellow }} />
                        </span>
                    ))}
                </span>
            </span>
            <span className="h-1.5 shrink-0" style={tiles} />
            <span className="flex min-h-0 flex-[2] gap-1.5 px-2 py-1.5">
                {[0, 1].map(i => (
                    <span key={i} className="flex flex-1 flex-col overflow-hidden rounded-sm" style={{ background: P.card, border: `1.5px solid ${P.fg}` }}>
                        <span className="h-2 shrink-0" style={{ background: menuBox }} />
                        <span className="flex flex-1 flex-col justify-center gap-1 px-1">
                            {[0, 1].map(j => (
                                <span key={j} className="flex items-center justify-between gap-1">
                                    <span className="h-1 w-1/2 rounded-sm" style={{ background: P.fg }} />
                                    <span className="h-1.5 w-3 rounded-sm" style={{ background: accentText }} />
                                </span>
                            ))}
                        </span>
                    </span>
                ))}
            </span>
            <span className="h-1.5 shrink-0" style={tiles} />
            <span className="h-2.5 shrink-0" style={{ background: P.footer }} />
        </span>
    );
}

/**
 * Bahçe Kahvaltısı maketi (kendi düzeni): açık zeminde sabah güneşi, yüzen yuvarlak üst menü (güneş + ad + saat çipi),
 * solda kalın ad ve vurgu düğmesi, sağda YUKARIDAN BAKILMIŞ SOFRA (kapak renginde yuvarlak masa, beyaz tabaklar, çay);
 * altında vurgu renginde kareli masa örtüsü üstünde beyaz kart (yuvarlak tabaklı satır); çalı kenarlı yeşil alt bilgi.
 */
function BahceMock({ accent, accentText, cover }: { accent: string; accentText: string; cover: string }) {
    const P = SITE_DESIGNS.bahce.palette;
    const font = SITE_FONTS[P.font];
    const plates: [number, number, number][] = [[50, 50, 40], [22, 26, 22], [78, 24, 20], [84, 64, 18], [62, 86, 20], [26, 76, 20], [50, 12, 10]];
    return (
        <span aria-hidden="true" className="flex h-[148px] flex-col overflow-hidden rounded-lg"
            style={{ background: `radial-gradient(120px 80px at 0% 0%, ${P.mustard}88, transparent 70%), ${P.bg}` }}>
            <span className="mx-1.5 mt-1.5 flex h-4 shrink-0 items-center gap-1 rounded-full px-1.5" style={{ background: P.card, boxShadow: `0 0 0 1px ${P.fg}14` }}>
                <span className="h-2 w-2 rounded-full" style={{ background: P.mustard }} />
                <span className="h-1 w-7 rounded-full" style={{ background: P.fg }} />
                <span className="h-1.5 w-6 rounded-full" style={{ background: P.alt }} />
                <span className="ml-auto h-2.5 w-7 rounded-full" style={{ background: accent }} />
            </span>
            <span className="flex min-h-0 flex-[3] items-center gap-1 px-2.5">
                <span className="flex flex-1 flex-col gap-1">
                    <span className="text-[15px] leading-[0.9]" style={{ fontFamily: font.heading, fontWeight: 700, letterSpacing: font.tracking, color: P.fg }}>
                        Ocak<br />Kadıköy
                    </span>
                    <span className="h-3 w-12 rounded-full" style={{ background: accent }} />
                </span>
                <span className="relative h-[66px] w-[66px] shrink-0">
                    <span className="absolute inset-[3%] rounded-full" style={{ background: cover, boxShadow: `inset 0 0 0 3px ${P.fg}22` }} />
                    {plates.map(([x, y, sz], i) => (
                        <span key={i} className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full"
                            style={{ left: `${x}%`, top: `${y}%`, width: `${sz}%`, height: `${sz}%`,
                                background: i === 6 ? accentText : i === 0 ? `radial-gradient(circle, ${P.mustard} 0 26%, ${P.card} 28%)` : P.card,
                                boxShadow: i === 6 ? `0 0 0 1.5px ${P.card}` : `inset 0 0 0 1.5px ${P.alt}` }} />
                    ))}
                </span>
            </span>
            <span className="flex flex-[2] items-center px-1.5 py-1"
                style={{ backgroundColor: P.card, backgroundImage: `linear-gradient(90deg, ${accent}26 50%, transparent 50%), linear-gradient(${accent}26 50%, transparent 50%)`, backgroundSize: '10px 10px' }}>
                <span className="flex flex-1 items-center gap-1 rounded-lg px-1.5 py-1" style={{ background: P.card }}>
                    <span className="h-4 w-4 shrink-0 rounded-full" style={{ background: P.alt, boxShadow: `inset 0 0 0 2px ${P.card}, 0 0 0 1px ${P.fg}1F` }} />
                    <span className="flex flex-1 flex-col gap-0.5">
                        <span className="h-1 w-3/4 rounded-full" style={{ background: P.fg }} />
                        <span className="h-1 w-1/3 rounded-full" style={{ background: accentText }} />
                    </span>
                    <span className="h-3 w-3 rounded-full" style={{ background: P.mustard }} />
                </span>
            </span>
            <span className="relative h-3.5 shrink-0" style={{ background: P.footer }}>
                <span className="absolute -top-1 inset-x-0 flex justify-around">
                    {[0, 1, 2, 3, 4, 5].map(i => <span key={i} className="h-2.5 w-6 rounded-full" style={{ background: P.footer }} />)}
                </span>
            </span>
        </span>
    );
}

/**
 * Sitenin yazı tipi: ilk seçenek "Tasarımın yazı tipi" ("" kaydedilir; tasarım değişince onun çiftine geçer), altında hazır
 * başlık + gövde çiftleri. Her kart "Aa" ve kısa bir Türkçe örneği o çiftle çizer. Admin olduğu için bütün çiftler yüklenir.
 */
export function FontPicker({ design, font, onFont }: { design: string; font: string; onFont: (key: string) => void }) {
    const own = SITE_FONTS[designFontKey(design)];
    const selected = (SITE_FONT_KEYS as readonly string[]).includes(font) ? font : '';
    return (
        <div role="radiogroup" aria-label="Yazı tipi" className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <link rel="stylesheet" href={ALL_SITE_FONTS_HREF} precedence="default" />
            <FontCard pair={own} label={`Tasarımın yazı tipi (${own.label})`} on={selected === ''} onClick={() => onFont('')} />
            {SITE_FONT_KEYS.map(key => (
                <FontCard key={key} pair={SITE_FONTS[key]} label={SITE_FONTS[key].label} on={selected === key} onClick={() => onFont(key)} />
            ))}
        </div>
    );
}

function FontCard({ pair, label, on, onClick }: { pair: SiteFontPair; label: string; on: boolean; onClick: () => void }) {
    return (
        <button type="button" role="radio" aria-checked={on} onClick={onClick}
            className={cn('flex items-center gap-3 rounded-xl border-2 p-3 text-left transition-colors',
                on ? 'border-foreground' : 'border-border hover:border-foreground/40')}>
            <span aria-hidden="true" className="w-12 shrink-0 text-center text-[34px] leading-none text-foreground"
                style={{ fontFamily: pair.heading, letterSpacing: pair.tracking }}>Aa</span>
            <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span aria-hidden="true" className="truncate text-[17px] leading-tight text-foreground" style={{ fontFamily: pair.heading, letterSpacing: pair.tracking }}>
                    Közde pişen lezzetler
                </span>
                <span aria-hidden="true" className="truncate text-[13px] text-muted-foreground" style={{ fontFamily: pair.body, fontWeight: pair.bodyWeight }}>
                    Ğğ Şş İı Çç Öö Üü · gövde yazısı
                </span>
                <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    {label}
                    {on && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                </span>
            </span>
        </button>
    );
}

// Vurgu seçenekleri (zemin her temada aynı; özel renk yalnız vurguyu değiştirir).
const ACCENT_OPTIONS: Record<SiteDesignKey, string[]> = {
    sophra: ['#24513A', '#A3402A', '#26446B', '#74243A', '#3B342D', '#545C2C', '#B7791F', '#0F766E'],
    renkli: ['#DC5B2F', '#EBB03F', '#9DBF8E', '#E79A9A', '#2F4F8F', '#A8354A', '#24180F', '#9AA5B1'],
    sade: ['#E8B04B', '#E2683C', '#9DBF8E', '#E79A9A', '#2F4F8F', '#A8354A', '#2A2622', '#9AA5B1'],
    elit: ['#C8A35F', '#D4A0A0', '#B9BD8E', '#A9B8D0', '#CFC6B8', '#E79A9A', '#2F4F8F', '#A8354A'],
    sicak: ['#D9660B', '#C8341E', '#6B7A2E', '#8E2433', '#1E1915', '#EBB03F', '#2F4F8F', '#E2683C'],
    // Koyu zemin: açık, parlak vurgular (koyu bir özel renk seçilirse yazısı kendiliğinden açılır).
    meyhane: ['#E9A23B', '#ECE3D3', '#9EC1EA', '#E8A0A0', '#B9C98A', '#D9654F', '#F2C25E', '#C7A6E0'],
    esnaf: ['#C8102E', '#1D4E89', '#F2C230', '#1A1A1A', '#2E7D32', '#E2683C', '#8E2433', '#0F766E'],
    bahce: ['#C2410C', '#4E6B46', '#FFD978', '#E2683C', '#2F4F8F', '#A8354A', '#6B7A2E', '#1F2A1C'],
};

// Temanın kapak rengini / menü kutusu rengini de değiştirdiği tasarımlar (diğerlerinde yalnız vurgu değişir).
const THEME_SETS_COVER: SiteDesignKey[] = ['sophra', 'renkli', 'meyhane', 'esnaf', 'bahce'];
const THEME_SETS_MENU_BOX: SiteDesignKey[] = ['esnaf', 'bahce'];

/** Tema kartında "Kapak ■" gibi küçük renk etiketi. */
function ColorChip({ label, color }: { label: string; color: string }) {
    return (
        <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-3.5 w-3.5 rounded-sm border border-border" style={{ background: color }} />
            {label}
        </span>
    );
}

/** Seçili tasarımın hazır temaları ve isteğe bağlı özel vurgu rengi. Renkli: tema kapak rengini ve vurguyu seçer;
 *  Sade: yalnız vurguyu (kapak beyaz kutu); Elit: yalnız vurgu ailesini (koyu zeminde açık, kremde koyu ton);
 *  Sıcak: yalnız vurguyu (zemin şeftali, koyu bantlar). */
export function ThemePicker({ design, theme, accent, onTheme, onAccent }: {
    design?: string; theme: string; accent: string; onTheme: (key: string) => void; onAccent: (hex: string) => void;
}) {
    const key = resolveDesign(design);
    const current = resolveTheme(theme, key);
    const selected = current.key;
    return (
        <div className="space-y-4">
            <p className="m-0 text-sm text-muted-foreground">
                {key === 'sade' ? 'Sade tasarımda tema vurgu rengini seçer; kapak ve kutular beyaz kalır.'
                    : key === 'elit' ? 'Elit tasarımda tema yalnız vurgu ailesini seçer (çizgiler, süsler, düğmeler); zemin krem ve koyu espresso kalır.'
                        : key === 'sicak' ? 'Sıcak tasarımda tema vurgu rengini seçer (düğmeler, etiketler); zemin şeftali ve krem, koyu bantlar kalır.'
                        : key === 'meyhane' ? 'Meyhane Gecesi koyu bir tasarımdır: tema vurgu rengini ve kapağın tonunu seçer; zemin her temada kömür kalır.'
                        : key === 'esnaf' ? 'Esnaf Tabelası\'nda tema kapağın (tabela) ve menü kutusunun rengini, vurguyu seçer; zemin krem kalır.'
                        : key === 'bahce' ? 'Bahçe Kahvaltısı\'nda tema kapağın ve menü kutusunun rengini, vurguyu seçer; zemin açık yeşil kalır.'
                        : 'Renkli tasarımda tema ana sayfa kapağının rengini ve vurguyu seçer.'}
            </p>
            <div role="radiogroup" aria-label="Site teması" className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {designThemes(key).map(t => {
                    const on = selected === t.key;
                    const c = resolveSiteColors(null, t.key, key);
                    const cover = t.cover ?? t.hero;
                    return (
                        <button key={t.key} type="button" role="radio" aria-checked={on}
                            onClick={() => onTheme(t.key === DEFAULT_THEME ? '' : t.key)}
                            className={cn('flex flex-col gap-2 rounded-xl border-2 p-2.5 text-left transition-colors', on ? 'border-foreground' : 'border-border hover:border-foreground/40')}>
                            {/* Küçük önizleme: zemin, kapak (yazı ve vurgu yazısı), düğme */}
                            <span aria-hidden="true" className="flex h-16 items-end gap-1.5 rounded-lg p-2" style={{ background: t.bg }}>
                                <span className="flex h-full flex-1 flex-col justify-center gap-1 rounded-md px-2" style={{ background: cover, border: `1px solid ${t.border}` }}>
                                    <span className="h-1.5 w-3/4 rounded-full" style={{ background: c.palette.onHero }} />
                                    <span className="h-1.5 w-1/2 rounded-full" style={{ background: c.heroAccent }} />
                                </span>
                                <span className="h-6 w-12 rounded-full" style={{ background: t.accent }} />
                            </span>
                            <span className="flex items-center justify-between gap-2">
                                <span className="text-sm font-semibold text-foreground">{t.label}</span>
                                {on && <Check className="h-4 w-4 text-foreground" aria-hidden="true" />}
                            </span>
                            <span className="text-xs leading-snug text-muted-foreground">{t.description}</span>
                            {/* Temanın neyi boyadığı: yalnız bu tasarımda temayla değişen renkler. */}
                            <span className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                                {THEME_SETS_COVER.includes(key) && <ColorChip label="Kapak" color={cover} />}
                                <ColorChip label="Vurgu" color={t.accent} />
                                {THEME_SETS_MENU_BOX.includes(key) && t.menuBox && <ColorChip label="Menü kutusu" color={t.menuBox} />}
                            </span>
                        </button>
                    );
                })}
            </div>
            <div>
                <p className={labelClass}>Vurgu rengi <span className="font-normal normal-case text-muted-foreground">(isteğe bağlı)</span></p>
                <p className="mb-2 mt-0 text-xs text-muted-foreground">
                    Düğmelerin, fiyatların ve etiketlerin rengi. Temanın vurgu rengini değiştirir; kapağa ve zemine dokunmaz.
                </p>
                <div role="radiogroup" aria-label="Vurgu rengi" className="flex flex-wrap items-center gap-2.5">
                    <button type="button" role="radio" aria-checked={!accent} onClick={() => onAccent('')}
                        className={cn('flex h-11 items-center gap-2 rounded-full border-2 px-3 text-sm font-medium', !accent ? 'border-foreground' : 'border-border')}>
                        <span aria-hidden="true" className="h-6 w-6 rounded-full" style={{ background: current.accent }} />
                        Tema rengi
                    </button>
                    {ACCENT_OPTIONS[key].filter(c => c.toUpperCase() !== current.accent.toUpperCase()).map(color => {
                        const on = accent.toUpperCase() === color.toUpperCase();
                        return (
                            <button key={color} type="button" role="radio" aria-checked={on} aria-label={color} onClick={() => onAccent(color)}
                                className={cn('h-11 w-11 rounded-full border-2 transition-transform', on ? 'scale-110 border-foreground' : 'border-transparent')}
                                style={{ background: color }} />
                        );
                    })}
                    <label className="flex h-11 items-center gap-2 rounded-full border border-border px-3 text-sm">
                        <span className="sr-only">Özel renk</span>
                        <input type="color" value={accent || current.accent} onChange={e => onAccent(e.target.value.toUpperCase())}
                            className="h-7 w-7 cursor-pointer rounded-full border-0 bg-transparent p-0" />
                        Özel
                    </label>
                </div>
                <p className="mt-1.5 text-xs text-muted-foreground">Okunurluk için düğme yazısı ve tonu kendiliğinden ayarlanır.</p>
            </div>
        </div>
    );
}

// ── Haftalık saat ────────────────────────────────────────────────────────────────────────────────

const DAYS: { day: number; label: string }[] = [
    { day: 1, label: 'Pazartesi' }, { day: 2, label: 'Salı' }, { day: 3, label: 'Çarşamba' }, { day: 4, label: 'Perşembe' },
    { day: 5, label: 'Cuma' }, { day: 6, label: 'Cumartesi' }, { day: 0, label: 'Pazar' },
];

function weekFrom(opens: string | null, closes: string | null): SiteDayHours[] {
    return DAYS.map(d => ({ day: d.day, isOpen: true, opens: opens || '09:00', closes: closes || '22:00' }));
}

/** 24 saatlik saat listesi (tarayıcının ÖÖ/ÖS'li saat kutusu yerine). required değilse başta boş seçenek ("—") var. */
function HourSelect({ id, ariaLabel, value, onChange, disabled, required }: {
    id?: string; ariaLabel?: string; value: string | null; onChange: (value: string | null) => void; disabled?: boolean; required?: boolean;
}) {
    return (
        <NativeSelect id={id} aria-label={ariaLabel} disabled={disabled} value={value ?? ''}
            onChange={e => onChange(e.target.value || null)} className="tabular-nums">
            {!required && <option value="">—</option>}
            {timeOptions(15, value ?? '').map(t => <option key={t} value={t}>{t}</option>)}
        </NativeSelect>
    );
}

/**
 * "Her gün aynı" kısayolu (tek aralık: opensAt/closesAt) ya da gün gün 7 satır. Çoğu restoran kısayolu seçer;
 * kapatınca 7 satır tek aralıkla dolar.
 */
export function WeeklyHoursEditor({ opensAt, closesAt, week, onSingle, onWeek }: {
    opensAt: string | null; closesAt: string | null; week: SiteDayHours[];
    onSingle: (opens: string | null, closes: string | null) => void;
    onWeek: (week: SiteDayHours[]) => void;
}) {
    const same = week.length === 0;
    const half = (opensAt ? 1 : 0) + (closesAt ? 1 : 0) === 1;
    const setDay = (day: number, patch: Partial<SiteDayHours>) => onWeek(week.map(d => (d.day === day ? { ...d, ...patch } : d)));
    const copyFirstToAll = () => {
        const first = week.find(d => d.day === 1) ?? week[0];
        onWeek(week.map(d => ({ ...d, isOpen: first.isOpen, opens: first.opens, closes: first.closes })));
    };

    return (
        <div className="space-y-3">
            <SegmentedControl label="Saat biçimi" value={same ? 'same' : 'days'}
                options={[{ value: 'same', label: 'Her gün aynı' }, { value: 'days', label: 'Günlere göre farklı' }]}
                onChange={mode => {
                    if (mode === 'same') {
                        const first = week.find(d => d.isOpen);
                        onSingle(first?.opens ?? opensAt, first?.closes ?? closesAt);
                        onWeek([]);
                    } else if (same) onWeek(weekFrom(opensAt, closesAt));
                }} />

            {same ? (
                <>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field id="site-opens" label="Açılış">
                            <HourSelect id="site-opens" value={opensAt} onChange={v => onSingle(v, closesAt)} />
                        </Field>
                        <Field id="site-closes" label="Kapanış">
                            <HourSelect id="site-closes" value={closesAt} onChange={v => onSingle(opensAt, v)} />
                        </Field>
                    </div>
                    {half && <p role="alert" className="text-label text-rb-red">Açılış ve kapanış saatini birlikte girin.</p>}
                </>
            ) : (
                <div className="space-y-2">
                    {DAYS.map(({ day, label }) => {
                        const d = week.find(w => w.day === day);
                        if (!d) return null;
                        return (
                            <div key={day} className="grid grid-cols-[110px_auto_1fr_1fr] items-center gap-2 sm:grid-cols-[120px_auto_160px_160px]">
                                <span className="text-body font-medium text-foreground">{label}</span>
                                <label className="flex items-center gap-1.5 text-label text-muted-foreground">
                                    <input type="checkbox" checked={d.isOpen} onChange={e => setDay(day, { isOpen: e.target.checked })} className="h-4 w-4" />
                                    Açık
                                </label>
                                <HourSelect ariaLabel={`${label} açılış`} disabled={!d.isOpen} value={d.opens} required
                                    onChange={v => setDay(day, { opens: v ?? '09:00' })} />
                                <HourSelect ariaLabel={`${label} kapanış`} disabled={!d.isOpen} value={d.closes} required
                                    onChange={v => setDay(day, { closes: v ?? '22:00' })} />
                            </div>
                        );
                    })}
                    <Button variant="secondary" onClick={copyFirstToAll}>Pazartesiyi bütün günlere uygula</Button>
                    {!week.some(d => d.isOpen) && <p role="alert" className="text-label text-rb-red">Haftada en az bir gün açık olmalı.</p>}
                </div>
            )}
        </div>
    );
}

// ── Mekân galerisi ───────────────────────────────────────────────────────────────────────────────

export function GalleryManager({ urls, max, busy, onAdd, onRemove, onMove }: {
    urls: string[]; max: number; busy: boolean;
    onAdd: (files: File[]) => void; onRemove: (index: number) => void; onMove: (from: number, to: number) => void;
}) {
    const inputRef = useRef<HTMLInputElement>(null);
    const full = urls.length >= max;
    return (
        <div className="space-y-3">
            {urls.length > 0 ? (
                <ol className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
                    {urls.map((url, i) => (
                        <li key={url} className="space-y-1.5">
                            <div className="relative aspect-square overflow-hidden rounded-lg border border-border bg-muted">
                                <img src={url} alt={`Mekân fotoğrafı ${i + 1}`} className="h-full w-full object-cover" />
                                {i === 0 && <span className="absolute left-1.5 top-1.5 rounded bg-black/55 px-1.5 py-0.5 text-xs font-semibold text-white">Büyük</span>}
                            </div>
                            <div className="flex items-center justify-between gap-1">
                                <button type="button" aria-label="Öne al" disabled={busy || i === 0} onClick={() => onMove(i, i - 1)} className={cn(smallButton, 'h-8 px-2')}>
                                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                                <button type="button" aria-label="Sona al" disabled={busy || i === urls.length - 1} onClick={() => onMove(i, i + 1)} className={cn(smallButton, 'h-8 px-2')}>
                                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                                <button type="button" aria-label={`Fotoğraf ${i + 1} kaldır`} disabled={busy} onClick={() => onRemove(i)} className={cn(smallButton, 'h-8 px-2 text-rb-red hover:bg-rb-red-bg')}>
                                    <RbTrash className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                            </div>
                        </li>
                    ))}
                </ol>
            ) : (
                <div className="flex aspect-[16/5] items-center justify-center rounded-lg border border-dashed border-border bg-muted px-4 text-center text-sm text-muted-foreground">
                    Henüz mekân fotoğrafı yok. Salon, avlu, masalar ve ışık: en az 3 fotoğraf yükleyin.
                </div>
            )}
            <div className="flex flex-wrap items-center gap-3">
                <button type="button" disabled={busy || full} onClick={() => inputRef.current?.click()} className={smallButton}>
                    <ImagePlus className="h-4 w-4" aria-hidden="true" />
                    {busy ? 'Yükleniyor…' : 'Fotoğraf ekle'}
                </button>
                <span className="text-xs text-muted-foreground">{urls.length} / {max} · İlk fotoğraf galerinin büyük karesidir. Birden fazla seçebilirsiniz.</span>
            </div>
            <input ref={inputRef} type="file" multiple accept="image/jpeg,image/png,image/webp" className="hidden"
                onChange={e => { const files = Array.from(e.target.files ?? []); e.target.value = ''; if (files.length) onAdd(files.slice(0, max - urls.length)); }} />
        </div>
    );
}

// ── Kısa liste alanları ──────────────────────────────────────────────────────────────────────────

function ListShell<T>({ items, max, empty, addLabel, onAdd, onRemove, render }: {
    items: T[]; max: number; empty: T; addLabel: string; onAdd: (item: T) => void; onRemove: (index: number) => void;
    render: (item: T, index: number) => ReactNode;
}) {
    return (
        <div className="space-y-3">
            {items.map((item, i) => (
                <div key={i} className="flex items-start gap-2 rounded-lg border border-border p-3">
                    <div className="min-w-0 flex-1 space-y-2">{render(item, i)}</div>
                    <button type="button" aria-label="Kaldır" onClick={() => onRemove(i)} className={cn(smallButton, 'h-9 px-2 text-rb-red hover:bg-rb-red-bg')}>
                        <RbTrash className="h-4 w-4" aria-hidden="true" />
                    </button>
                </div>
            ))}
            {items.length < max && (
                <button type="button" onClick={() => onAdd(empty)} className={smallButton}>
                    <RbPlus className="h-4 w-4" aria-hidden="true" />{addLabel}
                </button>
            )}
            <p className="text-xs text-muted-foreground">{items.length} / {max}</p>
        </div>
    );
}

export function ReviewsEditor({ items, onChange, limits }: {
    items: SiteReview[]; onChange: (items: SiteReview[]) => void; limits: { author: number; text: number; source: number; max: number };
}) {
    const set = (i: number, patch: Partial<SiteReview>) => onChange(items.map((r, j) => (j === i ? { ...r, ...patch } : r)));
    return (
        <ListShell items={items} max={limits.max} empty={{ author: '', text: '', source: 'Google' }} addLabel="Yorum ekle"
            onAdd={r => onChange([...items, r])} onRemove={i => onChange(items.filter((_, j) => j !== i))}
            render={(r, i) => (
                <>
                    <textarea aria-label="Yorum metni" rows={2} className={cn(inputClass, 'resize-y')} maxLength={limits.text}
                        placeholder="Adana'yı burada yedikten sonra başka yerde yiyemiyorum." value={r.text} onChange={e => set(i, { text: e.target.value })} />
                    <div className="grid gap-2 sm:grid-cols-2">
                        <input aria-label="Yorumu yazan" className={inputClass} maxLength={limits.author} placeholder="Elif K." value={r.author} onChange={e => set(i, { author: e.target.value })} />
                        <input aria-label="Kaynak" className={inputClass} maxLength={limits.source} placeholder="Google" value={r.source} onChange={e => set(i, { source: e.target.value })} />
                    </div>
                </>
            )} />
    );
}

export function ValuesEditor({ items, onChange, limits }: {
    items: SiteValue[]; onChange: (items: SiteValue[]) => void; limits: { title: number; text: number; max: number };
}) {
    const set = (i: number, patch: Partial<SiteValue>) => onChange(items.map((v, j) => (j === i ? { ...v, ...patch } : v)));
    return (
        <ListShell items={items} max={limits.max} empty={{ title: '', text: '' }} addLabel="Değer ekle"
            onAdd={v => onChange([...items, v])} onRemove={i => onChange(items.filter((_, j) => j !== i))}
            render={(v, i) => (
                <>
                    <input aria-label="Değer başlığı" className={inputClass} maxLength={limits.title} placeholder="Her sabah zırh" value={v.title} onChange={e => set(i, { title: e.target.value })} />
                    <input aria-label="Değer cümlesi" className={inputClass} maxLength={limits.text} placeholder="Kıyma günlük, el ile çekilir." value={v.text} onChange={e => set(i, { text: e.target.value })} />
                </>
            )} />
    );
}

export function MilestonesEditor({ items, onChange, limits }: {
    items: SiteMilestone[]; onChange: (items: SiteMilestone[]) => void; limits: { text: number; max: number };
}) {
    const set = (i: number, patch: Partial<SiteMilestone>) => onChange(items.map((m, j) => (j === i ? { ...m, ...patch } : m)));
    return (
        <ListShell items={items} max={limits.max} empty={{ year: new Date().getFullYear(), text: '' }} addLabel="Kilometre taşı ekle"
            onAdd={m => onChange([...items, m])} onRemove={i => onChange(items.filter((_, j) => j !== i))}
            render={(m, i) => (
                <div className="grid gap-2 sm:grid-cols-[110px_1fr]">
                    <input aria-label="Yıl" type="number" inputMode="numeric" min={1800} max={new Date().getFullYear()} className={inputClass}
                        value={m.year || ''} onChange={e => set(i, { year: Number(e.target.value) || 0 })} />
                    <input aria-label="Ne oldu" className={inputClass} maxLength={limits.text} placeholder="Taş fırın geldi, pideler başladı." value={m.text} onChange={e => set(i, { text: e.target.value })} />
                </div>
            )} />
    );
}

// ── Anasayfa bölümleri ──────────────────────────────────────────────────────────────────────────

/**
 * Anasayfa bölümlerinin sırası ve görünürlüğü (Sophra tasarımı). Satır sürüklenir (fare, dokunmatik, klavye) ya da
 * oklarla taşınır; anahtar bölümü açar/kapatır. İçeriği olmayan bölüm açık olsa da sitede görünmez: satırda yazılır.
 * Değişiklik tam listeyle döner (kaydedilen biçim: SiteContent.HomeSections).
 */
export function HomeSectionsEditor({ site, design, sections, onChange }: {
    site: PublicSite | null; design: string; sections: SiteHomeSection[]; onChange: (next: SiteHomeSection[]) => void;
}) {
    const rows = resolveHomeSections(sections).map(s => ({ ...s, id: s.key }));
    const save = (next: typeof rows) => onChange(next.map(({ key, enabled }) => ({ key, enabled })));
    const move = (index: number, to: number) => {
        if (to < 0 || to >= rows.length) return;
        const next = [...rows];
        [next[index], next[to]] = [next[to], next[index]];
        save(next);
    };
    const usesSections = resolveDesign(design) === 'sophra';
    return (
        <div className="flex flex-col gap-3">
            {!usesSections && (
                <p className="m-0 rounded-lg bg-muted px-3 py-2 text-[13px] text-muted-foreground">
                    Bu sıra Sophra tasarımında geçerlidir; seçili tasarımın anasayfası kendi düzeniyle çizilir.
                </p>
            )}
            <div className="flex items-center gap-2 rounded-xl border border-dashed border-border px-3 py-2.5 text-[13px] text-muted-foreground">
                <span className="font-semibold text-foreground">Kapak</span> her zaman en üstte, <span className="font-semibold text-foreground">alt bilgi</span> en altta.
            </div>
            <SortableList items={rows} onReorder={save} getName={r => HOME_SECTION_INFO[r.key].label} className="flex flex-col gap-2"
                renderItem={(row, state) => {
                    const index = rows.findIndex(r => r.key === row.key);
                    const info = HOME_SECTION_INFO[row.key];
                    const empty = site ? !homeSectionHasContent(site, row.key) : false;
                    return (
                        <SortableRow state={state} label={`${info.label}: taşı`} className={cn(!row.enabled && 'bg-muted/40')}>
                            <div className="flex min-w-0 flex-1 flex-col">
                                <span className={cn('text-sm font-semibold', row.enabled ? 'text-foreground' : 'text-muted-foreground')}>{info.label}</span>
                                <span className="truncate text-xs text-muted-foreground">
                                    {!row.enabled ? 'Gizli' : empty ? 'İçerik yok: sitede görünmez' : info.hint}
                                </span>
                            </div>
                            <div className="flex shrink-0 items-center gap-0.5">
                                <button type="button" className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
                                    aria-label={`${info.label}: yukarı taşı`} disabled={index === 0} onClick={() => move(index, index - 1)}>
                                    <ArrowUp className="h-4 w-4" aria-hidden="true" />
                                </button>
                                <button type="button" className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
                                    aria-label={`${info.label}: aşağı taşı`} disabled={index === rows.length - 1} onClick={() => move(index, index + 1)}>
                                    <ArrowDown className="h-4 w-4" aria-hidden="true" />
                                </button>
                                <Switch checked={row.enabled} aria-label={`${info.label}: ${row.enabled ? 'gizle' : 'göster'}`} buttonClassName="ml-1.5 h-9 px-1"
                                    onCheckedChange={on => save(rows.map(r => (r.key === row.key ? { ...r, enabled: on } : r)))} />
                            </div>
                        </SortableRow>
                    );
                }} />
            {sections.length > 0 && (
                <button type="button" className={cn(smallButton, 'self-start')} onClick={() => onChange([])}>Varsayılan sıraya dön</button>
            )}
        </div>
    );
}

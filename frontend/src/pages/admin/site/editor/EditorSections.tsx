import { useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Check, ExternalLink, ImagePlus, Images, Loader2, RotateCcw } from 'lucide-react';
import { RbTrash } from '@/components/icons';
import { siteEditorService, type SiteDraftTexts } from '@/features/customerSite/api/siteEditorService';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { Input, Textarea } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { EXTERNAL_SOURCES, SITE_LIMITS, type SiteEditTarget } from '@/pages/public/site/siteEditContext';
import { SITE_AMENITIES } from '@/pages/public/site/siteParts';
import { restaurantName } from '@/pages/public/site/useSite';
import { DesignPicker, FontPicker, HomeSectionsEditor, ThemePicker } from '../SiteSettingsEditors';
import { photoTarget, type EditorCtx } from './editorActions';
import { isStockUrl, tooBig } from './editorModel';
import { ed } from './editorStyles';
import { PhotoPicker } from './PhotoPicker';
import { SeoPreview } from './SeoPreview';

// Önizlemenin üstünde açılan küçük pencerelerin içi (fotoğraf menüsü, saat, iletişim, puan, kuruluş yılı, olanaklar,
// "başka sayfadan gelir") ve "Genel ayarlar" penceresinin bölümleri. Telefonda aynı içerik alttan açılır.

// ── Küçük pencerenin içleri ─────────────────────────────────────────────────────────────────────

/** Pencere başlığı; açıklama gerekiyorsa küçük "?" düğmesinin arkasında (tek kısa satır). */
function Head({ title, hint }: { title: string; hint?: ReactNode }) {
    const [open, setOpen] = useState(false);
    return (
        <div className="flex flex-col gap-1 pr-7">
            <span className="flex items-center gap-1.5">
                <b className="text-body text-foreground">{title}</b>
                {hint && (
                    <Button variant="ghost" size="icon-xs" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-label="Açıklama"
                        className="rounded-full border-border font-bold text-muted-foreground">?</Button>
                )}
            </span>
            {hint && open && <span className="text-label text-muted-foreground">{hint}</span>}
        </div>
    );
}

// Menü satırı: tam genişlik, sola yaslı ghost düğme.
const menuButton = 'w-full justify-start gap-2.5 px-3 text-body font-semibold';

export function PhotoMenu({ ctx, target, onDone }: { ctx: EditorCtx; target: SiteEditTarget; onDone: () => void }) {
    const fileRef = useRef<HTMLInputElement>(null);
    const p = photoTarget(ctx, target);
    if (!p) return <Head title="Fotoğraf" hint="Bu fotoğraf artık yok." />;
    const busy = ctx.state.busy === p.busyKey;
    const done = (ok: unknown) => { if (ok !== false) onDone(); };
    return (
        <div className="flex flex-col gap-2">
            <div className="flex items-center gap-3">
                {p.current && (
                    <span className="relative h-12 w-16 shrink-0 overflow-hidden rounded-lg bg-muted">
                        <img src={p.current} alt="" className="h-full w-full object-cover" />
                        {isStockUrl(p.current) && <span className="absolute bottom-0.5 left-0.5 rounded-md bg-black/55 px-1 text-xs font-semibold text-white">Temsili</span>}
                    </span>
                )}
                <Head title={p.title} hint={p.hint} />
            </div>
            <div className="flex flex-col">
                <Button variant="ghost" size="lg" disabled={busy} className={menuButton} onClick={() => fileRef.current?.click()}>
                    {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : <ImagePlus aria-hidden="true" />}
                    {busy ? 'Yükleniyor…' : p.multiple ? 'Yükle (birden fazla seçebilirsiniz)' : 'Yükle'}
                </Button>
                {p.stock && (
                    <Button variant="ghost" size="lg" disabled={busy} className={menuButton} onClick={() => ctx.openStock(target)}>
                        <Images aria-hidden="true" />Hazır görsellerden seç
                    </Button>
                )}
                {p.move && p.canMove && (
                    <div className="flex gap-1">
                        <Button variant="ghost" size="lg" disabled={busy || !p.canMove.left} className={cn(menuButton, 'flex-1')} onClick={() => void p.move!(-1).then(done)}>
                            <ArrowLeft aria-hidden="true" />Öne al
                        </Button>
                        <Button variant="ghost" size="lg" disabled={busy || !p.canMove.right} className={cn(menuButton, 'flex-1')} onClick={() => void p.move!(1).then(done)}>
                            Sona al<ArrowRight aria-hidden="true" />
                        </Button>
                    </div>
                )}
                {p.hasOwn && p.remove && (
                    <Button variant="ghost" size="lg" disabled={busy} className={cn(menuButton, 'text-rb-red hover:bg-rb-red-bg hover:text-rb-red')}
                        onClick={() => void p.remove!().then(done)}>
                        <RbTrash aria-hidden="true" />{p.removeLabel}
                    </Button>
                )}
            </div>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple={p.multiple} className="hidden"
                onChange={e => {
                    const files = Array.from(e.target.files ?? []).filter(f => !tooBig(f));
                    e.target.value = '';
                    if (files.length) void p.upload(files).then(done);
                }} />
        </div>
    );
}

function TextInput({ id, label, value, max, onChange, placeholder, rows, hint, type = 'text' }: {
    id: string; label: string; value: string; max?: number; onChange: (v: string) => void; placeholder?: string; rows?: number; hint?: string; type?: string;
}) {
    return (
        <div className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-2">
                <label htmlFor={id} className={ed.label}>{label}</label>
                {max !== undefined && value.length >= max * 0.8 && <span className={cn(ed.counter, value.length >= max && 'text-rb-red')}>{value.length} / {max}</span>}
            </div>
            {rows ? (
                <Textarea id={id} rows={rows} maxLength={max} value={value} placeholder={placeholder} onChange={e => onChange(e.target.value)} className="resize-y" />
            ) : (
                <Input id={id} type={type} maxLength={max} value={value} placeholder={placeholder} onChange={e => onChange(e.target.value)} />
            )}
            {hint && <span className="text-label text-muted-foreground">{hint}</span>}
        </div>
    );
}

function numberOrNull(value: string): number | null {
    const n = Number(value.replace(',', '.'));
    return value.trim() === '' || Number.isNaN(n) ? null : n;
}

type Patch = (patch: Partial<SiteDraftTexts>) => void;
const patcher = (ctx: EditorCtx): Patch => patch => ctx.state.updateTexts(x => ({ ...x, ...patch }));

/** Çalışma saatleri, saat notu, WhatsApp ve "nasıl gelinir" şubenindir: burada değişmez, nereden değiştiği gösterilir. */
export function HoursFields({ ctx }: { ctx: EditorCtx }) {
    return <ExternalInfo ctx={ctx} source="branchInfo" />;
}

/** Instagram şirketin sitesinde; WhatsApp her şubenin kendi bilgisidir (şube Ayarlar'ı). */
export function ContactFields({ ctx, idPrefix = '' }: { ctx: EditorCtx; idPrefix?: string }) {
    const t = ctx.texts;
    const set = patcher(ctx);
    return (
        <div className="flex flex-col gap-3.5">
            <TextInput id={`${idPrefix}instagram`} type="url" label="Instagram adresi" value={t.instagramUrl} placeholder="https://instagram.com/restoraniniz"
                onChange={v => set({ instagramUrl: v })} />
            <p className="m-0 text-label text-muted-foreground">{EXTERNAL_SOURCES.branchInfo.text}</p>
        </div>
    );
}

export function RatingFields({ ctx, idPrefix = '' }: { ctx: EditorCtx; idPrefix?: string }) {
    const t = ctx.texts;
    const set = patcher(ctx);
    return (
        <div className="flex flex-col gap-3.5">
            <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                    <label htmlFor={`${idPrefix}puan`} className={ed.label}>Puan</label>
                    <Input id={`${idPrefix}puan`} type="number" inputMode="decimal" step="0.1" min={1} max={5} placeholder="4,7" className="tabular-nums"
                        value={t.rating ?? ''} onChange={e => set({ rating: numberOrNull(e.target.value) })} />
                </div>
                <div className="flex flex-col gap-1.5">
                    <label htmlFor={`${idPrefix}yorum-sayisi`} className={ed.label}>Yorum sayısı</label>
                    <Input id={`${idPrefix}yorum-sayisi`} type="number" inputMode="numeric" min={0} placeholder="1240" className="tabular-nums"
                        value={t.reviewCount ?? ''} onChange={e => set({ reviewCount: numberOrNull(e.target.value) })} />
                </div>
            </div>
            <TextInput id={`${idPrefix}yorum-baglanti`} type="url" label="Google Haritalar bağlantısı" max={SITE_LIMITS.reviewsUrl} value={t.reviewsUrl}
                placeholder="https://maps.app.goo.gl/…" onChange={v => set({ reviewsUrl: v })} />
        </div>
    );
}

function YearField({ ctx }: { ctx: EditorCtx }) {
    const t = ctx.texts;
    return (
        <div className="flex flex-col gap-1.5">
            <label htmlFor="kurulus" className={ed.label}>Kuruluş yılı</label>
            <Input id="kurulus" type="number" inputMode="numeric" min={1800} max={new Date().getFullYear()} placeholder="1987" autoFocus
                className="max-w-40 tabular-nums" value={t.foundedYear ?? ''}
                onChange={e => ctx.state.updateTexts(x => ({ ...x, foundedYear: numberOrNull(e.target.value) }))} />
        </div>
    );
}

function AmenitiesFields({ ctx }: { ctx: EditorCtx }) {
    const selected = ctx.texts.amenities;
    const toggle = (key: string) => ctx.state.updateTexts(x => ({
        ...x, amenities: x.amenities.includes(key) ? x.amenities.filter(a => a !== key) : [...x.amenities, key],
    }));
    return (
        <div className="flex flex-wrap gap-1.5">
            {SITE_AMENITIES.map(a => {
                const on = selected.includes(a.key);
                return (
                    <Chip key={a.key} size="sm" selected={on} onClick={() => toggle(a.key)}>
                        {on && <Check aria-hidden="true" />}{a.label}
                    </Chip>
                );
            })}
        </div>
    );
}

export function ExternalInfo({ ctx, source }: { ctx: EditorCtx; source: string }) {
    const info = EXTERNAL_SOURCES[source];
    if (!info) return null;
    return (
        <div className="flex flex-col gap-2.5">
            <Head title={info.title} hint={info.text} />
            {info.links.length > 0 && (
                <div className="flex flex-wrap gap-2">
                    {info.links.map(l => (
                        <Button key={l.to} variant="secondary" size="sm" onClick={() => ctx.openAdmin(l.to)}>
                            {l.label} <ExternalLink aria-hidden="true" />
                        </Button>
                    ))}
                </div>
            )}
            {info.edit && (
                <Button variant="link" className={cn(ed.link, 'self-start')} onClick={() => ctx.select(info.edit!.target)}>{info.edit.label} →</Button>
            )}
        </div>
    );
}

/** Önizlemedeki küçük pencerenin içi (hedefe göre). */
export function PopoverBody({ ctx, target, onDone }: { ctx: EditorCtx; target: SiteEditTarget; onDone: () => void }) {
    if (target.startsWith('external:')) return <ExternalInfo ctx={ctx} source={target.slice(9)} />;
    switch (target) {
        case 'hours': return <HoursFields ctx={ctx} />;
        case 'rating': return <><Head title="Google puanı" hint="Yalnız gerçek puan. Boşsa “Misafirlerimiz” kartı görünmez." /><RatingFields ctx={ctx} /></>;
        case 'contact': return <><Head title="Instagram" /><ContactFields ctx={ctx} /></>;
        case 'year': return <YearField ctx={ctx} />;
        case 'amenities': return <><Head title="Olanaklar" /><AmenitiesFields ctx={ctx} /></>;
        case 'homeSections': return <><Head title="Anasayfa bölümleri" hint="Sırayı sürükleyerek ya da oklarla değiştirin; kapatılan ya da içeriği olmayan bölüm sitede görünmez." /><HomeSectionsFields ctx={ctx} /></>;
    }
    return <PhotoMenu ctx={ctx} target={target} onDone={onDone} />;
}

// ── "Genel ayarlar" bölümleri ───────────────────────────────────────────────────────────────────

/** Restoran logosu: QR menünün başlığında ve fotoğrafı olmayan ürünlerde. Hazır görsel yok; yalnız kendi dosyası. */
export function LogoFields({ ctx }: { ctx: EditorCtx }) {
    const fileRef = useRef<HTMLInputElement>(null);
    const logoUrl = ctx.editor.draft.logoUrl ?? '';
    const busy = ctx.state.busy === 'photo:logo';
    return (
        <div className="flex items-center gap-4">
            <span className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-border bg-muted">
                {logoUrl
                    ? <img src={logoUrl} alt="Restoran logosu" className="h-full w-full object-contain p-1.5" />
                    : <span className="text-title font-bold text-muted-foreground" aria-hidden="true">{initials(restaurantName(ctx.site))}</span>}
            </span>
            <div className="flex flex-col gap-1.5">
                <span className="text-label text-muted-foreground">
                    QR menünün başında ve fotoğrafı olmayan ürünlerde görünür. Kare, şeffaf arka planlı PNG önerilir.
                    {!logoUrl && ' Logo yokken adınızın baş harfleri görünür.'}
                </span>
                <div className="flex flex-wrap items-center gap-3">
                    <Button variant="link" className={ed.link} disabled={busy} onClick={() => fileRef.current?.click()}>
                        {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : <ImagePlus aria-hidden="true" />}
                        {busy ? 'Yükleniyor…' : logoUrl ? 'Değiştir' : 'Logo yükle'}
                    </Button>
                    {logoUrl && (
                        <Button variant="link" className={ed.link} disabled={busy}
                            onClick={() => void ctx.state.runPhoto('photo:logo', () => siteEditorService.removeImage('logo'))}>
                            <RbTrash aria-hidden="true" />Kaldır
                        </Button>
                    )}
                </div>
            </div>
            <input ref={fileRef} type="file" accept="image/png,image/webp,image/jpeg" className="hidden" aria-label="Logo dosyası"
                onChange={e => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file && !tooBig(file)) void ctx.state.runPhoto('photo:logo', () => siteEditorService.uploadImage('logo', file), 'Logo yüklenemedi.');
                }} />
        </div>
    );
}

function initials(name: string): string {
    return name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]!.toLocaleUpperCase('tr-TR')).join('') || '?';
}

/** "Tasarımlar": önce tasarım; renk (tema) altında, seçilen tasarımın temalarıyla. Seçim taslağa ve önizlemeye hemen gider. */
export function DesignFields({ ctx }: { ctx: EditorCtx }) {
    const t = ctx.texts;
    return (
        <DesignPicker design={t.design ?? ''} theme={t.theme} accent={t.accentColor}
            onDesign={design => ctx.state.updateTexts(x => ({ ...x, design }))} />
    );
}

/** "Anasayfa bölümleri": sıra ve aç/kapa; taslağa ve önizlemeye hemen gider. */
export function HomeSectionsFields({ ctx }: { ctx: EditorCtx }) {
    return (
        <HomeSectionsEditor site={ctx.site} design={ctx.texts.design ?? ''} sections={ctx.texts.homeSections}
            onChange={homeSections => ctx.state.updateTexts(x => ({ ...x, homeSections }))} />
    );
}

/** "Yazı tipi": tasarımın kendi çifti ya da hazır bir başlık + gövde çifti; önizlemeye hemen gider. */
export function FontFields({ ctx }: { ctx: EditorCtx }) {
    const t = ctx.texts;
    return <FontPicker design={t.design ?? ''} font={t.font ?? ''} onFont={font => ctx.state.updateTexts(x => ({ ...x, font }))} />;
}

export function ThemeFields({ ctx }: { ctx: EditorCtx }) {
    const t = ctx.texts;
    return (
        <ThemePicker design={t.design} theme={t.theme} accent={t.accentColor}
            onTheme={theme => ctx.state.updateTexts(x => ({ ...x, theme }))}
            onAccent={accentColor => ctx.state.updateTexts(x => ({ ...x, accentColor }))} />
    );
}

export function SeoFields({ ctx, live }: { ctx: EditorCtx; live: { title: string; description: string; imageUrl: string } | null }) {
    const seo = ctx.editor.seo;
    const t = ctx.texts;
    const [editingTitle, setEditingTitle] = useState(Boolean(t.seoTitle));
    const [editingDescription, setEditingDescription] = useState(Boolean(t.seoDescription));
    const [picking, setPicking] = useState(false);
    const set = patcher(ctx);
    const description = t.seoDescription || seo.autoDescription;
    const length = description.length;
    const tone = length > 155 ? 'text-rb-red' : length >= 120 ? 'text-rb-green' : 'text-rb-amber';
    const bar = length > 155 ? 'bg-rb-red' : length >= 120 ? 'bg-rb-green' : 'bg-rb-amber';
    const shareUrl = ctx.editor.draft.shareImageUrl;
    const shareBusy = ctx.state.busy === 'photo:share';

    const autoHead = (label: string, isAuto: boolean, onChange: () => void, editing: boolean) => (
        <div className="flex items-baseline justify-between gap-2">
            <span className={ed.label}>{label}</span>
            {editing
                ? <span className={ed.counter}>Düzenleniyor</span>
                : <span className="flex items-baseline gap-2">{isAuto && <Badge variant="success">otomatik</Badge>}<Button variant="link" className={ed.link} onClick={onChange}>değiştir</Button></span>}
        </div>
    );

    return (
        <div className="flex flex-col gap-5">
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <div className="flex flex-col gap-4">
                    <div className="flex flex-col gap-1.5">
                        {autoHead('Sayfa başlığı', !t.seoTitle, () => { setEditingTitle(true); set({ seoTitle: seo.autoTitle }); }, editingTitle)}
                        {editingTitle ? (
                            <>
                                <Input aria-label="Sayfa başlığı" className="border-ring" maxLength={SITE_LIMITS.seoTitle}
                                    value={t.seoTitle} onChange={e => set({ seoTitle: e.target.value })} />
                                <div className="flex items-center justify-between">
                                    <Button variant="link" className={ed.link} onClick={() => { setEditingTitle(false); set({ seoTitle: '' }); }}>
                                        <RotateCcw aria-hidden="true" />Otomatiğe dön
                                    </Button>
                                    <span className={ed.counter}>{t.seoTitle.length} / {SITE_LIMITS.seoTitle}</span>
                                </div>
                            </>
                        ) : (
                            <div className="min-h-10 rounded-lg border border-border bg-muted px-3 py-2 text-body">{t.seoTitle || seo.autoTitle}</div>
                        )}
                    </div>
                    <div className="flex flex-col gap-1.5">
                        {autoHead('Açıklama', !t.seoDescription, () => { setEditingDescription(true); set({ seoDescription: seo.autoDescription }); }, editingDescription)}
                        {editingDescription ? (
                            <Textarea aria-label="Açıklama" rows={4} maxLength={SITE_LIMITS.seoDescription}
                                className="resize-none border-ring"
                                value={t.seoDescription} onChange={e => set({ seoDescription: e.target.value })} />
                        ) : (
                            <div className="rounded-lg border border-border bg-muted px-3 py-2 text-body">{description || '—'}</div>
                        )}
                        <div className="flex flex-col gap-1">
                            <div className="relative h-[5px] rounded-full bg-border">
                                <div className={cn('absolute left-0 top-0 h-[5px] rounded-full', bar)} style={{ width: `${Math.min(100, (length / 155) * 100)}%` }} />
                            </div>
                            <div className="flex justify-between text-xs">
                                <span className="text-muted-foreground">{length > 155 ? 'Google 155 karakterden sonrasını kısaltabilir.' : ''}</span>
                                <span className={cn('font-bold tabular-nums', tone)}>{length} / 155</span>
                            </div>
                        </div>
                        {editingDescription && (
                            <Button variant="link" className={cn(ed.link, 'self-start')} onClick={() => { setEditingDescription(false); set({ seoDescription: '' }); }}>
                                <RotateCcw aria-hidden="true" />Otomatiğe dön (alt başlık + ilçe + saat)
                            </Button>
                        )}
                    </div>
                    <div className="flex flex-col gap-2">
                        <div className="flex items-baseline justify-between gap-2">
                            <span className={ed.label}>Paylaşım görseli</span>
                            <span className="flex items-baseline gap-2">
                                {!shareUrl && <Badge variant="success">otomatik</Badge>}
                                <Button variant="link" className={ed.link} onClick={() => setPicking(p => !p)} aria-expanded={picking}>{picking ? 'kapat' : 'değiştir'}</Button>
                            </span>
                        </div>
                        <div className="flex items-center gap-3">
                            <span className="h-[63px] w-[120px] shrink-0 overflow-hidden rounded-lg bg-muted">
                                {(shareUrl || seo.autoShareImageUrl) && <img src={shareUrl || seo.autoShareImageUrl} alt="" className="h-full w-full object-cover" />}
                            </span>
                            <span className="text-label text-muted-foreground">
                                {shareUrl ? 'Seçtiğiniz görsel' : 'Kapak fotoğrafı'}
                            </span>
                        </div>
                        {shareUrl && (
                            <Button variant="link" disabled={shareBusy} className={cn(ed.link, 'self-start')}
                                onClick={() => void ctx.state.runPhoto('photo:share', () => siteEditorService.removeImage('share'))}>
                                <RotateCcw aria-hidden="true" />Otomatiğe dön (kapak)
                            </Button>
                        )}
                        {picking && (
                            <PhotoPicker currentUrl={shareUrl} markLabel="Paylaşımda" actionHint="tıklayınca paylaşım görseli olur" busy={shareBusy}
                                onStock={image => void ctx.state.runPhoto('photo:share', () => siteEditorService.selectStockImage('share', image.id)).then(ok => { if (ok) setPicking(false); })}
                                onUpload={files => void ctx.state.runPhoto('photo:share', () => siteEditorService.uploadImage('share', files[0]), 'Fotoğraf yüklenemedi.').then(ok => { if (ok) setPicking(false); })} />
                        )}
                    </div>
                </div>
                <div className="overflow-hidden rounded-xl">
                    <SeoPreview compact name={restaurantName(ctx.site)} siteUrl={ctx.editor.siteUrl}
                        draft={{ title: t.seoTitle || seo.autoTitle, description, imageUrl: shareUrl || seo.autoShareImageUrl }} live={live} />
                </div>
            </div>
        </div>
    );
}

export function ExternalList({ ctx }: { ctx: EditorCtx }) {
    const rows = ['restaurant', 'branchInfo', 'menu', 'setMenus', 'reservation', 'online', 'tables', 'messages', 'auto'];
    return (
        <ul className="m-0 flex list-none flex-col p-0">
            {rows.map(key => {
                const info = EXTERNAL_SOURCES[key];
                return (
                    <li key={key} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-border py-2.5 first:border-t-0">
                        <span className="flex min-w-[200px] flex-1 flex-col">
                            <b className="text-body">{info.title}</b>
                            <span className="text-label text-muted-foreground">{info.text}</span>
                        </span>
                        <span className="flex flex-wrap gap-1.5">
                            {info.links.map(l => (
                                <Button key={l.to} variant="secondary" size="sm" onClick={() => ctx.openAdmin(l.to)}>{l.label} ↗</Button>
                            ))}
                        </span>
                    </li>
                );
            })}
        </ul>
    );
}

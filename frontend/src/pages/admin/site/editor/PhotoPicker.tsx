import { useMemo, useRef, useState, type DragEvent } from 'react';
import { Camera, Check, ImageOff, Loader2 } from 'lucide-react';
import { RbSearch } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Chip, SegmentedControl } from '@/components/ui/chip';
import { Skeleton } from '@/components/ui/skeleton';
import { VENUE_STOCK_GROUPS, type StockImage } from '@/features/stockImages/api/stockImageService';
import { useStockImageSearch } from '@/features/stockImages/useStockImageSearch';
import { cn } from '@/lib/utils';
import { tooBig } from './editorModel';

// Hazır görsel seçici (arama, grup çipleri, ızgara; "Temsili görsel" etiketi, kullanılan görsel işaretli). Arama ve
// sıralama ürünlerdeki hazır görsel penceresiyle aynı (useStockImageSearch) ama mekân kapsamında: site fotoğrafları için
// mekân/ortam fotoğrafları önce gelir. Çipler: Tümü (mekân önce) · mekân grupları · Yemekler (yemek kapsamı, altında
// yemek grupları). Önizlemenin üstündeki büyük katman (StockOverlay) ve "Genel ayarlar"daki paylaşım görseli (PhotoPicker)
// kullanır.

const ACCEPT = 'image/jpeg,image/png,image/webp';

/** Üst çip: 'all' mekân önce hepsi, bir mekân grubu ya da 'food' yemekler. */
type StockChip = 'all' | 'food' | (typeof VENUE_STOCK_GROUPS)[number];
const CHIPS: { key: StockChip; label: string }[] = [
    { key: 'all', label: 'Tümü' },
    ...VENUE_STOCK_GROUPS.map(g => ({ key: g, label: g })),
    { key: 'food', label: 'Yemekler' },
];

export function StockGrid({ currentUrl, markLabel, actionHint, busy, onPick, large = false, autoFocus = false }: {
    /** Yuvada şu an kullanılan görsel: ızgarada işaretlenir. */
    currentUrl: string;
    /** "Kapakta", "Galeride"… */
    markLabel: string;
    /** Seçilince ne olur: "tıklayınca kapağa gelir". */
    actionHint: string;
    busy: boolean;
    onPick: (image: StockImage) => void;
    /** Büyük katmanda daha çok sütun ve büyük kareler. */
    large?: boolean;
    autoFocus?: boolean;
}) {
    const [query, setQuery] = useState('');
    const [chip, setChip] = useState<StockChip>('all');
    // Yemekler çipinin altındaki yemek grubu (gelen listeden, istemcide süzülür).
    const [group, setGroup] = useState<string | null>(null);
    const [picked, setPicked] = useState<string | null>(null);
    const options = useMemo(() => (chip === 'food' ? { scope: 'food' as const } : { scope: 'venue' as const, group: chip === 'all' ? undefined : chip }), [chip]);
    const { state, retry } = useStockImageSearch(query, options);
    const items = useMemo(() => (state.status === 'ready' ? state.items : []), [state]);
    const groups = useMemo(() => (chip === 'food' ? [...new Set(items.map(i => i.group).filter((g): g is string => !!g))].slice(0, large ? 10 : 6) : []), [items, large, chip]);
    const shown = group ? items.filter(i => i.group === group) : items;
    const selectChip = (next: StockChip) => { setChip(next); setGroup(null); };
    const grid = large ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5' : 'grid-cols-2';
    const thumb = large ? 'h-[120px] md:h-[140px]' : 'h-[82px]';

    return (
        <div className="flex flex-col gap-2.5">
            <label className="flex h-10 items-center gap-2 rounded-lg border border-input bg-field px-2.5 text-muted-foreground focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/30">
                <RbSearch className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="sr-only">Görsel ara</span>
                <input type="search" value={query} autoFocus={autoFocus} onChange={e => { setQuery(e.target.value); setGroup(null); }} placeholder="Ara: avlu, mangal, çay…"
                    className="min-w-0 flex-1 border-0 bg-transparent text-base text-foreground outline-none md:text-body" />
            </label>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Görsel grubu">
                {CHIPS.map(c => (
                    <Chip key={c.key} size="sm" selected={chip === c.key} onClick={() => selectChip(c.key)}>
                        {c.label}
                    </Chip>
                ))}
            </div>
            {groups.length > 1 && (
                <div className="flex flex-wrap gap-1.5 border-l-2 border-border pl-2" role="group" aria-label="Yemek grubu">
                    {[null, ...groups].map(g => (
                        <Chip key={g ?? 'all'} size="sm" selected={group === g} onClick={() => setGroup(g)}>
                            {g ?? 'Tüm yemekler'}
                        </Chip>
                    ))}
                </div>
            )}
            <div className="min-h-[180px]" aria-live="polite" aria-busy={state.status === 'loading'}>
                {state.status === 'loading' && (
                    <div className={cn('grid gap-x-2 gap-y-2.5', grid)}>
                        {Array.from({ length: large ? 10 : 6 }, (_, i) => <Skeleton key={i} className={cn('w-full rounded-md', thumb)} />)}
                    </div>
                )}
                {state.status === 'error' && (
                    <div className="flex flex-col items-center gap-2 py-8 text-center">
                        <p className="text-body text-rb-red" role="alert">{state.message}</p>
                        <Button variant="secondary" size="sm" onClick={retry}>Tekrar dene</Button>
                    </div>
                )}
                {state.status === 'ready' && items.length === 0 && (chip === 'food' ? (
                    <div className="flex flex-col items-center gap-2 py-8 text-center text-muted-foreground">
                        <ImageOff className="h-6 w-6" aria-hidden="true" />
                        <p className="text-body">Henüz hazır görsel yok.</p>
                    </div>
                ) : (
                    <div className="mx-auto flex max-w-sm flex-col items-center gap-3 py-8 text-center text-muted-foreground">
                        <ImageOff className="h-6 w-6" aria-hidden="true" />
                        <p className="m-0 text-body">
                            Mekân fotoğrafları yakında eklenecek. Şimdilik yemek fotoğraflarından seçebilir ya da kendi fotoğrafınızı yükleyebilirsiniz.
                        </p>
                        <Button variant="secondary" size="sm" onClick={() => selectChip('food')}>Yemek fotoğraflarına geç</Button>
                    </div>
                ))}
                {state.status === 'ready' && state.noMatch && items.length > 0 && (
                    <p className="mb-2 text-xs text-muted-foreground">“{query.trim()}” için eşleşen görsel yok. Tüm hazır görseller:</p>
                )}
                {shown.length > 0 && (
                    <ul className={cn('grid gap-x-2 gap-y-2.5', grid)}>
                        {shown.map(image => {
                            const inUse = image.url === currentUrl;
                            const isPicked = picked === image.id;
                            return (
                                <li key={image.id}>
                                    <button type="button" disabled={busy} title={image.group ? `${image.title} · ${image.group}` : image.title}
                                        onClick={() => { setPicked(image.id); onPick(image); }}
                                        className="group flex w-full flex-col gap-1 rounded-md text-left outline-none disabled:cursor-wait">
                                        <span className={cn('relative block w-full overflow-hidden rounded-md bg-muted', thumb,
                                            inUse ? 'ring-2 ring-rb-gold' : isPicked ? 'ring-3 ring-selected' : 'group-hover:ring-2 group-hover:ring-muted-foreground/50 group-focus-visible:ring-3 group-focus-visible:ring-ring/50')}>
                                            <img src={image.url} alt="" loading="lazy" className="h-full w-full object-cover" />
                                            {inUse && <span className="absolute left-1.5 top-1.5 rounded-md bg-rb-gold px-1.5 py-0.5 text-xs font-bold text-rb-gold-foreground">{markLabel}</span>}
                                            {isPicked && (
                                                <span className="absolute right-1.5 top-1.5 flex size-6 items-center justify-center rounded-full bg-selected text-selected-foreground">
                                                    {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                                                </span>
                                            )}
                                            <span className="absolute bottom-1.5 left-1.5 rounded bg-black/50 px-1.5 py-px text-xs font-semibold text-white">Temsili görsel</span>
                                        </span>
                                        <span className="truncate text-xs font-semibold text-foreground">
                                            {image.title}
                                            <span className="hidden font-medium text-rb-gold group-hover:inline"> · {actionHint}</span>
                                        </span>
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </div>
        </div>
    );
}

/** Dosya seçme düğmesi + sürükle bırak alanı. */
export function UploadDrop({ busy, multiple = false, onFiles, compact = false }: { busy: boolean; multiple?: boolean; onFiles: (files: File[]) => void; compact?: boolean }) {
    const inputRef = useRef<HTMLInputElement>(null);
    const [dragging, setDragging] = useState(false);
    const pick = (list: FileList | null) => {
        const files = Array.from(list ?? []).filter(f => !tooBig(f));
        if (files.length) onFiles(multiple ? files : files.slice(0, 1));
    };
    const onDrop = (e: DragEvent) => {
        e.preventDefault();
        setDragging(false);
        pick(e.dataTransfer.files);
    };
    return (
        <div onDragOver={e => { e.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={onDrop}
            className={cn('flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed text-center', compact ? 'p-3' : 'p-5',
                dragging ? 'border-selected bg-rb-gold-bg' : 'border-border bg-muted')}>
            <Button variant="primary" size="lg" loading={busy} onClick={() => inputRef.current?.click()}>
                {!busy && <Camera aria-hidden="true" />}
                {busy ? 'Yükleniyor…' : 'Fotoğraf çek ya da yükle'}
            </Button>
            <span className="text-xs text-muted-foreground">JPEG, PNG ya da WebP, en çok 10 MB · ya da dosyayı buraya sürükleyin</span>
            <input ref={inputRef} type="file" accept={ACCEPT} multiple={multiple} className="hidden"
                onChange={e => { pick(e.target.files); e.target.value = ''; }} />
        </div>
    );
}

/** Sekmeli seçici: "Hazır görseller | Kendi fotoğrafım" (Genel ayarlar → paylaşım görseli). */
export function PhotoPicker({ currentUrl, markLabel, actionHint, busy, onStock, onUpload }: {
    currentUrl: string; markLabel: string; actionHint: string; busy: boolean;
    onStock: (image: StockImage) => void; onUpload: (files: File[]) => void;
}) {
    const [source, setSource] = useState<'stock' | 'own'>('stock');
    return (
        <div className="flex flex-col gap-2.5">
            <SegmentedControl label="Fotoğraf kaynağı" size="sm" value={source} onChange={setSource}
                options={[{ value: 'stock', label: 'Hazır görseller' }, { value: 'own', label: 'Kendi fotoğrafım' }]} />
            {source === 'stock'
                ? <StockGrid currentUrl={currentUrl} markLabel={markLabel} actionHint={actionHint} busy={busy} onPick={onStock} />
                : <UploadDrop busy={busy} onFiles={onUpload} />}
        </div>
    );
}

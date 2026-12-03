import { useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import { Check, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Copy, X } from 'lucide-react';
import { RbSearch } from '@/components/icons';
import { copyText } from '../lib/clipboard';
import { sectionFor } from '../lib/sections';
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
    AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { EmptyState, SearchEmptyState } from '@/components/ui/empty-state';
import { PageError } from '@/components/ui/page-state';
import { cn } from '@/lib/utils';

// Platform panelinin ortak parçaları. Panelin kendi görsel dili (index.css "html.platform-ui"): koyu çivit menü,
// lavanta tonlu zemin, beyaz kart; ana vurgu çivit, her bölümün kendi tonu (renkli ikon rozetleri);
// çerçeveli kart + yoğun tablo; durumlar renk + yazı (+ nokta) ile; 12 px altı yazı yok.

/** Panelin renk tonları (index.css --pf-*). Rozet: soluk dolgu + koyu ton ikon/yazı (AA). */
export type Tone = 'indigo' | 'teal' | 'rose' | 'amber' | 'sky' | 'violet' | 'slate' | 'green';

const TONE_BADGE: Record<Tone, string> = {
    indigo: 'bg-[var(--pf-indigo-bg)] text-[var(--pf-indigo)]',
    teal: 'bg-[var(--pf-teal-bg)] text-[var(--pf-teal)]',
    rose: 'bg-[var(--pf-rose-bg)] text-[var(--pf-rose)]',
    amber: 'bg-[var(--pf-amber-bg)] text-[var(--pf-amber)]',
    sky: 'bg-[var(--pf-sky-bg)] text-[var(--pf-sky)]',
    violet: 'bg-[var(--pf-violet-bg)] text-[var(--pf-violet)]',
    slate: 'bg-[var(--pf-slate-bg)] text-[var(--pf-slate)]',
    green: 'bg-[var(--pf-green-bg)] text-[var(--pf-green)]',
};

/** Renkli ikon rozeti (istatistik, kart başlığı). */
export function IconBadge({ icon: Icon, tone, size = 'md', className }: { icon: LucideIcon; tone: Tone; size?: 'sm' | 'md'; className?: string }) {
    return (
        <span
            aria-hidden="true"
            className={cn(
                'flex shrink-0 items-center justify-center',
                size === 'sm' ? 'h-7 w-7 rounded-md' : 'h-9 w-9 rounded-lg',
                TONE_BADGE[tone],
                className,
            )}
        >
            <Icon className={size === 'sm' ? 'h-4 w-4' : 'h-[18px] w-[18px]'} />
        </span>
    );
}

export const fieldClass =
    'h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground shadow-[var(--pf-shadow)] transition-colors placeholder:text-muted-foreground hover:border-muted-foreground/50 focus:border-ring focus:outline-none focus:ring-3 focus:ring-ring/20 disabled:opacity-60 sm:h-9';
export const labelClass = 'mb-1.5 block text-[13px] font-medium text-foreground';
const cellPad = 'px-3 first:pl-4 last:pr-4 sm:first:pl-5 sm:last:pr-5';
const thClass = `h-10 border-b border-border bg-[var(--pf-head)] text-left align-middle text-xs font-medium text-muted-foreground whitespace-nowrap ${cellPad}`;

export function PageHeader({ title, subtitle, actions, back }: {
    title: ReactNode;
    subtitle?: ReactNode;
    actions?: ReactNode;
    back?: { to: string; label: string };
}) {
    // Başlık rozeti bölümün ikonu ve tonunda (Hatalar kırmızı, Müşteriler camgöbeği…); ton kök öğedeki data-pf-section'dan gelir.
    const { icon: SectionIcon } = sectionFor(useLocation().pathname);
    return (
        <div>
            {back && (
                <Link
                    to={back.to}
                    className="-ml-1 mb-2 inline-flex h-7 items-center gap-0.5 rounded-md pl-0.5 pr-2 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    {back.label}
                </Link>
            )}
            <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
                <div className="flex min-w-0 items-start gap-3">
                    <span aria-hidden="true" className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--pf-tone-bg)] text-[var(--pf-tone)] max-sm:hidden">
                        <SectionIcon className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                        <h1 className="text-[22px] font-semibold leading-7 tracking-[-0.015em] text-foreground">{title}</h1>
                        {subtitle && <div className="mt-1 text-sm text-muted-foreground">{subtitle}</div>}
                    </div>
                </div>
                {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
            </div>
        </div>
    );
}

/** Filtre / arama satırı: telefonda alt alta tam genişlik, geniş ekranda yan yana. */
export function Toolbar({ children }: { children: ReactNode }) {
    return <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">{children}</div>;
}

/**
 * Rozet. `dot`: durum rozetlerinde (aktif / süresi doldu / çözüldü…) başta renkli nokta; durum yalnız renge kalmaz,
 * yazı zaten söyler, nokta taramayı hızlandırır. Kategori etiketlerinde (kaynak, kategori) nokta yok.
 */
export function Pill({ className, children, title, dot }: { className?: string; children: ReactNode; title?: string; dot?: boolean }) {
    return (
        <span title={title} className={cn('inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-md px-2 text-xs font-medium leading-none', className)}>
            {dot && <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />}
            {children}
        </span>
    );
}

export function Card({ title, icon, tone = 'indigo', actions, children, className, bodyClassName }: {
    title?: ReactNode;
    /** Başlığın solunda küçük renkli rozet. */
    icon?: LucideIcon;
    tone?: Tone;
    actions?: ReactNode;
    children: ReactNode;
    className?: string;
    bodyClassName?: string;
}) {
    return (
        <section className={cn('min-w-0 rounded-lg border border-border bg-card shadow-[var(--pf-shadow)]', className)}>
            {(title || actions) && (
                <header className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-border px-4 py-2 sm:px-5">
                    {title && (
                        <h2 className="flex min-w-0 items-center gap-2.5 text-sm font-semibold text-foreground">
                            {icon && <IconBadge icon={icon} tone={tone} size="sm" />}
                            {title}
                        </h2>
                    )}
                    {actions}
                </header>
            )}
            <div className={cn('p-4 sm:p-5', bodyClassName)}>{children}</div>
        </section>
    );
}

/** Kart başlığındaki sağ bağlantı ("Tümü"). */
export function CardLink({ to, children }: { to: string; children: ReactNode }) {
    return (
        <Link
            to={to}
            className="-mr-2 inline-flex h-8 items-center gap-0.5 rounded-md px-2 text-[13px] font-medium text-rb-accent transition-colors hover:bg-rb-accent-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
            {children}
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
    );
}

/** İstatistik kartları: telefonda 2, ortada 3, geniş ekranda 6 sütun. */
export function StatGroup({ children, className }: { children: ReactNode; className?: string }) {
    return (
        <div className={cn('grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6', className)}>
            {children}
        </div>
    );
}

/**
 * Tek istatistik kartı. `icon` + `color`: konuyu anlatan renkli rozet (müşteri camgöbeği, hata kırmızı…).
 * `tone`: durum; dikkat isteyende (amber / kırmızı) sayı o renkte, olağanda mürekkep, yeşilde rozetin yanında "temiz" noktası.
 */
export function Stat({ label, value, hint, icon, color = 'indigo', tone = 'neutral', to }: {
    label: string;
    value: ReactNode;
    hint?: ReactNode;
    icon?: LucideIcon;
    color?: Tone;
    tone?: 'neutral' | 'green' | 'amber' | 'red';
    to?: string;
}) {
    const valueTone = tone === 'red' ? 'text-rb-red' : tone === 'amber' ? 'text-rb-amber' : 'text-foreground';
    const body = (
        <>
            <div className="flex items-center gap-2">
                {icon && <IconBadge icon={icon} tone={color} />}
                {tone === 'green' && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-rb-green-bg px-1.5 py-0.5 text-xs font-medium text-rb-green">
                        <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-rb-green" />
                        Temiz
                    </span>
                )}
                {to && <ChevronRight className="ml-auto h-4 w-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden="true" />}
            </div>
            <p className="mt-3 truncate text-[13px] font-medium text-muted-foreground">{label}</p>
            <p className={cn('mt-0.5 text-[28px] font-semibold leading-8 tracking-[-0.02em] tabular-nums', valueTone)}>{value}</p>
            {hint && <p className="mt-1 truncate text-xs text-muted-foreground">{hint}</p>}
        </>
    );
    const base = 'group block min-w-0 rounded-lg border border-border bg-card px-4 py-3.5 shadow-[var(--pf-shadow)] sm:py-4';
    return to
        ? <Link to={to} className={cn(base, 'transition-[border-color,box-shadow] hover:border-[var(--input)] hover:shadow-[var(--pf-shadow-raised)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring')}>{body}</Link>
        : <div className={base}>{body}</div>;
}

/** Kartın içindeki sade boş durum satırı (liste boşken). */
export function InlineEmpty({ icon: Icon, children }: { icon?: LucideIcon; children: ReactNode }) {
    return (
        <p className="flex items-center gap-2.5 px-4 py-8 text-sm text-muted-foreground sm:px-5">
            {Icon && <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />}
            {children}
        </p>
    );
}

export function SearchInput({ value, onChange, placeholder, className }: {
    value: string;
    onChange: (value: string) => void;
    placeholder: string;
    className?: string;
}) {
    return (
        <div className={cn('relative w-full sm:w-72', className)}>
            <RbSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <input
                type="search"
                aria-label={placeholder}
                className={cn(fieldClass, 'pl-9 pr-9 [&::-webkit-search-cancel-button]:hidden')}
                placeholder={placeholder}
                value={value}
                onChange={e => onChange(e.target.value)}
            />
            {value && (
                <button
                    type="button"
                    onClick={() => onChange('')}
                    aria-label="Aramayı temizle"
                    className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground sm:h-7 sm:w-7"
                >
                    <X className="h-4 w-4" />
                </button>
            )}
        </div>
    );
}

export function FilterSelect({ label, value, onChange, options, className }: {
    label: string;
    value: string;
    onChange: (value: string) => void;
    options: { value: string; label: string }[];
    className?: string;
}) {
    return (
        <select
            aria-label={label}
            title={label}
            className={cn(fieldClass, 'w-full cursor-pointer pr-8 sm:w-auto sm:min-w-44', className)}
            value={value}
            onChange={e => onChange(e.target.value)}
        >
            {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
    );
}

/** Sekme benzeri bölümlü seçici (Açık / Çözülen / Tümü, 24 saat / 7 gün). */
export function Segmented<T extends string>({ value, onChange, options, label }: {
    value: T;
    onChange: (value: T) => void;
    options: { value: T; label: ReactNode }[];
    label: string;
}) {
    return (
        <div role="tablist" aria-label={label} className="inline-flex w-max shrink-0 rounded-md border border-border bg-muted p-0.5">
            {options.map(o => (
                <button
                    key={o.value}
                    type="button"
                    role="tab"
                    aria-selected={value === o.value}
                    onClick={() => onChange(o.value)}
                    className={cn(
                        'inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-[5px] px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-8',
                        value === o.value
                            ? 'bg-card text-rb-accent shadow-[var(--pf-shadow-raised)]'
                            : 'text-muted-foreground hover:text-foreground',
                    )}
                >
                    {o.label}
                </button>
            ))}
        </div>
    );
}

/** Sayfa bölümleri için alt çizgili sekmeler (Ayarlar). Dar ekranda yatay kayar. */
export function Tabs<T extends string>({ value, onChange, options, label }: {
    value: T;
    onChange: (value: T) => void;
    options: { value: T; label: ReactNode }[];
    label: string;
}) {
    return (
        <div className="-mx-4 overflow-x-auto overflow-y-hidden border-b border-border px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
            <div role="tablist" aria-label={label} className="flex w-max gap-1">
                {options.map(o => (
                    <button
                        key={o.value}
                        type="button"
                        role="tab"
                        aria-selected={value === o.value}
                        onClick={() => onChange(o.value)}
                        className={cn(
                            'relative -mb-px inline-flex h-10 items-center whitespace-nowrap border-b-2 px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                            value === o.value
                                ? 'border-rb-accent text-foreground'
                                : 'border-transparent text-muted-foreground hover:border-border hover:text-foreground',
                        )}
                    >
                        {o.label}
                    </button>
                ))}
            </div>
        </div>
    );
}

export interface Column<T> {
    key: string;
    header: ReactNode;
    cell: (row: T) => ReactNode;
    className?: string;
    /** Sayı sütunları sağa yaslanır (başlık dahil). */
    align?: 'right';
}

/**
 * Yoğun liste tablosu: yükleniyor / hata / boş / filtreyle boş durumları tek yerde.
 * Satıra tıklanınca `onRowClick`; satır klavyeyle de açılır (Enter). Tıklanan satırın sonunda ok işareti.
 */
export function DataTable<T>({
    columns, rows, rowKey, loading, error, onRetry, onRowClick, isRowSelected, empty, filtered, onClearFilters, minWidth = 760, footer,
}: {
    columns: Column<T>[];
    rows: T[] | undefined;
    rowKey: (row: T) => string;
    loading: boolean;
    error?: unknown;
    onRetry?: () => void;
    onRowClick?: (row: T) => void;
    /** Seçili satır (ör. ayrıntısı açık olan) vurgulanır. */
    isRowSelected?: (row: T) => boolean;
    empty: { icon: LucideIcon; title: string; description?: string };
    /** Arama/filtre etkin: boş liste "eşleşen yok" olarak gösterilir. */
    filtered?: boolean;
    onClearFilters?: () => void;
    minWidth?: number;
    footer?: ReactNode;
}) {
    const colSpan = columns.length + (onRowClick ? 1 : 0);
    let body: ReactNode;
    if (error && !loading) {
        body = (
            <tr><td colSpan={colSpan} className="p-4">
                <PageError onRetry={onRetry} className="border-0" />
            </td></tr>
        );
    } else if (!rows || (loading && rows.length === 0)) {
        body = (
            <>
                <tr className="sr-only"><td colSpan={colSpan} role="status">Yükleniyor...</td></tr>
                {[0, 1, 2, 3, 4].map(i => (
                    <tr key={i} aria-hidden="true" className="border-b border-border last:border-0">
                        {columns.map((col, j) => (
                            <td key={col.key} className={cn('py-3.5', cellPad)}>
                                <span
                                    className="block h-3.5 animate-pulse rounded bg-muted motion-reduce:animate-none"
                                    style={{ width: j === 0 ? `${70 - i * 6}%` : `${45 + ((i + j) % 3) * 15}%` }}
                                />
                            </td>
                        ))}
                        {onRowClick && <td />}
                    </tr>
                ))}
            </>
        );
    } else if (rows.length === 0) {
        body = (
            <tr><td colSpan={colSpan} className="px-4">
                {filtered
                    ? <SearchEmptyState bare noun="kayıt" onClear={onClearFilters} clearLabel="Filtreleri temizle" />
                    : <EmptyState bare icon={empty.icon} title={empty.title} description={empty.description} />}
            </td></tr>
        );
    } else {
        body = rows.map(row => {
            const selected = isRowSelected?.(row) ?? false;
            return (
            <tr
                key={rowKey(row)}
                aria-selected={isRowSelected ? selected : undefined}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                onKeyDown={onRowClick ? e => { if (e.key === 'Enter') onRowClick(row); } : undefined}
                tabIndex={onRowClick ? 0 : undefined}
                className={cn(
                    'group border-b border-border align-top transition-colors last:border-0',
                    onRowClick && 'cursor-pointer hover:bg-[var(--pf-row-hover)] focus-visible:bg-[var(--pf-row-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                    selected && 'bg-rb-accent-bg hover:bg-rb-accent-bg',
                )}
            >
                {columns.map(col => (
                    <td key={col.key} className={cn('py-3', cellPad, col.align === 'right' && 'text-right', col.className)}>{col.cell(row)}</td>
                ))}
                {onRowClick && (
                    <td className="w-10 py-3 pr-3 text-right align-middle">
                        <ChevronRight className={cn('ml-auto h-4 w-4 transition-colors group-hover:text-foreground', selected ? 'text-rb-accent' : 'text-muted-foreground/60')} aria-hidden="true" />
                    </td>
                )}
            </tr>
            );
        });
    }

    return (
        <div className="min-w-0 overflow-hidden rounded-lg border border-border bg-card shadow-[var(--pf-shadow)]">
            {/* relative: hücrelerdeki sr-only (absolute) yazılar kaydırma kutusunun dışına taşıp sayfayı yana kaydırmasın. */}
            <div className={cn('relative overflow-x-auto transition-opacity', loading && rows && rows.length > 0 && 'opacity-60')} aria-busy={loading}>
                <table className="w-full text-sm tabular-nums" style={{ minWidth }}>
                    <thead>
                        <tr>
                            {columns.map(col => (
                                <th key={col.key} scope="col" className={cn(thClass, col.align === 'right' && 'text-right')}>{col.header}</th>
                            ))}
                            {onRowClick && <th scope="col" className={cn(thClass, 'w-10')}><span className="sr-only">Aç</span></th>}
                        </tr>
                    </thead>
                    <tbody>{body}</tbody>
                </table>
            </div>
            {footer}
        </div>
    );
}

const pagerBtn = 'flex h-9 w-9 items-center justify-center rounded-md border border-border bg-card text-foreground transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-40 sm:h-8 sm:w-8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

export function Pagination({ page, pageSize, total, onPage, onPageSize }: {
    page: number;
    pageSize: number;
    total: number;
    onPage: (page: number) => void;
    onPageSize?: (size: number) => void;
}) {
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    return (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-[var(--pf-head)] px-4 py-2.5 sm:px-5">
            <div className="flex items-center gap-3 text-[13px] text-muted-foreground">
                <span className="tabular-nums">
                    {total === 0 ? '0 kayıt' : <><span className="font-medium text-foreground">{(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)}</span> / {total.toLocaleString('tr-TR')} kayıt</>}
                </span>
                {onPageSize && (
                    <select
                        aria-label="Sayfa başına kayıt"
                        className="h-8 cursor-pointer rounded-md border border-input bg-card px-2 text-[13px] text-foreground focus:outline-none focus:ring-2 focus:ring-ring/40"
                        value={pageSize}
                        onChange={e => onPageSize(Number(e.target.value))}
                    >
                        {[25, 50, 100].map(size => <option key={size} value={size}>{size} / sayfa</option>)}
                    </select>
                )}
            </div>
            <div className="flex items-center gap-1">
                <button type="button" className={pagerBtn} disabled={page <= 1} onClick={() => onPage(1)} aria-label="İlk sayfa"><ChevronsLeft className="h-4 w-4" /></button>
                <button type="button" className={pagerBtn} disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Önceki sayfa"><ChevronLeft className="h-4 w-4" /></button>
                <span className="whitespace-nowrap px-2 text-[13px] tabular-nums text-muted-foreground">Sayfa {page} / {totalPages}</span>
                <button type="button" className={pagerBtn} disabled={page >= totalPages} onClick={() => onPage(page + 1)} aria-label="Sonraki sayfa"><ChevronRight className="h-4 w-4" /></button>
                <button type="button" className={pagerBtn} disabled={page >= totalPages} onClick={() => onPage(totalPages)} aria-label="Son sayfa"><ChevronsRight className="h-4 w-4" /></button>
            </div>
        </div>
    );
}

/** Küçük ikincil düğme (kopyala, indir, kapat). */
export const smallButtonClass =
    'inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-2.5 text-xs font-medium text-foreground shadow-[var(--pf-shadow)] transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

export function CopyButton({ text, label = 'Kopyala', className }: { text: string; label?: string; className?: string }) {
    const [copied, setCopied] = useState(false);
    return (
        <button
            type="button"
            onClick={async () => {
                if (await copyText(text)) {
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                }
            }}
            className={cn(smallButtonClass, className)}
        >
            {copied ? <Check className="h-3.5 w-3.5 text-rb-green" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
            {copied ? 'Kopyalandı' : label}
        </button>
    );
}

/** Tarayıcı confirm() yerine: başlık, açıklama, onay düğmesi; onay sürerken düğmeler kilitli. */
export function ConfirmDialog({
    open, onOpenChange, title, description, confirmLabel, onConfirm, danger, children, confirmDisabled,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    title: string;
    description?: ReactNode;
    confirmLabel: string;
    onConfirm: () => Promise<unknown> | void;
    danger?: boolean;
    children?: ReactNode;
    confirmDisabled?: boolean;
}) {
    const [busy, setBusy] = useState(false);
    return (
        <AlertDialog open={open} onOpenChange={next => { if (!busy) onOpenChange(next); }}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>{title}</AlertDialogTitle>
                    {description && <AlertDialogDescription asChild><div className="space-y-2">{description}</div></AlertDialogDescription>}
                </AlertDialogHeader>
                {children}
                <AlertDialogFooter>
                    <AlertDialogCancel disabled={busy}>Vazgeç</AlertDialogCancel>
                    <AlertDialogAction
                        variant={danger ? 'danger' : 'primary'}
                        disabled={busy || confirmDisabled}
                        onClick={async e => {
                            e.preventDefault();
                            setBusy(true);
                            try {
                                await onConfirm();
                                onOpenChange(false);
                            } catch {
                                // Hata mesajını çağıran gösterir; pencere açık kalır.
                            } finally {
                                setBusy(false);
                            }
                        }}
                    >
                        {busy ? 'İşleniyor...' : confirmLabel}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}

/** Tanım listesi satırı (etiket: değer). */
export function InfoRow({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="grid grid-cols-[minmax(6.5rem,8.5rem)_1fr] gap-3 py-2.5 text-sm">
            <dt className="text-[13px] leading-5 text-muted-foreground">{label}</dt>
            <dd className="min-w-0 break-words text-foreground">{children}</dd>
        </div>
    );
}

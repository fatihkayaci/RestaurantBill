import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import { Check, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Copy, Search, X } from 'lucide-react';
import { copyText } from '../lib/clipboard';
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
    AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { EmptyState, SearchEmptyState } from '@/components/ui/empty-state';
import { PageError } from '@/components/ui/page-state';
import { cn } from '@/lib/utils';

// Platform panelinin ortak parçaları. Görsel dil restoran yönetim ekranlarıyla aynı (rb-* token'ları,
// kart + tablo düzeni, 12 px altı yazı yok).

export const fieldClass =
    'h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring/50 disabled:opacity-60';
export const labelClass = 'mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground';
const thClass = 'px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground whitespace-nowrap first:pl-5';

export function PageHeader({ title, subtitle, actions, back }: {
    title: ReactNode;
    subtitle?: ReactNode;
    actions?: ReactNode;
    back?: { to: string; label: string };
}) {
    return (
        <div className="space-y-2">
            {back && (
                <Link to={back.to} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    {back.label}
                </Link>
            )}
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                    <h1 className="text-2xl font-semibold tracking-tight text-foreground">{title}</h1>
                    {subtitle && <div className="mt-0.5 text-sm text-muted-foreground">{subtitle}</div>}
                </div>
                {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
            </div>
        </div>
    );
}

export function Pill({ className, children, title }: { className?: string; children: ReactNode; title?: string }) {
    return (
        <span title={title} className={cn('inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold', className)}>
            {children}
        </span>
    );
}

export function Card({ title, actions, children, className, bodyClassName }: {
    title?: ReactNode;
    actions?: ReactNode;
    children: ReactNode;
    className?: string;
    bodyClassName?: string;
}) {
    return (
        <section className={cn('rounded-xl border border-border bg-card', className)}>
            {(title || actions) && (
                <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3">
                    {title && <h2 className="text-sm font-semibold text-foreground">{title}</h2>}
                    {actions}
                </header>
            )}
            <div className={cn('p-5', bodyClassName)}>{children}</div>
        </section>
    );
}

export function StatCard({ label, value, hint, icon: Icon, tone = 'neutral', to }: {
    label: string;
    value: ReactNode;
    hint?: ReactNode;
    icon: LucideIcon;
    tone?: 'neutral' | 'green' | 'amber' | 'red' | 'accent';
    to?: string;
}) {
    const toneStyle = {
        neutral: 'bg-rb-neutral-bg text-rb-neutral',
        green: 'bg-rb-green-bg text-rb-green',
        amber: 'bg-rb-amber-bg text-rb-amber',
        red: 'bg-rb-red-bg text-rb-red',
        accent: 'bg-rb-accent-bg text-rb-accent',
    }[tone];
    const body = (
        <>
            <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
                <span aria-hidden="true" className={cn('flex h-8 w-8 items-center justify-center rounded-lg', toneStyle)}>
                    <Icon className="h-4 w-4" />
                </span>
            </div>
            <p className="mt-2 text-[28px] font-bold leading-none tabular-nums text-foreground">{value}</p>
            {hint && <p className="mt-1.5 text-xs text-muted-foreground">{hint}</p>}
        </>
    );
    const base = 'block rounded-xl border border-border bg-card p-4';
    return to
        ? <Link to={to} className={cn(base, 'transition-colors hover:border-rb-gold/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring')}>{body}</Link>
        : <div className={base}>{body}</div>;
}

export function SearchInput({ value, onChange, placeholder, className }: {
    value: string;
    onChange: (value: string) => void;
    placeholder: string;
    className?: string;
}) {
    return (
        <div className={cn('relative w-full sm:w-72', className)}>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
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
                    className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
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
            className={cn(fieldClass, 'w-auto min-w-40 pr-8', className)}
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
        <div role="tablist" aria-label={label} className="inline-flex rounded-lg bg-muted p-1">
            {options.map(o => (
                <button
                    key={o.value}
                    type="button"
                    role="tab"
                    aria-selected={value === o.value}
                    onClick={() => onChange(o.value)}
                    className={cn(
                        'inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                        value === o.value ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
                    )}
                >
                    {o.label}
                </button>
            ))}
        </div>
    );
}

export interface Column<T> {
    key: string;
    header: ReactNode;
    cell: (row: T) => ReactNode;
    className?: string;
}

/**
 * Yoğun liste tablosu: yükleniyor / hata / boş / filtreyle boş durumları tek yerde.
 * Satıra tıklanınca `onRowClick`; satır klavyeyle de açılır (Enter).
 */
export function DataTable<T>({
    columns, rows, rowKey, loading, error, onRetry, onRowClick, empty, filtered, onClearFilters, minWidth = 760, footer,
}: {
    columns: Column<T>[];
    rows: T[] | undefined;
    rowKey: (row: T) => string;
    loading: boolean;
    error?: unknown;
    onRetry?: () => void;
    onRowClick?: (row: T) => void;
    empty: { icon: LucideIcon; title: string; description?: string };
    /** Arama/filtre etkin: boş liste "eşleşen yok" olarak gösterilir. */
    filtered?: boolean;
    onClearFilters?: () => void;
    minWidth?: number;
    footer?: ReactNode;
}) {
    const colSpan = columns.length;
    let body: ReactNode;
    if (error && !loading) {
        body = (
            <tr><td colSpan={colSpan} className="p-4">
                <PageError onRetry={onRetry} className="border-0" />
            </td></tr>
        );
    } else if (!rows || (loading && rows.length === 0)) {
        body = (
            <tr><td colSpan={colSpan} className="px-5 py-12 text-center text-sm text-muted-foreground" role="status">Yükleniyor...</td></tr>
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
        body = rows.map(row => (
            <tr
                key={rowKey(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                onKeyDown={onRowClick ? e => { if (e.key === 'Enter') onRowClick(row); } : undefined}
                tabIndex={onRowClick ? 0 : undefined}
                className={cn(
                    'border-b border-border align-top transition-colors last:border-0',
                    onRowClick && 'cursor-pointer hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none',
                )}
            >
                {columns.map(col => (
                    <td key={col.key} className={cn('px-4 py-3 first:pl-5', col.className)}>{col.cell(row)}</td>
                ))}
            </tr>
        ));
    }

    return (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
            <div className={cn('overflow-x-auto transition-opacity', loading && rows && rows.length > 0 && 'opacity-60')} aria-busy={loading}>
                <table className="w-full text-sm" style={{ minWidth }}>
                    <thead>
                        <tr className="border-b border-border">
                            {columns.map(col => <th key={col.key} scope="col" className={thClass}>{col.header}</th>)}
                        </tr>
                    </thead>
                    <tbody>{body}</tbody>
                </table>
            </div>
            {footer}
        </div>
    );
}

const pagerBtn = 'flex h-9 w-9 items-center justify-center rounded-lg border border-border text-muted-foreground hover:bg-muted/50 disabled:opacity-40 disabled:hover:bg-transparent';

export function Pagination({ page, pageSize, total, onPage, onPageSize }: {
    page: number;
    pageSize: number;
    total: number;
    onPage: (page: number) => void;
    onPageSize?: (size: number) => void;
}) {
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    return (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-3">
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
                <span className="tabular-nums">
                    {total === 0 ? '0 kayıt' : `${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, total)} / ${total.toLocaleString('tr-TR')} kayıt`}
                </span>
                {onPageSize && (
                    <select
                        aria-label="Sayfa başına kayıt"
                        className="rounded-lg border border-border bg-background px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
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
                <span className="whitespace-nowrap px-2 text-xs tabular-nums text-muted-foreground">Sayfa {page} / {totalPages}</span>
                <button type="button" className={pagerBtn} disabled={page >= totalPages} onClick={() => onPage(page + 1)} aria-label="Sonraki sayfa"><ChevronRight className="h-4 w-4" /></button>
                <button type="button" className={pagerBtn} disabled={page >= totalPages} onClick={() => onPage(totalPages)} aria-label="Son sayfa"><ChevronsRight className="h-4 w-4" /></button>
            </div>
        </div>
    );
}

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
            className={cn('inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-foreground hover:bg-muted', className)}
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
        <div className="grid grid-cols-[minmax(7rem,9rem)_1fr] gap-3 py-2 text-sm">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="min-w-0 break-words text-foreground">{children}</dd>
        </div>
    );
}

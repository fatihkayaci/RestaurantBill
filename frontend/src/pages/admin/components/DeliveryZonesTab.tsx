import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ArrowDown, ArrowUp, ChevronRight, X } from 'lucide-react';
import { RbPlus, RbTrash } from '@/components/icons';
import {
    AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { cardVariants } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import {
    DataTable, DataTableCell, DataTableEmptyRow, DataTableHead, DataTableHeader, DataTableRow,
} from '@/components/ui/data-table';
import { Input } from '@/components/ui/input';
import { Modal, ModalHeader } from '@/components/ui/modal';
import { PageError } from '@/components/ui/page-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { onlineOrderingSettingsService } from '@/features/delivery/api/deliveryService';
import type { DeliveryZone, DeliveryZoneInput } from '@/features/delivery/types';
import { getApiErrorMessage } from '@/lib/apiError';
import { formatPrice } from '@/lib/format';
import { useLoader } from '@/lib/useLoader';
import { cn } from '@/lib/utils';
import { useSettingsDirty } from '../settings/settingsTabs';

interface Row extends DeliveryZoneInput {
    id: string;
}

type Field = keyof DeliveryZoneInput;

const EMPTY: DeliveryZoneInput = { name: '', fee: 0, minOrderAmount: 0, estimatedMinutes: 30, isActive: true };

/** Telefondaki düzenleme sayfasında süre için hızlı seçimler. */
const MINUTE_CHIPS = [20, 25, 30, 45] as const;

function toRow(zone: DeliveryZone): Row {
    return {
        id: zone.id, name: zone.name, fee: zone.fee, minOrderAmount: zone.minOrderAmount,
        estimatedMinutes: zone.estimatedMinutes, isActive: zone.isActive,
    };
}

function validate(row: DeliveryZoneInput): string | null {
    if (!row.name.trim()) return 'Bölge adını yazın.';
    if (row.name.trim().length > 80) return 'Bölge adı en fazla 80 karakter olabilir.';
    if (!(row.fee >= 0)) return 'Teslimat ücreti 0 ya da daha büyük olmalı.';
    if (!(row.minOrderAmount >= 0)) return 'En az sipariş tutarı 0 ya da daha büyük olmalı.';
    if (!Number.isInteger(row.estimatedMinutes) || row.estimatedMinutes < 10 || row.estimatedMinutes > 180) return 'Tahmini süre 10–180 dakika arasında olmalı.';
    return null;
}

/** "25" / "12,5"; boş alan "—". */
function num(value: number): string {
    return Number.isFinite(value) ? formatPrice(value) : '—';
}

/** Kaydedilmiş satıra göre değişen alanların okunur açıklaması (alt çubuk için). */
function describeChanges(row: Row, before: Row): string[] {
    const name = before.name || 'Adsız bölge';
    const out: string[] = [];
    if (row.name !== before.name) out.push(`${name} adı → ${row.name.trim() || '(boş)'}`);
    if (row.fee !== before.fee) out.push(`${name} ücreti ${num(before.fee)} ₺ → ${num(row.fee)} ₺`);
    if (row.minOrderAmount !== before.minOrderAmount) out.push(`${name} en az sepeti ${num(before.minOrderAmount)} ₺ → ${num(row.minOrderAmount)} ₺`);
    if (row.estimatedMinutes !== before.estimatedMinutes) out.push(`${name} süresi ${num(before.estimatedMinutes)} → ${num(row.estimatedMinutes)} dk`);
    if (row.isActive !== before.isActive) out.push(`${name} ${row.isActive ? 'açıldı' : 'kapatıldı'}`);
    return out;
}

function zoneSummary(row: DeliveryZoneInput): string {
    const parts = `${num(row.fee)} ₺ teslimat · en az ${num(row.minOrderAmount)} ₺ · ~${num(row.estimatedMinutes)} dk`;
    return row.isActive ? parts : `Kapalı · ${parts}`;
}

// Tablo hücresindeki alan: üzerine gelinene ya da odaklanana kadar düz yazı gibi durur.
const cellInput = 'h-9 w-full rounded-lg border border-transparent bg-transparent px-2.5 text-body text-foreground outline-none transition-colors hover:border-border focus-visible:border-ring focus-visible:bg-card focus-visible:ring-3 focus-visible:ring-ring/30';
const changedCell = 'bg-rb-gold/20 font-semibold';

type Sheet = { mode: 'edit'; id: string } | { mode: 'create' };

interface Props {
    /** Kaydedilmemiş değişiklik var mı: üst sekme, alt sekme değişiminde uyarmak için dinler. */
    onDirtyChange?: (dirty: boolean) => void;
}

// "Teslimat bölgeleri": mahalle listesi. Müşteri önce mahallesini seçer; ücret, en az sipariş tutarı ve tahmini süre
// buradan gelir. Masaüstünde sade tablo: hücreler yerinde düzenlenir, değişen hücre altınla işaretlenir; hepsi alttaki
// tek "Kaydet" çubuğuyla birlikte kaydedilir. Telefonda bölge kartları ve alttan açılan düzenleme sayfası.
// Ekleme ve silme hemen kaydedilir (silme onay ister).
export default function DeliveryZonesTab({ onDirtyChange }: Props) {
    const [saved, setSaved] = useState<Row[] | null>(null);
    const [rows, setRows] = useState<Row[] | null>(null);
    const [saving, setSaving] = useState(false);
    const [busyId, setBusyId] = useState<string | null>(null);
    const [draft, setDraft] = useState<DeliveryZoneInput>(EMPTY);
    const [newRowOpen, setNewRowOpen] = useState(false);
    const [adding, setAdding] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<Row | null>(null);
    const [sheet, setSheet] = useState<Sheet | null>(null);
    const [sheetDraft, setSheetDraft] = useState<DeliveryZoneInput>(EMPTY);
    const [sheetError, setSheetError] = useState<string | null>(null);

    // Yükleme hatası "Henüz bölge yok" gibi görünmesin: hata + Tekrar dene.
    const load = useLoader(async () => {
        const zones = await onlineOrderingSettingsService.getZones();
        const list = [...zones].sort((a, b) => a.sortOrder - b.sortOrder).map(toRow);
        setSaved(list);
        setRows(list);
    });

    const dirty = !!saved && !!rows && JSON.stringify(rows) !== JSON.stringify(saved);
    // Ayarlar sayfası: üst sekme değişiminde ve sayfayı kapatırken uyarır.
    useSettingsDirty('online-zones', dirty);
    useEffect(() => { onDirtyChange?.(dirty); }, [dirty, onDirtyChange]);
    useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);

    const savedById = useMemo(() => new Map((saved ?? []).map(r => [r.id, r])), [saved]);

    const changes = useMemo(() => {
        if (!rows || !saved) return [];
        const list: string[] = [];
        for (const row of rows) {
            const before = savedById.get(row.id);
            if (before) list.push(...describeChanges(row, before));
        }
        if (rows.map(r => r.id).join() !== saved.map(r => r.id).join()) list.push('Sıra değişti');
        return list;
    }, [rows, saved, savedById]);

    const isChanged = (row: Row, field: Field) => {
        const before = savedById.get(row.id);
        return !!before && before[field] !== row[field];
    };

    const edit = (id: string, patch: Partial<DeliveryZoneInput>) =>
        setRows(prev => prev?.map(r => r.id === id ? { ...r, ...patch } : r) ?? prev);

    const move = (index: number, delta: -1 | 1) => {
        setRows(prev => {
            if (!prev) return prev;
            const target = index + delta;
            if (target < 0 || target >= prev.length) return prev;
            const next = [...prev];
            [next[index], next[target]] = [next[target], next[index]];
            return next;
        });
    };

    const saveAll = async () => {
        if (!rows) return;
        for (const row of rows) {
            const error = validate(row);
            if (error) { toast.error(`${row.name.trim() || 'Adsız bölge'}: ${error}`); return; }
        }
        setSaving(true);
        try {
            const result = await onlineOrderingSettingsService.saveZonesBulk(rows.map(r => ({ ...r, name: r.name.trim() })));
            const list = [...result].sort((a, b) => a.sortOrder - b.sortOrder).map(toRow);
            setSaved(list);
            setRows(list);
            toast.success('Teslimat bölgeleri kaydedildi.');
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Bölgeler kaydedilemedi.'));
        } finally {
            setSaving(false);
        }
    };

    const remove = async () => {
        const row = deleteTarget;
        if (!row) return;
        setDeleteTarget(null);
        setBusyId(row.id);
        try {
            await onlineOrderingSettingsService.deleteZone(row.id);
            // Diğer satırlardaki kaydedilmemiş değişiklikler korunur.
            setRows(prev => prev?.filter(r => r.id !== row.id) ?? prev);
            setSaved(prev => prev?.filter(r => r.id !== row.id) ?? prev);
            toast.success(`${savedById.get(row.id)?.name ?? row.name} silindi.`);
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Bölge silinemedi.'));
        } finally {
            setBusyId(null);
        }
    };

    /** Yeni bölge hemen kaydedilir; başarılıysa true. */
    const create = async (input: DeliveryZoneInput): Promise<boolean> => {
        const error = validate(input);
        if (error) { toast.error(error); return false; }
        setAdding(true);
        try {
            const created = toRow(await onlineOrderingSettingsService.createZone({ ...input, name: input.name.trim() }));
            setRows(prev => [...(prev ?? []), created]);
            setSaved(prev => [...(prev ?? []), created]);
            toast.success(`${created.name} eklendi.`);
            return true;
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Bölge eklenemedi.'));
            return false;
        } finally {
            setAdding(false);
        }
    };

    const addFromTable = async () => {
        if (await create(draft)) { setDraft(EMPTY); setNewRowOpen(false); }
    };

    const openEditSheet = (row: Row) => {
        const { id, ...input } = row;
        setSheetDraft(input);
        setSheetError(null);
        setSheet({ mode: 'edit', id });
    };
    const openCreateSheet = () => {
        setSheetDraft(EMPTY);
        setSheetError(null);
        setSheet({ mode: 'create' });
    };
    const editSheet = (patch: Partial<DeliveryZoneInput>) => {
        setSheetDraft(d => ({ ...d, ...patch }));
        setSheetError(null);
    };
    const confirmSheet = async () => {
        if (!sheet) return;
        // Doğrulama hatası pencerede, alanların altında yazılır (yalnız toast değil).
        const error = validate(sheetDraft);
        if (error) { setSheetError(error); return; }
        if (sheet.mode === 'create') {
            if (await create(sheetDraft)) setSheet(null);
            return;
        }
        // Yalnızca yerel satıra uygulanır; kayıt alttaki çubuktan.
        edit(sheet.id, sheetDraft);
        setSheet(null);
    };

    if (load.status === 'error') {
        return (
            <PageError
                title="Teslimat bölgeleri yüklenemedi"
                message={getApiErrorMessage(load.error, 'Bağlantınızı kontrol edip tekrar deneyin.')}
                onRetry={() => void load.reload()}
                retrying={load.refreshing}
            />
        );
    }
    if (!rows) return <Skeleton role="status" aria-label="Yükleniyor" className="h-48 rounded-xl" />;

    // Sayı hücresi: belirgin alan kutusu (bg-field, kenarlık), birim (₺ / dk) kutunun içinde sağda, değer kalın.
    // Kenarlıksız şeffaf hücrede ücret düz soluk yazı gibi okunuyor, değiştirilebildiği anlaşılmıyordu.
    const numberCell = (value: number, onChange: (v: number) => void, label: string, step: number, changed: boolean, unit: string) => (
        <label className={cn(
            'flex h-10 items-center gap-1 rounded-lg border border-input bg-field px-2.5 transition-colors',
            'focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/30',
            changed && changedCell,
        )}>
            <input
                type="number"
                inputMode="decimal"
                min={0}
                step={step}
                value={Number.isFinite(value) ? value : ''}
                onChange={e => onChange(e.target.value === '' ? NaN : Number(e.target.value))}
                aria-label={label}
                className="w-full min-w-10 bg-transparent text-right text-body font-semibold tabular-nums text-foreground outline-none"
            />
            <span className="shrink-0 text-label text-muted-foreground" aria-hidden="true">{unit}</span>
        </label>
    );

    const sheetRowIndex = sheet?.mode === 'edit' ? rows.findIndex(r => r.id === sheet.id) : -1;
    const sheetRow = sheetRowIndex >= 0 ? rows[sheetRowIndex] : null;
    // Pencere açıldığındaki değerden farklıysa dışarı tıklama/Escape kapatmaz.
    const sheetBase: DeliveryZoneInput = sheetRow
        ? { name: sheetRow.name, fee: sheetRow.fee, minOrderAmount: sheetRow.minOrderAmount, estimatedMinutes: sheetRow.estimatedMinutes, isActive: sheetRow.isActive }
        : EMPTY;
    const sheetDirty = JSON.stringify(sheetDraft) !== JSON.stringify(sheetBase);
    const sheetLabel = 'text-xs font-semibold tracking-widest uppercase text-muted-foreground';

    return (
        <div className={cn('space-y-4', dirty && 'pb-24')}>
            <p className="text-label text-muted-foreground">
                Müşteri sipariş verirken önce mahallesini seçer. Listede olmayan mahalleye sipariş verilemez.
            </p>

            {/* Masaüstü: sade tablo */}
            <div className={cn(cardVariants({ padding: 'none' }), 'hidden overflow-hidden md:block')}>
                <DataTable>
                    <DataTableHeader>
                        <DataTableHead className="w-24">Sıra</DataTableHead>
                        <DataTableHead className="px-2">Mahalle</DataTableHead>
                        <DataTableHead className="w-36 px-2">Teslimat ücreti</DataTableHead>
                        <DataTableHead className="w-36 px-2">En az sepet</DataTableHead>
                        <DataTableHead className="w-28 px-2">Süre</DataTableHead>
                        <DataTableHead className="w-20 px-2">Aktif</DataTableHead>
                        <DataTableHead className="w-14"><span className="sr-only">Sil</span></DataTableHead>
                    </DataTableHeader>
                    <tbody>
                        {rows.length === 0 && (
                            <DataTableEmptyRow colSpan={7}>Henüz bölge yok. Aşağıdan ekleyin.</DataTableEmptyRow>
                        )}
                        {rows.map((row, i) => (
                            <DataTableRow key={row.id} variant="static" className={cn(!row.isActive && 'text-muted-foreground')}>
                                <DataTableCell className="py-1.5">
                                    <div className="flex gap-1">
                                        <Button variant="ghost" size="icon-sm" onClick={() => move(i, -1)} disabled={i === 0 || saving} aria-label={`${row.name} yukarı`}
                                            className="text-muted-foreground"><ArrowUp aria-hidden="true" /></Button>
                                        <Button variant="ghost" size="icon-sm" onClick={() => move(i, 1)} disabled={i === rows.length - 1 || saving} aria-label={`${row.name} aşağı`}
                                            className="text-muted-foreground"><ArrowDown aria-hidden="true" /></Button>
                                    </div>
                                </DataTableCell>
                                <DataTableCell className="px-2 py-1.5">
                                    <input value={row.name} maxLength={80} onChange={e => edit(row.id, { name: e.target.value })} aria-label="Bölge adı"
                                        className={cn(cellInput, 'font-semibold', !row.isActive && 'text-muted-foreground', isChanged(row, 'name') && changedCell)} />
                                </DataTableCell>
                                <DataTableCell className="px-2 py-1.5">{numberCell(row.fee, fee => edit(row.id, { fee }), `${row.name} teslimat ücreti`, 0.5, isChanged(row, 'fee'), '₺')}</DataTableCell>
                                <DataTableCell className="px-2 py-1.5">{numberCell(row.minOrderAmount, minOrderAmount => edit(row.id, { minOrderAmount }), `${row.name} en az sipariş`, 1, isChanged(row, 'minOrderAmount'), '₺')}</DataTableCell>
                                <DataTableCell className="px-2 py-1.5">{numberCell(row.estimatedMinutes, estimatedMinutes => edit(row.id, { estimatedMinutes }), `${row.name} tahmini süre`, 5, isChanged(row, 'estimatedMinutes'), 'dk')}</DataTableCell>
                                <DataTableCell className="px-2 py-1.5">
                                    <span className={cn('inline-flex rounded-full p-1', isChanged(row, 'isActive') && changedCell)}>
                                        <Switch checked={row.isActive} disabled={saving} onCheckedChange={isActive => edit(row.id, { isActive })}
                                            aria-label={`${row.name} aktif`} />
                                    </span>
                                </DataTableCell>
                                <DataTableCell className="py-1.5 text-right">
                                    <Button variant="ghost" size="icon" onClick={() => setDeleteTarget(row)} disabled={busyId === row.id || saving} aria-label={`${row.name} sil`}
                                        className="text-muted-foreground hover:bg-rb-red-bg hover:text-rb-red">
                                        <RbTrash aria-hidden="true" />
                                    </Button>
                                </DataTableCell>
                            </DataTableRow>
                        ))}
                    </tbody>
                    <tfoot>
                        {newRowOpen ? (
                            <tr className="border-t border-border bg-muted/40">
                                <DataTableCell className="py-2 text-xs font-semibold text-muted-foreground">Yeni</DataTableCell>
                                <DataTableCell className="px-2 py-2">
                                    <Input size="sm" value={draft.name} maxLength={80} placeholder="ör. Moda" autoFocus
                                        onChange={e => setDraft(d => ({ ...d, name: e.target.value }))}
                                        onKeyDown={e => { if (e.key === 'Enter') void addFromTable(); if (e.key === 'Escape') setNewRowOpen(false); }}
                                        aria-label="Yeni bölge adı" />
                                </DataTableCell>
                                {([['fee', 'Yeni bölge ücreti', 0.5], ['minOrderAmount', 'Yeni bölge en az sipariş', 1], ['estimatedMinutes', 'Yeni bölge tahmini süre', 5]] as const).map(([field, label, step]) => (
                                    <DataTableCell key={field} className="px-2 py-2">
                                        <Input size="sm" type="number" inputMode="decimal" min={0} step={step} aria-label={label}
                                            value={Number.isFinite(draft[field]) ? draft[field] : ''}
                                            onChange={e => setDraft(d => ({ ...d, [field]: e.target.value === '' ? NaN : Number(e.target.value) }))}
                                            onKeyDown={e => { if (e.key === 'Enter') void addFromTable(); }}
                                            className="tabular-nums" />
                                    </DataTableCell>
                                ))}
                                <DataTableCell className="px-2 py-2">
                                    <Switch checked={draft.isActive} onCheckedChange={isActive => setDraft(d => ({ ...d, isActive }))} aria-label="Yeni bölge aktif" />
                                </DataTableCell>
                                <DataTableCell className="py-2">
                                    <div className="flex justify-end gap-1">
                                        <Button variant="secondary" onClick={() => void addFromTable()} loading={adding} className="px-3 font-semibold">
                                            {adding ? 'Ekleniyor…' : 'Ekle'}
                                        </Button>
                                        <Button variant="ghost" size="icon" onClick={() => { setNewRowOpen(false); setDraft(EMPTY); }} aria-label="Vazgeç"
                                            className="text-muted-foreground"><X aria-hidden="true" /></Button>
                                    </div>
                                </DataTableCell>
                            </tr>
                        ) : (
                            <tr className="border-t border-border">
                                <td colSpan={7} className="px-3 py-1">
                                    <Button variant="link" onClick={() => setNewRowOpen(true)} className="min-h-10 px-2 text-body font-semibold">
                                        <RbPlus aria-hidden="true" />Mahalle ekle
                                    </Button>
                                </td>
                            </tr>
                        )}
                    </tfoot>
                </DataTable>
            </div>

            {/* Telefon: bölge kartları; dokununca alttan düzenleme sayfası açılır */}
            <div className="flex flex-col gap-2.5 md:hidden">
                {rows.length === 0 && (
                    <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-body text-muted-foreground">Henüz bölge yok.</p>
                )}
                {rows.map(row => {
                    const changed = (['name', 'fee', 'minOrderAmount', 'estimatedMinutes', 'isActive'] as Field[]).some(f => isChanged(row, f));
                    return (
                        <button key={row.id} type="button" onClick={() => openEditSheet(row)}
                            className={cn(
                                cardVariants({ padding: 'none', interactive: true }),
                                'min-h-16 w-full flex-row items-center gap-3 px-4 py-3 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                                changed && 'border-rb-gold',
                                !row.isActive && 'opacity-60'
                            )}>
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-body font-semibold text-foreground">{row.name || 'Adsız bölge'}</span>
                                <span className="block truncate text-label text-muted-foreground tabular-nums">{zoneSummary(row)}</span>
                            </span>
                            {changed && <span className="text-xs font-semibold text-rb-gold">Değişti</span>}
                            <span className={cn('size-2 shrink-0 rounded-full', row.isActive ? 'bg-rb-green' : 'bg-border')} aria-label={row.isActive ? 'Açık' : 'Kapalı'} />
                            <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                        </button>
                    );
                })}
                <Button variant="secondary" size="touch" onClick={openCreateSheet} className="border-dashed text-muted-foreground hover:text-foreground">
                    <RbPlus aria-hidden="true" />Mahalle ekle
                </Button>
            </div>

            {/* Tek toplu Kaydet çubuğu */}
            {dirty && (
                <div role="status" className="fixed inset-x-3 bottom-3 z-20 flex items-center gap-3 rounded-2xl bg-sidebar px-4 py-3 text-sidebar-foreground shadow-xl md:inset-x-auto md:right-6 md:bottom-6 md:min-w-[440px] md:max-w-[640px]">
                    <span className="min-w-0 flex-1 truncate text-body" title={changes.join('\n')}>
                        {changes.length === 1 ? `1 değişiklik: ${changes[0]}` : `${changes.length} değişiklik`}
                    </span>
                    <Button variant="on-dark" size="lg" onClick={() => setRows(saved)} disabled={saving}
                        className="px-3">Geri al</Button>
                    <Button variant="primary" size="lg" onClick={saveAll} loading={saving} className="rounded-xl px-4 font-semibold">
                        {saving ? 'Kaydediliyor…' : 'Kaydet'}
                    </Button>
                </div>
            )}

            {sheet && (sheet.mode === 'create' || sheetRow) && (
                <Modal onClose={() => setSheet(null)} closeOnOverlay={!adding} dirty={sheetDirty} overlayClassName="z-80 items-end bg-black/55">
                    <div className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-card shadow-xl">
                        <div className="mx-auto mt-3 h-1.5 w-10 shrink-0 rounded-full bg-border" aria-hidden="true" />
                        <ModalHeader
                            title={sheet.mode === 'create' ? 'Mahalle ekle' : (sheetRow?.name || 'Bölge')}
                            onClose={() => setSheet(null)}
                            closeDisabled={adding}
                            className="px-4 pt-3 pb-3"
                        />

                        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-3">
                            <label className="flex flex-col gap-1.5">
                                <span className={sheetLabel}>Mahalle adı</span>
                                <Input size="touch" value={sheetDraft.name} maxLength={80} placeholder="ör. Moda"
                                    onChange={e => editSheet({ name: e.target.value })} />
                            </label>
                            <div className="grid grid-cols-2 gap-3">
                                {([['fee', 'Teslimat ücreti', 0.5], ['minOrderAmount', 'En az sepet', 1]] as const).map(([field, label, step]) => (
                                    <label key={field} className="flex flex-col gap-1.5">
                                        <span className={sheetLabel}>{label} (₺)</span>
                                        <Input size="touch" type="number" inputMode="decimal" min={0} step={step}
                                            value={Number.isFinite(sheetDraft[field]) ? sheetDraft[field] : ''}
                                            onChange={e => editSheet({ [field]: e.target.value === '' ? NaN : Number(e.target.value) })}
                                            className="tabular-nums" />
                                    </label>
                                ))}
                            </div>
                            <div className="flex flex-col gap-1.5">
                                <span className={sheetLabel}>Tahmini süre (dk)</span>
                                <div className="grid grid-cols-5 gap-2">
                                    {MINUTE_CHIPS.map(m => (
                                        <Chip key={m} size="touch" selected={sheetDraft.estimatedMinutes === m} onClick={() => editSheet({ estimatedMinutes: m })}
                                            className="w-full px-0 tabular-nums">
                                            {m}
                                        </Chip>
                                    ))}
                                    <Input size="touch" type="number" inputMode="numeric" min={10} max={180} step={5} aria-label="Tahmini süre (dk)"
                                        value={Number.isFinite(sheetDraft.estimatedMinutes) ? sheetDraft.estimatedMinutes : ''}
                                        onChange={e => editSheet({ estimatedMinutes: e.target.value === '' ? NaN : Number(e.target.value) })}
                                        className="px-2 text-center tabular-nums" />
                                </div>
                            </div>
                            <div className="flex min-h-11 items-center justify-between">
                                <Switch checked={sheetDraft.isActive} onCheckedChange={isActive => editSheet({ isActive })}
                                    buttonClassName="min-h-11"
                                    label={<span className="text-body font-semibold text-foreground">{sheetDraft.isActive ? 'Sitede açık' : 'Kapalı'}</span>} />
                                {sheet.mode === 'edit' && sheetRow && (
                                    <div className="flex gap-2">
                                        <Button variant="secondary" size="icon-touch" onClick={() => move(sheetRowIndex, -1)} disabled={sheetRowIndex === 0} aria-label="Yukarı taşı">
                                            <ArrowUp aria-hidden="true" />
                                        </Button>
                                        <Button variant="secondary" size="icon-touch" onClick={() => move(sheetRowIndex, 1)} disabled={sheetRowIndex === rows.length - 1} aria-label="Aşağı taşı">
                                            <ArrowDown aria-hidden="true" />
                                        </Button>
                                    </div>
                                )}
                            </div>
                            <p className="rounded-lg bg-muted px-3 py-2 text-label text-muted-foreground">
                                Sitede görünecek: “{sheetDraft.name.trim() || 'Mahalle'} için teslimat {num(sheetDraft.fee)} ₺, en az sepet {num(sheetDraft.minOrderAmount)} ₺.”
                            </p>
                            {sheetError && <p role="alert" className="text-label text-rb-red">{sheetError}</p>}
                        </div>

                        <div className="flex shrink-0 flex-col gap-3 border-t border-border bg-card px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
                            <div className="flex gap-2">
                                {sheet.mode === 'edit' && sheetRow && (
                                    <Button variant="destructive" size="touch" onClick={() => { setDeleteTarget(sheetRow); setSheet(null); }} aria-label="Bölgeyi sil"
                                        className="w-12 px-0">
                                        <RbTrash aria-hidden="true" />
                                    </Button>
                                )}
                                <Button variant="primary" size="touch" onClick={() => void confirmSheet()} loading={adding} className="flex-1">
                                    {sheet.mode === 'create' ? (adding ? 'Ekleniyor…' : 'Ekle') : 'Tamam'}
                                </Button>
                            </div>
                            {sheet.mode === 'edit' && (
                                <p className="text-center text-xs text-muted-foreground">Değişiklik alttaki “Kaydet” ile siteye geçer.</p>
                            )}
                        </div>
                    </div>
                </Modal>
            )}

            <AlertDialog open={deleteTarget !== null} onOpenChange={open => !open && setDeleteTarget(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Bölgeyi sil</AlertDialogTitle>
                        <AlertDialogDescription>
                            {deleteTarget && `${savedById.get(deleteTarget.id)?.name ?? deleteTarget.name} bölgesi silinsin mi? Müşteri bu mahalleyi artık seçemez. Açık siparişler etkilenmez.`}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Vazgeç</AlertDialogCancel>
                        <Button variant="danger" onClick={remove}>Sil</Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}

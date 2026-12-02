import { useState } from 'react';
import { toast } from 'sonner';
import axios from 'axios';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input, NativeSelect } from '@/components/ui/input';
import { Modal, ModalBody, ModalFooter, ModalHeader, ModalPanel } from '@/components/ui/modal';
import type { Region } from '@/features/regions/types';
import { cn } from '@/lib/utils';
import { tableService } from '../api/tableService';
import { buildTableNames, nextTableNumber } from '../tableNames';
import type { Table } from '../types';

interface Props {
    tables: Table[];
    regions: Region[];
    /** Sayfada seçili bölge; "Tümü" seçiliyse ilk bölge gelir. */
    defaultRegionId: string | null;
    onClose: () => void;
    /** Masalar eklendikten sonra listeyi yenilemek için. */
    onCreated: () => Promise<void> | void;
}

// Backend sınırlarıyla aynı (BulkCreateTablesCommand.MaxCount, validator).
const MAX_COUNT = 100;
const MAX_PREFIX_LENGTH = 40;
const MAX_START_NUMBER = 9999;
const DEFAULT_PREFIX = 'Masa';

// Masalar sayfasından açılır: bir bölgeye "Masa 1" … "Masa 20" gibi sıralı masaları tek seferde ekler.
export default function BulkTableCreateModal({ tables, regions, defaultRegionId, onClose, onCreated }: Props) {
    const namesInRegion = (id: string) => tables.filter(t => t.regionId === id).map(t => t.name);

    const [initialRegionId] = useState(defaultRegionId ?? regions[0]?.id ?? '');
    const [regionId, setRegionId] = useState(initialRegionId);
    const [prefix, setPrefix] = useState(DEFAULT_PREFIX);
    const [initialStart] = useState(() => String(nextTableNumber(namesInRegion(initialRegionId), DEFAULT_PREFIX)));
    const [startNumber, setStartNumber] = useState(initialStart);
    const [count, setCount] = useState('10');
    // Değiştirilmiş form dışarı tıklama / Escape ile kapanmaz.
    const dirty = regionId !== initialRegionId || prefix !== DEFAULT_PREFIX || startNumber !== initialStart || count !== '10';
    const [saving, setSaving] = useState(false);

    // Bölge ya da ön ek değişince başlangıç, o bölgedeki son numaranın bir fazlasına çekilir.
    const changeRegion = (id: string) => {
        setRegionId(id);
        setStartNumber(String(nextTableNumber(namesInRegion(id), prefix)));
    };
    const changePrefix = (value: string) => {
        setPrefix(value);
        setStartNumber(String(nextTableNumber(namesInRegion(regionId), value)));
    };

    const start = Number(startNumber);
    const total = Number(count);
    // Hata ilgili alanın altında yazılır (aynı sırayla: ilk hatalı alan).
    const errors = {
        region: !regionId ? 'Bölge seçilmelidir.' : null,
        prefix: prefix.trim().length > MAX_PREFIX_LENGTH ? `En fazla ${MAX_PREFIX_LENGTH} karakter.` : null,
        start: !Number.isInteger(start) || start < 1 || start > MAX_START_NUMBER ? `1 ile ${MAX_START_NUMBER} arası.` : null,
        count: !Number.isInteger(total) || total < 1 || total > MAX_COUNT ? `Tek seferde 1 ile ${MAX_COUNT} arası.` : null,
    };
    const error = errors.region ?? errors.prefix ?? errors.start ?? errors.count;

    // Ad eşleşmesi backend'deki gibi birebirdir (aynı bölgede aynı ad).
    const existing = new Set(namesInRegion(regionId));
    const names = error ? [] : buildTableNames(prefix, start, total);
    const skipped = names.filter(name => existing.has(name));
    const toCreate = names.length - skipped.length;

    const handleSubmit = async () => {
        if (error || toCreate === 0) return;
        setSaving(true);
        try {
            const result = await tableService.bulkCreateTables(regionId, prefix.trim(), start, total);
            await onCreated();
            toast.success(`${result.createdNames.length} masa eklendi.`, {
                description: result.skippedNames.length > 0
                    ? `Zaten olduğu için atlandı: ${result.skippedNames.join(', ')}`
                    : undefined,
            });
            onClose();
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                toast.error(err.response?.data?.error ?? err.response?.data?.message ?? 'Masalar eklenemedi.');
            }
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal onClose={onClose} closeOnOverlay={false} dirty={dirty || saving}>
            <ModalPanel size="lg">
                <ModalHeader
                    title="Toplu Masa Ekle"
                    description="Bir bölgeye sıralı numaralı masaları tek seferde ekleyin."
                    onClose={onClose}
                    closeDisabled={saving}
                />
                <ModalBody>
                    <Field label="Bölge" error={errors.region}>
                        <NativeSelect value={regionId} onChange={e => changeRegion(e.target.value)}>
                            <option value="">Bölge seçin</option>
                            {regions.map(r => (
                                <option key={r.id} value={r.id}>{r.name}</option>
                            ))}
                        </NativeSelect>
                    </Field>
                    <div className="grid grid-cols-3 items-start gap-3">
                        <Field label="Ön Ek" error={errors.prefix}>
                            <Input value={prefix} onChange={e => changePrefix(e.target.value)} placeholder={DEFAULT_PREFIX} />
                        </Field>
                        <Field label="Başlangıç" error={errors.start}>
                            <Input
                                type="text"
                                inputMode="numeric"
                                value={startNumber}
                                onChange={e => setStartNumber(e.target.value)}
                                className="tabular-nums"
                            />
                        </Field>
                        <Field label="Adet" error={errors.count}>
                            <Input
                                type="text"
                                inputMode="numeric"
                                value={count}
                                onChange={e => setCount(e.target.value)}
                                className="tabular-nums"
                            />
                        </Field>
                    </div>

                    {!error && (
                        <div className="space-y-2">
                            <p className="text-label text-muted-foreground" aria-live="polite">
                                {names[0]} – {names[names.length - 1]} · <span className="font-semibold text-foreground">{toCreate} masa eklenecek</span>
                                {skipped.length > 0 && ` · ${skipped.length} tanesi zaten var, atlanacak`}
                            </p>
                            <div className="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto rounded-lg border border-border bg-background p-3">
                                {names.map(name => {
                                    const exists = existing.has(name);
                                    return (
                                        <span
                                            key={name}
                                            title={exists ? 'Bu bölgede zaten var, atlanacak' : undefined}
                                            className={cn(
                                                'rounded-md px-2 py-0.5 text-xs font-medium',
                                                exists ? 'bg-muted text-muted-foreground line-through' : 'bg-rb-gold-bg text-foreground'
                                            )}
                                        >
                                            {name}
                                        </span>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </ModalBody>

                <ModalFooter>
                    <Button variant="secondary" size="lg" onClick={onClose} disabled={saving}>İptal</Button>
                    <Button
                        variant="primary"
                        size="lg"
                        onClick={handleSubmit}
                        loading={saving}
                        disabled={error !== null || toCreate === 0}
                    >
                        {saving ? 'Ekleniyor...' : `${toCreate} Masa Ekle`}
                    </Button>
                </ModalFooter>
            </ModalPanel>
        </Modal>
    );
}

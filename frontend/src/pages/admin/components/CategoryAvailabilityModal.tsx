import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Chip, SegmentedControl } from '@/components/ui/chip';
import { Field, FieldGroup } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Modal, ModalBody, ModalFooter, ModalHeader, ModalPanel } from '@/components/ui/modal';
import { categoryService } from '@/features/categories/api/categoryService';
import type { Category } from '@/features/categories/types';
import { getApiErrorMessage } from '@/lib/apiError';

interface Props {
    category: Category;
    onClose: () => void;
    onSaved: () => void;
}

// Gün maskesi: bit 0 = Pazar … bit 6 = Cumartesi (sunucudaki DayOfWeek). Ekranda Pazartesiden başlar.
const DAYS: { bit: number; label: string }[] = [
    { bit: 1, label: 'Pzt' }, { bit: 2, label: 'Sal' }, { bit: 3, label: 'Çar' }, { bit: 4, label: 'Per' },
    { bit: 5, label: 'Cum' }, { bit: 6, label: 'Cmt' }, { bit: 0, label: 'Paz' },
];
const ALL_DAYS = 0b111_1111;
const WEEKDAYS = 0b011_1110;
const WEEKEND = 0b100_0001;

// Kategorinin servis penceresi ("Pide 22:00'ye kadar"): müşteri QR ve online siparişte pencere dışında sipariş
// edilemez; garson ve kasa yalnız uyarı görür. Varsayılan "Her zaman".
export default function CategoryAvailabilityModal({ category, onClose, onSaved }: Props) {
    const hasWindow = category.availableDays != null || !!category.availableFrom || !!category.availableUntil;
    const [always, setAlways] = useState(!hasWindow);
    const [days, setDays] = useState<number>(category.availableDays ?? ALL_DAYS);
    const [from, setFrom] = useState(category.availableFrom ?? '');
    const [until, setUntil] = useState(category.availableUntil ?? '');
    const [saving, setSaving] = useState(false);

    const crossesMidnight = !!from && !!until && until < from;
    const sameTime = !!from && from === until;
    const noDay = days === 0;
    const dirty = always !== !hasWindow || days !== (category.availableDays ?? ALL_DAYS)
        || from !== (category.availableFrom ?? '') || until !== (category.availableUntil ?? '');

    const save = async () => {
        if (!always && (sameTime || noDay)) return;
        setSaving(true);
        try {
            await categoryService.updateCategory(category, always
                ? { days: null, from: null, until: null }
                : { days: days === ALL_DAYS ? null : days, from: from || null, until: until || null });
            toast.success(always ? `${category.name} her zaman sipariş edilebilir.` : `${category.name} servis saatleri kaydedildi.`);
            onSaved();
            onClose();
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Servis saatleri kaydedilemedi.'));
        } finally {
            setSaving(false);
        }
    };

    const preset = (mask: number) => setDays(mask);

    return (
        <Modal onClose={onClose} dirty={dirty}>
            <ModalPanel size="md">
                <ModalHeader
                    title="Servis saatleri"
                    description={`"${category.name}" müşterinin QR ve online siparişinde yalnız bu saatlerde seçilebilir. Garson ve kasa uyarı görür, yine de ekleyebilir.`}
                    onClose={onClose}
                    closeDisabled={saving}
                />
                <ModalBody className="space-y-5">
                    <SegmentedControl
                        label="Servis saatleri"
                        value={always ? 'always' : 'window'}
                        onChange={v => setAlways(v === 'always')}
                        className="grid grid-cols-2"
                        options={[{ value: 'always', label: 'Her zaman' }, { value: 'window', label: 'Belirli saatler' }]}
                    />

                    {!always && (
                        <div className="space-y-4">
                            <FieldGroup legend="Günler" error={noDay ? 'En az bir gün seçin.' : undefined} className="space-y-2">
                                <div className="flex flex-wrap gap-2">
                                    {DAYS.map(d => {
                                        const on = (days & (1 << d.bit)) !== 0;
                                        return (
                                            <Chip key={d.bit} selected={on} onClick={() => setDays(days ^ (1 << d.bit))} className="min-w-11">
                                                {d.label}
                                            </Chip>
                                        );
                                    })}
                                </div>
                                <div className="flex flex-wrap gap-x-4 gap-y-1">
                                    <Button variant="link" size="sm" className="px-0 text-label" onClick={() => preset(ALL_DAYS)}>Her gün</Button>
                                    <Button variant="link" size="sm" className="px-0 text-label" onClick={() => preset(WEEKDAYS)}>Hafta içi</Button>
                                    <Button variant="link" size="sm" className="px-0 text-label" onClick={() => preset(WEEKEND)}>Hafta sonu</Button>
                                </div>
                            </FieldGroup>

                            <div className="grid grid-cols-2 gap-3">
                                <Field label="Başlangıç">
                                    <Input type="time" value={from} onChange={e => setFrom(e.target.value)} />
                                </Field>
                                <Field label="Bitiş" error={sameTime ? 'Başlangıç ve bitiş aynı olamaz.' : undefined}>
                                    <Input type="time" value={until} onChange={e => setUntil(e.target.value)} />
                                </Field>
                            </div>
                            {!sameTime && (
                                <p className="text-label text-muted-foreground">
                                    {crossesMidnight
                                        ? `Gece yarısını aşar: ${from}'dan ertesi gün ${until}'a kadar (başladığı güne sayılır).`
                                        : "Yalnız bitiş: gün başından o saate kadar (ör. pide fırını 22:00'de kapanır). Yalnız başlangıç: o saatten gün sonuna."}
                                </p>
                            )}
                        </div>
                    )}
                </ModalBody>
                <ModalFooter>
                    <Button variant="secondary" size="lg" onClick={onClose} disabled={saving}>Vazgeç</Button>
                    <Button variant="primary" size="lg" onClick={() => void save()} loading={saving} disabled={!always && (sameTime || noDay)}>
                        Kaydet
                    </Button>
                </ModalFooter>
            </ModalPanel>
        </Modal>
    );
}

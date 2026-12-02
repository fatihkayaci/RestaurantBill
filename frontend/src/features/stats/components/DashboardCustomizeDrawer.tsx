import { useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { toast } from 'sonner';
import { Modal, ModalBody, ModalFooter, ModalHeader } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { SwitchTrack } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { statsService } from '../api/statsService';
import type { DashboardCardId } from '../types';
import { ALL_CARDS, CARD_META } from '../dashboardCards';

interface Props {
    cards: DashboardCardId[];
    onSaved: (cards: DashboardCardId[]) => void;
    onClose: () => void;
}

// Genel Bakış'ı düzenleme çekmecesi: kart aç/kapat ve sırala. Ayar kullanıcının hesabına kaydedilir.
export default function DashboardCustomizeDrawer({ cards, onSaved, onClose }: Props) {
    const [draft, setDraft] = useState<DashboardCardId[]>(cards);
    const [saving, setSaving] = useState(false);
    const hidden = ALL_CARDS.filter(id => !draft.includes(id));

    const move = (id: DashboardCardId, delta: number) => {
        setDraft(prev => {
            const i = prev.indexOf(id);
            const j = i + delta;
            if (j < 0 || j >= prev.length) return prev;
            const next = [...prev];
            [next[i], next[j]] = [next[j], next[i]];
            return next;
        });
    };
    const toggle = (id: DashboardCardId) =>
        setDraft(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));

    const save = async () => {
        setSaving(true);
        try {
            // Varsayılanla aynıysa null gönderilir: katalog ileride değişince kullanıcı yeni varsayılanı alır.
            const isDefault = draft.length === ALL_CARDS.length && draft.every((id, i) => id === ALL_CARDS[i]);
            const saved = await statsService.saveDashboardLayout(isDefault ? null : draft);
            onSaved(saved);
            toast.success('Panel kaydedildi.');
            onClose();
        } catch {
            toast.error('Panel kaydedilemedi.');
            setSaving(false);
        }
    };

    const dirty = draft.length !== cards.length || draft.some((id, i) => id !== cards[i]);
    const focusRing = 'outline-none focus-visible:ring-3 focus-visible:ring-ring/50';

    return (
        <Modal onClose={onClose} dirty={dirty} overlayClassName="items-stretch justify-end">
            <div className="flex h-full w-full max-w-md flex-col bg-card shadow-xl animate-in slide-in-from-right duration-200">
                <ModalHeader
                    title="Paneli düzenle"
                    description="Kartları açıp kapatın, okla sıralayın. Ayar hesabınıza kaydedilir; her cihazda aynı görünür."
                    onClose={onClose}
                    closeDisabled={saving}
                    className="pt-6"
                />

                <ModalBody className="space-y-5 py-4">
                    <section className="space-y-2">
                        <h3 className="text-label font-semibold text-muted-foreground">Panelde · {draft.length}</h3>
                        {draft.length === 0 && (
                            <p className="rounded-xl border border-dashed border-border px-3 py-4 text-center text-body text-muted-foreground">Hiç kart seçili değil.</p>
                        )}
                        {draft.map((id, i) => (
                            <div key={id} className="flex min-h-15 items-center gap-2 rounded-xl border border-border bg-background py-2 pr-2 pl-3">
                                <span className="flex min-w-0 flex-1 flex-col">
                                    <span className="text-body font-semibold text-foreground">{CARD_META[id].title}</span>
                                    <span className="truncate text-xs text-muted-foreground">{CARD_META[id].hint}</span>
                                </span>
                                <Button variant="secondary" size="icon" aria-label={`${CARD_META[id].title} yukarı taşı`} disabled={i === 0} onClick={() => move(id, -1)}>
                                    <ArrowUp aria-hidden="true" />
                                </Button>
                                <Button variant="secondary" size="icon" aria-label={`${CARD_META[id].title} aşağı taşı`} disabled={i === draft.length - 1} onClick={() => move(id, 1)}>
                                    <ArrowDown aria-hidden="true" />
                                </Button>
                                <button type="button" role="switch" aria-checked="true" aria-label={`${CARD_META[id].title} gizle`} onClick={() => toggle(id)} className={cn('flex h-11 items-center rounded-lg px-1', focusRing)}>
                                    <SwitchTrack checked />
                                </button>
                            </div>
                        ))}
                    </section>

                    {hidden.length > 0 && (
                        <section className="space-y-2">
                            <h3 className="text-label font-semibold text-muted-foreground">Eklenebilir kartlar</h3>
                            {hidden.map(id => (
                                <div key={id} className="flex min-h-15 items-center gap-2 rounded-xl border border-dashed border-border py-2 pr-2 pl-3">
                                    <span className="flex min-w-0 flex-1 flex-col">
                                        <span className="text-body font-semibold text-foreground">{CARD_META[id].title}</span>
                                        <span className="truncate text-xs text-muted-foreground">{CARD_META[id].hint}</span>
                                    </span>
                                    <button type="button" role="switch" aria-checked="false" aria-label={`${CARD_META[id].title} ekle`} onClick={() => toggle(id)} className={cn('flex h-11 items-center rounded-lg px-1', focusRing)}>
                                        <SwitchTrack checked={false} />
                                    </button>
                                </div>
                            ))}
                        </section>
                    )}
                </ModalBody>

                <ModalFooter className="grid grid-cols-2 sm:grid sm:gap-2">
                    <Button variant="secondary" size="lg" onClick={() => setDraft([...ALL_CARDS])}>
                        Varsayılana dön
                    </Button>
                    <Button variant="primary" size="lg" onClick={save} loading={saving}>
                        Kaydet
                    </Button>
                </ModalFooter>
            </div>
        </Modal>
    );
}

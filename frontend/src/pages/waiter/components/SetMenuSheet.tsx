import { useState } from 'react';
import type { SetMenu } from '@/features/setMenus/types';
import { formatPrice } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { choiceSlots, isComplete, presetSelections, setUnitPrice, type Selections, type SetCartLine } from '../setMenuCart';
import BottomSheet from './BottomSheet';

interface Props {
    setMenu: SetMenu;
    /** Düzenlenen sepet satırı; null ise yeni satır eklenir. */
    line: SetCartLine | null;
    /** Düzenlemede her değişiklik hemen satıra yazılır. */
    onChange: (selections: Selections, note: string) => void;
    /** Yeni satır: seçimler tamamlanınca sepete ekler. */
    onAdd: (selections: Selections, note: string) => void;
    onClose: () => void;
}

// Menü seçim penceresi (alttan). Sabit bölümler yalnızca gösterilir; seçmeli bölümlerde seçenekler büyük
// düğmelerdir, ek ücret "+10 ₺" olarak yazar, satış dışı ürün seçilemez.
// Menüde tek seçmeli bölüm varsa seçime dokunmak yeter: pencere kapanır (yeni satırsa sepete eklenir).
export default function SetMenuSheet({ setMenu, line, onChange, onAdd, onClose }: Props) {
    const [selections, setSelections] = useState<Selections>(() => line?.selections ?? presetSelections(setMenu));
    const [note, setNote] = useState(line?.note ?? '');
    const slots = choiceSlots(setMenu);
    const fixedNames = setMenu.slots.filter(slot => slot.isFixed).map(slot => slot.options[0]?.productName);
    const complete = isComplete(setMenu, selections);

    const pick = (slotId: string, productId: string) => {
        const next = { ...selections, [slotId]: productId };
        setSelections(next);
        if (line) onChange(next, note);
        if (slots.length === 1) {
            if (!line) onAdd(next, note);
            onClose();
        }
    };

    const changeNote = (text: string) => {
        setNote(text);
        if (line) onChange(selections, text);
    };

    const confirm = () => {
        if (!line) onAdd(selections, note);
        onClose();
    };

    return (
        <BottomSheet
            label={`${setMenu.name} seçimleri`}
            onClose={onClose}
            footer={(
                <Button
                    variant="primary"
                    size="touch-lg"
                    onClick={confirm}
                    disabled={!line && !complete}
                    className="w-full justify-between px-5 font-bold"
                >
                    <span>{line ? 'Tamam' : complete ? 'Sepete ekle' : 'Seçim yapın'}</span>
                    <span className="tabular-nums">{formatPrice(setUnitPrice(setMenu, selections))} ₺</span>
                </Button>
            )}
        >
            <div className="flex flex-col gap-4 px-1.5 pb-1">
                <div>
                    <h3 className="font-serif text-heading font-bold text-foreground">{setMenu.name}</h3>
                    {fixedNames.length > 0 && <p className="text-body text-muted-foreground">İçinde: {fixedNames.join(' · ')}</p>}
                </div>

                {slots.map(slot => (
                    <fieldset key={slot.id} className="flex flex-col gap-2">
                        <legend className="mb-2 text-label font-bold text-muted-foreground">{slot.name}</legend>
                        <div className="grid grid-cols-2 gap-2">
                            {slot.options.map(option => {
                                const selected = selections[slot.id] === option.productId;
                                return (
                                    <button
                                        key={option.productId}
                                        type="button"
                                        aria-pressed={selected}
                                        disabled={!option.isProductActive}
                                        onClick={() => pick(slot.id, option.productId)}
                                        className={cn(
                                            'flex min-h-14 flex-col items-start justify-center rounded-xl border px-3.5 py-2 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-40',
                                            selected ? 'border-selected bg-selected text-selected-foreground' : 'border-border bg-card text-foreground hover:bg-muted',
                                        )}
                                    >
                                        <span className="text-body font-semibold">{option.productName}</span>
                                        {!option.isProductActive ? (
                                            <span className="text-label opacity-80">satış dışı</span>
                                        ) : option.surcharge > 0 && (
                                            <span className="text-label font-semibold tabular-nums opacity-80">+{formatPrice(option.surcharge)} ₺</span>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    </fieldset>
                ))}

                <Input
                    size="touch"
                    value={note}
                    onChange={e => changeNote(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                    maxLength={200}
                    placeholder="Not yaz (ör. acısız)"
                    aria-label={`${setMenu.name} notu`}
                />
            </div>
        </BottomSheet>
    );
}

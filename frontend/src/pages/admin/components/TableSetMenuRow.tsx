import { Minus, Plus } from 'lucide-react';
import { RbPlus, RbUtensils } from '@/components/icons';
import { Button } from '@/components/ui/button';
import type { SetMenu } from '@/features/setMenus/types';
import { formatPrice } from '@/lib/format';
import { choiceSlots, setLineSummary, setUnitPrice, type SetCartLine } from '../../waiter/setMenuCart';

interface Props {
    setMenu: SetMenu;
    /** Bu menünün sepet satırları (boşsa menü sepette değil). */
    lines: SetCartLine[];
    onAdd: () => void;
    onRemove: () => void;
    /** Satırın seçimlerini ve notunu düzenleme penceresi. */
    onEdit: (lineId: string) => void;
    /** Aynı menüden farklı seçimli yeni satır (ör. 1 Ayranlı + 1 Kolalı). */
    onAddDifferent: () => void;
}

// Masalar · masa paneli ürün listesinde bir menü ("Adana Menü"). Ürün satırıyla aynı düzen (görsel, ad, fiyat, −/+);
// sepetteyken her menü satırı seçimleriyle ("1× Kola · acısız") altta listelenir, dokununca seçim penceresi açılır.
// Davranış garson ekranındaki SetMenuRow ile aynı.
export default function TableSetMenuRow({ setMenu, lines, onAdd, onRemove, onEdit, onAddDifferent }: Props) {
    const qty = lines.reduce((sum, l) => sum + l.quantity, 0);
    const hasChoices = choiceSlots(setMenu).length > 0;
    // "Adana Kebap + İçecek + Patates": sabit bölümde ürün, seçmeli bölümde bölümün adı.
    const contents = setMenu.slots.map(slot => (slot.isFixed ? slot.options[0]?.productName : slot.name)).join(' + ');

    return (
        <div className="flex items-start justify-between gap-3 py-3.5 border-b border-border last:border-0">
            <div className="min-w-0 flex-1">
                <div className="flex items-center gap-3 min-w-0">
                    {setMenu.imageUrl ? (
                        <img src={setMenu.imageUrl} alt="" loading="lazy" className="h-12 w-12 rounded-lg object-cover shrink-0" />
                    ) : (
                        <span className="h-12 w-12 rounded-lg bg-rb-gold-bg text-rb-gold flex items-center justify-center shrink-0" aria-hidden="true">
                            <RbUtensils className="h-5 w-5" />
                        </span>
                    )}
                    <span className="min-w-0">
                        <span className="block text-body font-medium text-foreground truncate">{setMenu.name}</span>
                        <span className="mt-0.5 block truncate text-label text-muted-foreground">
                            <span className="tabular-nums">{formatPrice(setMenu.price)} ₺</span>
                            {contents && <> · {contents}</>}
                        </span>
                    </span>
                </div>
                {qty > 0 && (
                    <ul className="mt-1.5 ml-15 flex flex-col">
                        {lines.map(line => (
                            <li key={line.id}>
                                <button
                                    type="button"
                                    onClick={() => onEdit(line.id)}
                                    aria-label={`${setMenu.name}: ${line.quantity} adet, ${setLineSummary(setMenu, line) || 'seçimsiz'}. ${hasChoices ? 'Seçimleri değiştir' : 'Not ekle'}`}
                                    className="flex w-full min-w-0 items-center gap-2 rounded-sm py-1 text-left text-xs outline-none pointer-coarse:min-h-11 focus-visible:ring-3 focus-visible:ring-ring/50"
                                >
                                    <span className="min-w-0 flex-1 truncate text-foreground">
                                        <span className="font-bold tabular-nums">{line.quantity}×</span>{' '}
                                        {setLineSummary(setMenu, line) || 'Seçimsiz'}
                                        <span className="ml-1.5 tabular-nums text-muted-foreground">{formatPrice(setUnitPrice(setMenu, line.selections))} ₺</span>
                                    </span>
                                    <span className="shrink-0 font-semibold text-rb-gold">{hasChoices ? 'Değiştir' : 'Not'}</span>
                                </button>
                            </li>
                        ))}
                        {hasChoices && (
                            <li>
                                <button
                                    type="button"
                                    onClick={onAddDifferent}
                                    className="flex items-center gap-1 rounded-sm py-1 text-left text-xs text-muted-foreground outline-none hover:text-foreground pointer-coarse:min-h-11 focus-visible:ring-3 focus-visible:ring-ring/50"
                                >
                                    <RbPlus className="size-3.5" aria-hidden="true" />
                                    Farklı seçimle ekle
                                </button>
                            </li>
                        )}
                    </ul>
                )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
                {qty > 0 && (
                    <>
                        <Button
                            variant="secondary"
                            size="icon-touch"
                            onClick={onRemove}
                            aria-label={`${setMenu.name} adedini azalt`}
                            className="rounded-full text-muted-foreground"
                        >
                            <Minus className="size-4" aria-hidden="true" />
                        </Button>
                        <span aria-live="polite" className="w-5 text-center text-body font-bold tabular-nums text-foreground">{qty}</span>
                    </>
                )}
                {/* Ekle: ikincil (dolu altın yalnız "Siparişi Gönder"). */}
                <Button
                    variant="secondary"
                    size="icon-touch"
                    onClick={onAdd}
                    aria-label={`${setMenu.name} ekle`}
                    className="rounded-full border-rb-gold/50 bg-rb-gold-bg text-rb-gold hover:bg-rb-gold-bg/70"
                >
                    <Plus aria-hidden="true" />
                </Button>
            </div>
        </div>
    );
}

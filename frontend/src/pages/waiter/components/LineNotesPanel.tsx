import { Minus, Plus } from 'lucide-react';
import { RbPlus } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { Input } from '@/components/ui/input';
import type { CartLine } from '../orderCart';

export interface LineNoteActions {
    onLineQuantity: (lineId: string, delta: number) => void;
    onToggleChip: (lineId: string, chip: string) => void;
    onLineText: (lineId: string, text: string) => void;
    onAddSeparate: () => void;
}

interface Props extends LineNoteActions {
    productName: string;
    lines: CartLine[];
    quickNotes: string[];
}

// Ürün satırının "Not" paneli: her sepet satırı için hızlı not çipleri ve serbest not.
// "Ayrı notla ekle" aynı üründen farklı notlu ikinci bir satır açar (ör. 1 acılı + 1 acısız).
export default function LineNotesPanel({
    productName, lines, quickNotes, onLineQuantity, onToggleChip, onLineText, onAddSeparate,
}: Props) {
    const multiple = lines.length > 1;
    return (
        <div className="flex flex-col gap-3 border-t border-border pt-2.5">
            {lines.map((line, index) => (
                <div key={line.id} className="flex flex-col gap-2">
                    {multiple && (
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-label font-semibold text-muted-foreground">{index + 1}. satır · <span className="tabular-nums">{line.quantity}</span> adet</span>
                            <div className="flex items-center gap-2">
                                <Button
                                    variant="secondary"
                                    size="icon-touch"
                                    onClick={() => onLineQuantity(line.id, -1)}
                                    aria-label={`${productName} ${index + 1}. satırı azalt`}
                                    className="size-12 rounded-full"
                                >
                                    <Minus strokeWidth={2.4} aria-hidden="true" />
                                </Button>
                                <Button
                                    variant="secondary"
                                    size="icon-touch"
                                    onClick={() => onLineQuantity(line.id, 1)}
                                    aria-label={`${productName} ${index + 1}. satırı artır`}
                                    className="size-12 rounded-full"
                                >
                                    <Plus strokeWidth={2.4} aria-hidden="true" />
                                </Button>
                            </div>
                        </div>
                    )}
                    {quickNotes.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                            {quickNotes.map(chip => (
                                <Chip key={chip} size="touch" selected={line.chips.includes(chip)} onClick={() => onToggleChip(line.id, chip)}>
                                    {chip}
                                </Chip>
                            ))}
                        </div>
                    )}
                    <Input
                        size="touch"
                        value={line.text}
                        onChange={e => onLineText(line.id, e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                        maxLength={200}
                        placeholder="Not yaz (ör. az tuzlu)"
                        aria-label={multiple ? `${productName} ${index + 1}. satır notu` : `${productName} notu`}
                    />
                </div>
            ))}
            <Button variant="secondary" onClick={onAddSeparate} className="h-11 self-start rounded-full border-dashed px-4 text-body font-semibold text-muted-foreground">
                <RbPlus aria-hidden="true" />Ayrı notla 1 tane daha
            </Button>
        </div>
    );
}

import { Chip } from '@/components/ui/chip';

interface Props {
    options: { id: string; name: string }[];
    selectedId: string;
    onSelect: (id: string) => void;
}

// Ürün ekleme ekranındaki yatay kayan kategori çipleri (44 px, seçili = koyu dolgu).
export default function CategoryChips({ options, selectedId, onSelect }: Props) {
    return (
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5" style={{ scrollbarWidth: 'none' }}>
            {options.map(option => (
                <Chip key={option.id} size="touch" selected={selectedId === option.id} onClick={() => onSelect(option.id)}>
                    {option.name}
                </Chip>
            ))}
        </div>
    );
}

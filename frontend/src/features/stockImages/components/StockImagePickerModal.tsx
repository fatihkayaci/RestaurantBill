import { useState } from 'react';
import { ImageOff } from 'lucide-react';
import { RbSearch } from '@/components/icons';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Modal, ModalHeader, ModalPanel } from '@/components/ui/modal';
import { PageError } from '@/components/ui/page-state';
import { Skeleton } from '@/components/ui/skeleton';
import type { StockImage } from '../api/stockImageService';
import { useStockImageSearch } from '../useStockImageSearch';

interface StockImagePickerModalProps {
    /** Ürün/menü adı: arama kutusu bununla dolu açılır, eşleşenler hemen görünür. */
    initialQuery: string;
    onClose: () => void;
    onSelect: (image: StockImage) => void;
}

const FOOD = { scope: 'food' } as const;

// "Hazır görsellerden seç": ortak kütüphaneden fotoğraf seçer. Seçim kaydedilene kadar yalnızca önizlemedir;
// kaydetme ürün/menü düzenleyicisinde yapılır (yeni kayıtta oluşturduktan sonra).
export default function StockImagePickerModal({ initialQuery, onClose, onSelect }: StockImagePickerModalProps) {
    const [query, setQuery] = useState(initialQuery.trim());
    // Ürün ve menüler: yemek/içecek fotoğrafları (mekân grupları hariç).
    const { state, retry } = useStockImageSearch(query, FOOD);

    return (
        <Modal onClose={onClose} overlayClassName="bg-black/40 backdrop-blur-sm">
            <ModalPanel size="xl" className="sm:max-h-[85vh]">
                <ModalHeader
                    title="Hazır görsellerden seç"
                    description={'Hazır görseller örnek fotoğraflardır; müşteriye "Temsili görsel" etiketiyle gösterilir.'}
                    onClose={onClose}
                />

                <div className="shrink-0 border-b border-border px-6 py-4">
                    <label htmlFor="stock-image-search" className="sr-only">Görsel ara</label>
                    <div className="relative">
                        <RbSearch className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                        <Input
                            id="stock-image-search"
                            type="search"
                            className="pl-9"
                            placeholder="Ara: adana, çay, lahmacun…"
                            value={query}
                            onChange={e => setQuery(e.target.value)}
                            autoFocus
                        />
                    </div>
                </div>

                <div className="min-h-60 flex-1 overflow-y-auto px-6 py-5" aria-live="polite" aria-busy={state.status === 'loading'}>
                    {state.status === 'loading' && (
                        <div role="status" aria-label="Yükleniyor" className="grid grid-cols-3 gap-3 sm:grid-cols-4">
                            {Array.from({ length: 8 }, (_, i) => (
                                <div key={i} className="space-y-1.5">
                                    <Skeleton className="aspect-square w-full" />
                                    <Skeleton className="h-3 w-2/3" />
                                </div>
                            ))}
                        </div>
                    )}

                    {state.status === 'error' && (
                        <PageError title="Hazır görseller yüklenemedi" message={state.message} onRetry={retry} />
                    )}

                    {state.status === 'ready' && state.items.length === 0 && (
                        <EmptyState bare icon={ImageOff} title="Henüz hazır görsel yok" />
                    )}

                    {state.status === 'ready' && state.items.length > 0 && (
                        <>
                            {state.noMatch && (
                                <p className="mb-3 text-label text-muted-foreground">
                                    "{query.trim()}" için eşleşen görsel bulunamadı. Tüm hazır görseller:
                                </p>
                            )}
                            <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
                                {state.items.map(image => (
                                    <li key={image.id}>
                                        <button
                                            type="button"
                                            onClick={() => onSelect(image)}
                                            title={image.group ? `${image.title} · ${image.group}` : image.title}
                                            className="group block w-full rounded-md text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                                        >
                                            <span className="block aspect-square w-full overflow-hidden rounded-md border border-border bg-muted">
                                                <img src={image.url} alt="" loading="lazy"
                                                    className="size-full object-cover transition-transform group-hover:scale-105 motion-reduce:transition-none" />
                                            </span>
                                            <span className="mt-1.5 block truncate text-xs font-medium text-foreground">{image.title}</span>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        </>
                    )}
                </div>
            </ModalPanel>
        </Modal>
    );
}

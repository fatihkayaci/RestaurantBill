import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Crop, Image as ImageIcon, Images, Upload } from 'lucide-react';
import { RbTrash } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Field, FieldGroup } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Modal, ModalBody, ModalFooter, ModalHeader, ModalPanel } from '@/components/ui/modal';
import { categoryService } from '@/features/categories/api/categoryService';
import type { Category } from '@/features/categories/types';
import ImageCropModal from '@/features/products/components/ImageCropModal';
import StockImagePickerModal from '@/features/stockImages/components/StockImagePickerModal';
import type { StockImage } from '@/features/stockImages/api/stockImageService';
import { getApiErrorMessage } from '@/lib/apiError';

interface Props {
    /** null: yeni kategori. */
    category: Category | null;
    onClose: () => void;
    /** Kaydedince güncel kategori listesiyle çağrılır. */
    onSaved: (categories: Category[]) => void;
}

// Kategori ekle/düzenle: ad ve kapak görseli. Kapak görseli site, QR menü ve online siparişte kategorinin kapağıdır;
// yoksa kategorinin fotoğraflı ilk ürünü kullanılır. Görsel ürün penceresindeki gibi kaydedince uygulanır
// (yeni kategoride kategori oluşturulduktan sonra).
export default function CategoryEditorModal({ category, onClose, onSaved }: Props) {
    const [name, setName] = useState(category?.name ?? '');
    const [nameError, setNameError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [cropSource, setCropSource] = useState<{ src: string; revokeOnClose: boolean } | null>(null);
    const [pendingImage, setPendingImage] = useState<{ blob: Blob; previewUrl: string } | null>(null);
    const [pendingStock, setPendingStock] = useState<StockImage | null>(null);
    // Kayıtlı görseli kaldır: kaydedince uygulanır.
    const [removeSaved, setRemoveSaved] = useState(false);
    const [isStockPickerOpen, setIsStockPickerOpen] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const savedImage = removeSaved ? '' : category?.imageUrl ?? '';
    const imageSrc = pendingImage?.previewUrl ?? pendingStock?.url ?? savedImage;
    const dirty = saving || name.trim() !== (category?.name ?? '') || pendingImage !== null || pendingStock !== null || removeSaved;

    const clearPending = () => {
        setPendingImage(prev => {
            if (prev) URL.revokeObjectURL(prev.previewUrl);
            return null;
        });
        setPendingStock(null);
    };

    const close = () => {
        if (saving) return;
        clearPending();
        onClose();
    };

    const closeCropModal = () => setCropSource(prev => {
        if (prev?.revokeOnClose) URL.revokeObjectURL(prev.src);
        return null;
    });

    const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (file) setCropSource({ src: URL.createObjectURL(file), revokeOnClose: true });
    };

    const handleCropConfirm = (blob: Blob) => {
        setPendingImage(prev => {
            if (prev) URL.revokeObjectURL(prev.previewUrl);
            return { blob, previewUrl: URL.createObjectURL(blob) };
        });
        setPendingStock(null);
        closeCropModal();
    };

    const handleStockSelected = (image: StockImage) => {
        clearPending();
        setPendingStock(image);
        setIsStockPickerOpen(false);
    };

    // Bekleyen seçim varsa onu geri alır; yoksa kayıtlı görseli kaldırmak üzere işaretler.
    const handleRemove = () => {
        if (pendingImage || pendingStock) clearPending();
        else setRemoveSaved(true);
    };

    const save = async () => {
        const trimmed = name.trim();
        if (!trimmed) {
            setNameError('Kategori adı boş olamaz.');
            return;
        }
        setSaving(true);
        try {
            if (category) {
                if (trimmed !== category.name) await categoryService.updateCategory({ ...category, name: trimmed });
            } else {
                await categoryService.createCategory(trimmed, null);
            }
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Kategori kaydedilemedi.'));
            setSaving(false);
            return;
        }

        try {
            let list = await categoryService.getCategories();
            // Yeni kategori: ad şubede tektir, oluşturulanı adıyla buluruz (ürün akışındaki gibi).
            const id = category?.id ?? list.find(c => c.name === trimmed)?.id;
            const imageChange = pendingImage !== null || pendingStock !== null || (removeSaved && !!category?.imageUrl);
            if (id && imageChange) {
                try {
                    if (pendingImage) await categoryService.uploadImage(id, pendingImage.blob);
                    else if (pendingStock) await categoryService.setStockImage(id, pendingStock.id);
                    else await categoryService.removeImage(id);
                } catch (err) {
                    toast.error(getApiErrorMessage(err, category
                        ? 'Kategori görseli kaydedilemedi.'
                        : 'Kategori eklendi ama görsel kaydedilemedi. Kategoriyi düzenleyerek tekrar deneyebilirsiniz.'));
                }
                list = await categoryService.getCategories();
            }
            clearPending();
            onSaved(list);
            onClose();
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Kategoriler yenilenemedi; sayfayı yenileyin.'));
            setSaving(false);
        }
    };

    return (
        <>
            <Modal onClose={close} dirty={dirty}>
                <ModalPanel size="md">
                    <ModalHeader title={category ? 'Kategoriyi düzenle' : 'Kategori ekle'} onClose={close} closeDisabled={saving} />
                    <ModalBody className="space-y-5">
                        <Field label="Kategori adı" required error={nameError}>
                            <Input
                                placeholder="Yöresel lezzetler"
                                value={name}
                                onChange={e => { setName(e.target.value); setNameError(null); }}
                                onKeyDown={e => { if (e.key === 'Enter') void save(); }}
                                autoFocus
                            />
                        </Field>

                        <FieldGroup
                            legend="Kapak görseli"
                            hint="Sitede, QR menüde ve online siparişte kategorinin kapağı. Görsel yoksa kategorinin fotoğraflı ilk ürünü kullanılır."
                            className="space-y-2"
                        >
                            {imageSrc ? (
                                <div className="aspect-video w-full overflow-hidden rounded-lg border border-border bg-muted/50">
                                    <img src={imageSrc} alt={name || 'Kategori görseli'} className="h-full w-full object-cover" />
                                </div>
                            ) : (
                                <div className="flex aspect-video w-full flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-border bg-muted/50 text-muted-foreground">
                                    <ImageIcon className="size-6" aria-hidden="true" />
                                    <span className="text-xs">{removeSaved ? 'Görsel kaydedince kaldırılacak' : 'Henüz görsel yok'}</span>
                                </div>
                            )}
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                                <Button variant="link" size="sm" className="text-label" onClick={() => fileInputRef.current?.click()}>
                                    <Upload aria-hidden="true" />
                                    {imageSrc ? 'Farklı görsel yükle' : 'Görsel seç'}
                                </Button>
                                <Button variant="link" size="sm" className="text-label" onClick={() => setIsStockPickerOpen(true)}>
                                    <Images aria-hidden="true" />
                                    Hazır görsellerden seç
                                </Button>
                                {imageSrc && (
                                    <Button variant="ghost" size="sm" className="text-label text-muted-foreground"
                                        onClick={() => setCropSource({ src: imageSrc, revokeOnClose: false })}>
                                        <Crop aria-hidden="true" />
                                        Yeniden kırp
                                    </Button>
                                )}
                                {imageSrc && (
                                    <Button variant="ghost" size="sm" className="text-label text-muted-foreground" onClick={handleRemove}>
                                        <RbTrash aria-hidden="true" />
                                        {pendingImage || pendingStock ? 'Seçimi geri al' : 'Görseli kaldır'}
                                    </Button>
                                )}
                            </div>
                            {pendingStock && (
                                <p className="text-xs text-muted-foreground">Hazır görsel: {pendingStock.title} (kaydedince uygulanır)</p>
                            )}
                            {/* Sunucu görseli en fazla 800 px'e küçültüp WebP yapar; kırpma 16:9 (800×450). Daha büyüğü kırpmaya pay bırakır. */}
                            <p className="text-label text-muted-foreground">
                                Yatay (16:9) görsel, en az 800×450 piksel önerilir. JPG, PNG ya da WebP; en fazla 5 MB.
                            </p>
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                className="hidden"
                                tabIndex={-1}
                                aria-hidden="true"
                                onChange={handleFileSelected}
                            />
                        </FieldGroup>
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="secondary" size="lg" onClick={close} disabled={saving}>Vazgeç</Button>
                        <Button variant="primary" size="lg" onClick={() => void save()} loading={saving}>
                            {saving ? 'Kaydediliyor...' : 'Kaydet'}
                        </Button>
                    </ModalFooter>
                </ModalPanel>
            </Modal>

            {isStockPickerOpen && (
                <StockImagePickerModal initialQuery={name} onClose={() => setIsStockPickerOpen(false)} onSelect={handleStockSelected} />
            )}
            {cropSource && <ImageCropModal imageSrc={cropSource.src} onCancel={closeCropModal} onConfirm={handleCropConfirm} />}
        </>
    );
}

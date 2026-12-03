import { useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ArrowDown, ArrowUp, Check, Crop, Image as ImageIcon, Images, Upload, X } from 'lucide-react';
import { RbPlus, RbTrash } from '@/components/icons';
import type { Category } from '@/features/categories/types';
import type { ProductWithCost } from '@/features/products/types';
import ImageCropModal from '@/features/products/components/ImageCropModal';
import StockImagePickerModal from '@/features/stockImages/components/StockImagePickerModal';
import type { StockImage } from '@/features/stockImages/api/stockImageService';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Chip, SegmentedControl } from '@/components/ui/chip';
import { Field, FieldGroup } from '@/components/ui/field';
import { Input, NativeSelect } from '@/components/ui/input';
import { Modal, ModalFooter, ModalHeader, ModalPanel } from '@/components/ui/modal';
import { Switch } from '@/components/ui/switch';
import { getApiErrorMessage } from '@/lib/apiError';
import { formatPrice, parseAmount } from '@/lib/format';
import { cn } from '@/lib/utils';
import { setMenuService } from '../api/setMenuService';
import { DiscountType, type SetMenu, type SetMenuInput } from '../types';
import { marginText } from '../setMenuCost';
import { applyDiscount, discountError, slotBasePrice, surchargeOf } from '../setMenuPricing';

interface OptionDraft { key: string; productId: string; isDefault: boolean; discountType: DiscountType; discountValue: string; }
// id: sunucudaki bölümün id'si (yeni bölümde yok). Kaydederken geri gönderilir ki bölüm yerinde güncellensin.
interface SlotDraft { key: string; id?: string; categoryId: string; options: OptionDraft[]; }

let keySeq = 0;
const newKey = () => `k${++keySeq}`;
const blankSlot = (): SlotDraft => ({ key: newKey(), categoryId: '', options: [] });
const optionFor = (productId: string): OptionDraft =>
    ({ key: newKey(), productId, isDefault: false, discountType: DiscountType.None, discountValue: '' });

// Kayıtlı indirim alana Türkçe yazımla gelir: 12.5 → "12,5" (String(sayı) binlik ayırıcı içermez).
const discountText = (value: number) => String(value).replace('.', ',');

function draftsFrom(menu: SetMenu | null): SlotDraft[] {
    if (!menu) return [blankSlot(), blankSlot()];
    return menu.slots.map(slot => ({
        key: newKey(),
        id: slot.id,
        categoryId: slot.categoryId ?? '',
        options: slot.options.map(o => ({
            key: newKey(),
            productId: o.productId,
            isDefault: o.isDefault && slot.options.length > 1,
            discountType: o.discountType,
            discountValue: o.discountType === DiscountType.None ? '' : discountText(o.discountValue),
        })),
    }));
}

// İndirim metni virgüllü yazılabilir ("12,5"). Boş alan 0 sayılır (eskisi gibi); okunamayan metin ayrıca hata verir.
const discountNumber = (type: DiscountType, value: string) => type === DiscountType.None ? 0 : parseAmount(value) ?? 0;
const discountProblem = (type: DiscountType, value: string): string | null =>
    type !== DiscountType.None && value.trim() !== '' && parseAmount(value) === null
        ? 'Geçerli bir sayı girin (ör. 10 ya da 12,5).'
        : discountError(type, discountNumber(type, value));

/* ── İndirim girişi: Yok / % / ₺ + değer ── */
interface DiscountInputProps {
    type: DiscountType;
    value: string;
    onChange: (type: DiscountType, value: string) => void;
    label: string;
    compact?: boolean;
    /** Hata metninin id'si (metni çağıran yazar); verilirse değer alanı kırmızı çerçeve alır ve hataya bağlanır. */
    errorId?: string;
}

function DiscountInput({ type, value, onChange, label, compact, errorId }: DiscountInputProps) {
    return (
        <div className="flex items-center gap-2">
            <SegmentedControl
                label={label}
                size="sm"
                className="flex-nowrap gap-1"
                value={type}
                onChange={next => onChange(next, next === DiscountType.None ? '' : value)}
                options={[
                    { value: DiscountType.None, label: compact ? 'Yok' : 'İndirim yok' },
                    { value: DiscountType.Percent, label: '%' },
                    { value: DiscountType.Amount, label: '₺' },
                ]}
            />
            {type !== DiscountType.None && (
                <Input
                    size="sm"
                    type="text"
                    inputMode="decimal"
                    aria-label={`${label} değeri`}
                    aria-invalid={errorId ? true : undefined}
                    aria-describedby={errorId}
                    className="w-24 tabular-nums"
                    placeholder={type === DiscountType.Percent ? '%' : '₺'}
                    value={value}
                    onChange={e => onChange(type, e.target.value)}
                />
            )}
        </div>
    );
}

interface SetMenuEditorModalProps {
    /** null: yeni menü. */
    menu: SetMenu | null;
    products: ProductWithCost[];
    categories: Category[];
    onClose: () => void;
    onSaved: () => void;
}

interface FormErrors {
    name?: string;
    slots?: string;
    /** Bölüm anahtarı → "kategori seçin" / "en az bir ürün seçin". */
    slot: Record<string, string>;
    /** Seçenek anahtarı → indirim hatası. */
    option: Record<string, string>;
    menuDiscount?: string;
    price?: string;
}

// Menü düzenleyici. Her bölüm bir kategoridir; o kategorinin ürünleri resimli kartlarla seçilir. Bölümde tek ürün
// varsa sabittir, birden çok ürün varsa garson seçer. Fiyat elle girilmez: ürün fiyatları − ürün indirimleri toplanır,
// üstüne menü indirimi uygulanır. Seçenekler arasındaki fiyat farkı ek ücret olur (Ayran 30, Kola 40 → Kola +10 ₺).
export default function SetMenuEditorModal({ menu, products, categories, onClose, onSaved }: SetMenuEditorModalProps) {
    const [name, setName] = useState(menu?.name ?? '');
    const [description, setDescription] = useState(menu?.description ?? '');
    const [isActive, setIsActive] = useState(menu?.isActive ?? true);
    const [isFeatured, setIsFeatured] = useState(menu?.isFeatured ?? false);
    const [categoryId, setCategoryId] = useState(menu?.categoryId ?? '');
    const [menuDiscountType, setMenuDiscountType] = useState<DiscountType>(menu?.discountType ?? DiscountType.None);
    const [menuDiscountValue, setMenuDiscountValue] = useState(
        menu && menu.discountType !== DiscountType.None ? discountText(menu.discountValue) : '');
    const [slots, setSlots] = useState<SlotDraft[]>(() => draftsFrom(menu));
    const [isSaving, setIsSaving] = useState(false);
    const [cropSource, setCropSource] = useState<{ src: string; revokeOnClose: boolean } | null>(null);
    const [pendingImage, setPendingImage] = useState<{ blob: Blob; previewUrl: string } | null>(null);
    // Hazır görsel seçimi: yüklenen görsel gibi kaydedince uygulanır (yeni menüde oluşturduktan sonra).
    const [pendingStock, setPendingStock] = useState<StockImage | null>(null);
    const [isStockPickerOpen, setIsStockPickerOpen] = useState(false);
    // Kaydet'e basılınca hatalar alanların altında görünür (yazarken her tuşta kırmızı uyarı çıkmasın).
    const [showErrors, setShowErrors] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Kaydedilmemiş değişiklik: açılıştaki form ile şimdiki form farklıysa ya da bekleyen görsel varsa.
    // Doluyken Escape pencereyi kapatmaz (dışarı tıklama zaten kapatmıyor).
    const snapshot = JSON.stringify([
        name, description, isActive, isFeatured, categoryId, menuDiscountType, menuDiscountValue,
        slots.map(s => [s.categoryId, s.options.map(o => [o.productId, o.isDefault, o.discountType, o.discountValue])]),
    ]);
    const [initialSnapshot] = useState(snapshot);
    const dirty = isSaving || snapshot !== initialSnapshot || pendingImage !== null || pendingStock !== null;

    const productById = useMemo(() => new Map(products.map(p => [p.id, p])), [products]);
    const categoryById = useMemo(() => new Map(categories.map(c => [c.id, c])), [categories]);
    const productsOfCategory = useMemo(() => {
        const groups = new Map<string, ProductWithCost[]>();
        for (const p of products) groups.set(p.categoryId, [...(groups.get(p.categoryId) ?? []), p]);
        return groups;
    }, [products]);

    /* ── Fiyat (canlı önizleme; kaydedilen fiyatı sunucu aynı kuralla hesaplar) ── */
    const optionPrice = (o: OptionDraft) =>
        applyDiscount(productById.get(o.productId)?.price ?? 0, o.discountType, discountNumber(o.discountType, o.discountValue));
    const slotBase = (slot: SlotDraft) => slotBasePrice(slot.options.map(o => ({ price: optionPrice(o), isDefault: o.isDefault })));
    const listPrice = slots.reduce((sum, slot) => sum + slotBase(slot), 0);
    const menuDiscount = discountNumber(menuDiscountType, menuDiscountValue);
    const menuPrice = applyDiscount(listPrice, menuDiscountType, menuDiscount);

    const estimatedCost = slots.reduce((sum, slot) => {
        const chosen = slot.options.find(o => o.isDefault) ?? slot.options[0];
        return sum + (productById.get(chosen?.productId ?? '')?.cost ?? 0);
    }, 0);
    const margin = marginText(menuPrice, estimatedCost);

    /* ── Bölüm ve seçenek düzenleme ── */
    const updateSlot = (slotKey: string, change: (slot: SlotDraft) => SlotDraft) =>
        setSlots(prev => prev.map(s => s.key === slotKey ? change(s) : s));
    const updateOption = (slotKey: string, optionKey: string, change: Partial<OptionDraft>) =>
        updateSlot(slotKey, s => ({ ...s, options: s.options.map(o => o.key === optionKey ? { ...o, ...change } : o) }));
    // Kategori değişince o kategoriye ait olmayan seçenekler çıkarılır.
    const changeCategory = (slotKey: string, newCategoryId: string) =>
        updateSlot(slotKey, s => ({
            ...s,
            categoryId: newCategoryId,
            options: s.options.filter(o => productById.get(o.productId)?.categoryId === newCategoryId),
        }));
    // Karta basmak ürünü bölüme ekler ya da çıkarır.
    // Bölümü bir yukarı (-1) ya da aşağı (+1) taşır; kaydedilince sunucu listedeki sırayı bölüm sırası yapar.
    const moveSlot = (index: number, direction: -1 | 1) =>
        setSlots(prev => {
            const target = index + direction;
            if (target < 0 || target >= prev.length) return prev;
            const next = [...prev];
            [next[index], next[target]] = [next[target], next[index]];
            return next;
        });

    const toggleProduct = (slotKey: string, productId: string) =>
        updateSlot(slotKey, s => {
            const exists = s.options.some(o => o.productId === productId);
            const options = exists ? s.options.filter(o => o.productId !== productId) : [...s.options, optionFor(productId)];
            return { ...s, options: options.length === 1 ? [{ ...options[0], isDefault: false }] : options };
        });
    // Varsayılan tek olur; seçili olana yeniden basmak varsayılanı kaldırır (garson her seferinde seçer).
    const toggleDefault = (slotKey: string, optionKey: string) =>
        updateSlot(slotKey, s => ({ ...s, options: s.options.map(o => ({ ...o, isDefault: o.key === optionKey ? !o.isDefault : false })) }));

    /* ── Görsel ── */
    const closeCropModal = () => setCropSource(prev => {
        if (prev?.revokeOnClose) URL.revokeObjectURL(prev.src);
        return null;
    });
    const handleImageFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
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
        setPendingImage(prev => {
            if (prev) URL.revokeObjectURL(prev.previewUrl);
            return null;
        });
        setPendingStock(image);
        setIsStockPickerOpen(false);
    };
    const imageSrc = pendingImage?.previewUrl ?? pendingStock?.url ?? menu?.imageUrl;

    /* ── Doğrulama: her hata kendi alanının altında; kurallar eskisiyle aynı ── */
    const errors = ((): FormErrors => {
        const result: FormErrors = { slot: {}, option: {} };
        if (!name.trim()) result.name = 'Menü adı boş olamaz.';
        if (slots.length === 0) result.slots = 'Menüde en az bir bölüm olmalı.';
        for (const [index, slot] of slots.entries()) {
            if (!slot.categoryId) {
                result.slot[slot.key] = `${index + 1}. bölüm için kategori seçin.`;
                continue;
            }
            const slotName = categoryById.get(slot.categoryId)?.name ?? `${index + 1}. bölüm`;
            if (slot.options.length === 0) result.slot[slot.key] = `"${slotName}" bölümünden en az bir ürün seçin.`;
            for (const o of slot.options) {
                const problem = discountProblem(o.discountType, o.discountValue);
                if (problem) result.option[o.key] = `${productById.get(o.productId)?.name ?? 'Ürün'}: ${problem}`;
            }
        }
        const menuProblem = discountProblem(menuDiscountType, menuDiscountValue);
        if (menuProblem) result.menuDiscount = `Menü indirimi: ${menuProblem}`;
        else if (menuPrice <= 0) result.price = 'İndirimlerden sonra menü fiyatı 0\'dan büyük olmalı.';
        return result;
    })();

    // Kaydet'teki sıra: ad, bölümler (sırayla), menü indirimi, fiyat. İlk hata toast'ta da söylenir (alan ekranın dışında olabilir).
    const firstError = (): string | null => {
        if (errors.name) return errors.name;
        if (errors.slots) return errors.slots;
        for (const slot of slots) {
            if (errors.slot[slot.key]) return errors.slot[slot.key];
            for (const o of slot.options) if (errors.option[o.key]) return errors.option[o.key];
        }
        return errors.menuDiscount ?? errors.price ?? null;
    };
    const shown = showErrors ? errors : { slot: {}, option: {} } as FormErrors;

    /* ── Kaydet ── */
    const handleSave = async () => {
        const error = firstError();
        if (error) {
            setShowErrors(true);
            toast.error(error);
            return;
        }
        const input: SetMenuInput = {
            name: name.trim(),
            description: description.trim(),
            discountType: menuDiscountType,
            discountValue: menuDiscount,
            isActive,
            isFeatured,
            categoryId: categoryId || null,
            slots: slots.map(slot => ({
                id: slot.id,
                name: categoryById.get(slot.categoryId)?.name ?? '',
                categoryId: slot.categoryId,
                options: slot.options.map(o => ({
                    productId: o.productId,
                    isDefault: o.isDefault,
                    discountType: o.discountType,
                    discountValue: discountNumber(o.discountType, o.discountValue),
                })),
            })),
        };

        setIsSaving(true);
        try {
            let id = menu?.id;
            if (id) await setMenuService.updateSetMenu(id, input);
            else id = await setMenuService.createSetMenu(input);

            if (pendingImage) {
                try {
                    await setMenuService.uploadSetMenuImage(id, pendingImage.blob);
                } catch (err) {
                    toast.error(getApiErrorMessage(err, 'Menü kaydedildi ama görsel yüklenemedi.'));
                }
            } else if (pendingStock) {
                try {
                    await setMenuService.setStockImage(id, pendingStock.id);
                } catch (err) {
                    toast.error(getApiErrorMessage(err, 'Menü kaydedildi ama hazır görsel uygulanamadı.'));
                }
            }
            toast.success(menu ? 'Menü güncellendi.' : 'Menü eklendi.');
            onSaved();
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Menü kaydedilemedi.'));
        } finally {
            setIsSaving(false);
        }
    };

    const close = () => { if (!isSaving) onClose(); };

    return (
        <>
            <Modal onClose={close} closeOnOverlay={false} dirty={dirty} overlayClassName="bg-black/40 backdrop-blur-sm">
                <ModalPanel size="xl" className="max-w-3xl sm:max-h-[90dvh]">
                    <ModalHeader title={menu ? 'Menüyü düzenle' : 'Menü ekle'} onClose={close} closeDisabled={isSaving} />

                    <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[13rem_1fr]">
                            <FieldGroup legend="Görsel" className="space-y-2">
                                <div className="flex aspect-video items-center justify-center overflow-hidden rounded-md border border-dashed border-border bg-muted">
                                    {imageSrc
                                        ? <img src={imageSrc} alt={name || 'Menü görseli'} className="size-full object-cover" />
                                        : <ImageIcon className="size-6 text-muted-foreground" aria-hidden="true" />}
                                </div>
                                <div className="flex flex-col gap-2">
                                    {/* Gizli dosya alanı klavyeyle açılamıyordu: seçimi düğme açar. */}
                                    <Button variant="secondary" className="w-full justify-start" onClick={() => fileInputRef.current?.click()}>
                                        <Upload aria-hidden="true" />
                                        {imageSrc ? 'Görseli değiştir' : 'Görsel seç'}
                                    </Button>
                                    <Button variant="secondary" className="w-full justify-start" onClick={() => setIsStockPickerOpen(true)}>
                                        <Images aria-hidden="true" />
                                        Hazır görsellerden seç
                                    </Button>
                                    {imageSrc && (
                                        <Button variant="ghost" className="w-full justify-start text-muted-foreground"
                                            onClick={() => setCropSource({ src: imageSrc, revokeOnClose: false })}>
                                            <Crop aria-hidden="true" />
                                            Kırp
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
                                    onChange={handleImageFileSelected}
                                />
                            </FieldGroup>

                            <div className="space-y-4">
                                <Field label="Menü adı" required error={shown.name}>
                                    <Input placeholder="Adana Menü" value={name} onChange={e => setName(e.target.value)} autoFocus />
                                </Field>
                                <Field label="Menünün kategorisi" hint={'İsteğe bağlı. Seçilmezse raporda "Menüler" altında görünür.'}>
                                    <NativeSelect value={categoryId} onChange={e => setCategoryId(e.target.value)}>
                                        <option value="">Yok (raporda "Menüler")</option>
                                        {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                                    </NativeSelect>
                                </Field>
                                <Field label="Açıklama" hint="İsteğe bağlı, en fazla 160 karakter.">
                                    <Input maxLength={160} placeholder="Adana kebap, içecek ve patates" value={description} onChange={e => setDescription(e.target.value)} />
                                </Field>
                            </div>
                        </div>

                        {/* Bölümler */}
                        <FieldGroup legend="Menünün içeriği" className="space-y-3" error={shown.slots}>
                            <p className="text-label text-muted-foreground">Tek ürün seçilen bölüm sabittir; birden çok ürün seçilirse garson seçer.</p>

                            {slots.map((slot, slotIndex) => {
                                const categoryProducts = productsOfCategory.get(slot.categoryId) ?? [];
                                const selectedIds = new Set(slot.options.map(o => o.productId));
                                const base = slotBase(slot);
                                const slotError = shown.slot[slot.key];
                                const slotErrorId = `set-menu-slot-${slot.key}-error`;
                                return (
                                    <div key={slot.key} className="space-y-3 rounded-xl border border-border p-3">
                                        <div className="flex items-center gap-2">
                                            <NativeSelect
                                                aria-label={`${slotIndex + 1}. bölümün kategorisi`}
                                                aria-invalid={slotError && !slot.categoryId ? true : undefined}
                                                aria-describedby={slotError ? slotErrorId : undefined}
                                                className="font-semibold"
                                                value={slot.categoryId}
                                                onChange={e => changeCategory(slot.key, e.target.value)}
                                            >
                                                <option value="">Kategori seçin (ör. İçecekler)</option>
                                                {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                                            </NativeSelect>
                                            {/* Bölüm sırası: menü sitede, QR'da, online siparişte ve garsonda bu sırayla görünür. */}
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                onClick={() => moveSlot(slotIndex, -1)}
                                                disabled={slotIndex === 0}
                                                aria-label={`${slotIndex + 1}. bölümü yukarı taşı`}
                                                title="Yukarı taşı"
                                                className="text-muted-foreground"
                                            >
                                                <ArrowUp aria-hidden="true" />
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                onClick={() => moveSlot(slotIndex, 1)}
                                                disabled={slotIndex === slots.length - 1}
                                                aria-label={`${slotIndex + 1}. bölümü aşağı taşı`}
                                                title="Aşağı taşı"
                                                className="text-muted-foreground"
                                            >
                                                <ArrowDown aria-hidden="true" />
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                onClick={() => setSlots(prev => prev.filter(s => s.key !== slot.key))}
                                                disabled={slots.length === 1}
                                                aria-label={`${slotIndex + 1}. bölümü sil`}
                                                className="text-muted-foreground hover:text-rb-red"
                                            >
                                                <RbTrash aria-hidden="true" />
                                            </Button>
                                        </div>

                                        {/* Kategorinin ürünleri: resimli kartlar, basınca eklenir/çıkarılır */}
                                        {!slot.categoryId ? (
                                            <p className="rounded-lg bg-muted px-3 py-4 text-center text-label text-muted-foreground">Ürünleri görmek için önce kategori seçin.</p>
                                        ) : categoryProducts.length === 0 ? (
                                            <p className="rounded-lg bg-muted px-3 py-4 text-center text-label text-muted-foreground">Bu kategoride ürün yok.</p>
                                        ) : (
                                            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                                                {categoryProducts.map(p => {
                                                    const selected = selectedIds.has(p.id);
                                                    return (
                                                        <button
                                                            key={p.id}
                                                            type="button"
                                                            aria-pressed={selected}
                                                            onClick={() => toggleProduct(slot.key, p.id)}
                                                            className={cn(
                                                                'relative overflow-hidden rounded-lg border text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                                                                selected ? 'border-selected ring-1 ring-selected' : 'border-border hover:border-muted-foreground',
                                                                !p.isActive && 'border-dashed bg-muted/40'
                                                            )}
                                                            title={p.isActive ? undefined : 'Satış dışı: menüde görünür ama siparişte seçilemez'}
                                                        >
                                                            {/* Satış dışı ürün: soluk ve gri, üstünde etiket; pasif olduğu ilk bakışta belli olsun. */}
                                                            <div className={cn('relative flex aspect-[4/3] items-center justify-center bg-muted', !p.isActive && 'opacity-45 grayscale')}>
                                                                {p.imageUrl
                                                                    ? <img src={p.imageUrl} alt="" loading="lazy" className="size-full object-cover" />
                                                                    : <ImageIcon className="size-5 text-muted-foreground" aria-hidden="true" />}
                                                            </div>
                                                            {!p.isActive && (
                                                                <Badge variant="solid" className="absolute top-1.5 left-1.5">Satış dışı</Badge>
                                                            )}
                                                            <div className={cn('px-2 py-1.5', !p.isActive && 'opacity-60')}>
                                                                <p className={cn('truncate text-label font-medium text-foreground', !p.isActive && 'line-through decoration-muted-foreground/60')}>{p.name}</p>
                                                                <p className="text-xs tabular-nums text-muted-foreground">{formatPrice(p.price)} ₺</p>
                                                            </div>
                                                            {selected && (
                                                                <span className="absolute top-1.5 right-1.5 flex size-6 items-center justify-center rounded-full bg-selected text-selected-foreground">
                                                                    <Check className="size-4" aria-hidden="true" />
                                                                </span>
                                                            )}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        )}

                                        {/* Seçilen ürünler: fiyat, indirim, ek ücret, varsayılan */}
                                        {slot.options.length > 0 && (
                                            <div className="space-y-2 border-t border-border pt-3">
                                                {slot.options.map(option => {
                                                    const product = productById.get(option.productId);
                                                    const price = optionPrice(option);
                                                    const surcharge = surchargeOf(price, base);
                                                    const discounted = product && price < product.price;
                                                    const optionError = shown.option[option.key];
                                                    const optionErrorId = `set-menu-option-${option.key}-error`;
                                                    return (
                                                        <div key={option.key} className="space-y-1">
                                                            <div className={cn('flex flex-wrap items-center gap-x-3 gap-y-2', product && !product.isActive && 'opacity-55')}>
                                                                <div className="min-w-0 flex-1">
                                                                    <p className="truncate text-body font-medium text-foreground">
                                                                        {product?.name ?? 'Silinmiş ürün'}
                                                                        {product && !product.isActive && (
                                                                            <Badge variant="neutral" className="ml-2 align-middle">Satış dışı</Badge>
                                                                        )}
                                                                    </p>
                                                                    <p className="text-label tabular-nums text-muted-foreground">
                                                                        {discounted && <span className="mr-1 line-through">{formatPrice(product.price)} ₺</span>}
                                                                        <span className="font-semibold text-foreground">{formatPrice(price)} ₺</span>
                                                                        {slot.options.length > 1 && surcharge > 0 && <span className="ml-1.5 font-medium text-foreground">+{formatPrice(surcharge)} ₺ ek ücret</span>}
                                                                    </p>
                                                                </div>
                                                                <DiscountInput
                                                                    compact
                                                                    label={`${product?.name ?? 'Ürün'} indirimi`}
                                                                    type={option.discountType}
                                                                    value={option.discountValue}
                                                                    errorId={optionError ? optionErrorId : undefined}
                                                                    onChange={(type, value) => updateOption(slot.key, option.key, { discountType: type, discountValue: value })}
                                                                />
                                                                {slot.options.length > 1 && (
                                                                    <Chip size="sm" selected={option.isDefault} onClick={() => toggleDefault(slot.key, option.key)}>
                                                                        {option.isDefault && <Check aria-hidden="true" />}
                                                                        Varsayılan
                                                                    </Chip>
                                                                )}
                                                                <Button
                                                                    variant="ghost"
                                                                    size="icon"
                                                                    onClick={() => toggleProduct(slot.key, option.productId)}
                                                                    aria-label={`${product?.name ?? 'Seçeneği'} çıkar`}
                                                                    className="text-muted-foreground hover:text-rb-red"
                                                                >
                                                                    <X aria-hidden="true" />
                                                                </Button>
                                                            </div>
                                                            {optionError && <p id={optionErrorId} role="alert" className="text-label text-rb-red">{optionError}</p>}
                                                        </div>
                                                    );
                                                })}
                                                {slot.options.length > 1 && (
                                                    <p className="text-xs text-muted-foreground">
                                                        Menü fiyatına {slot.options.some(o => o.isDefault) ? 'varsayılan' : 'en ucuz'} ürün girer ({formatPrice(base)} ₺); daha pahalı seçenek farkı ek ücret olarak alır.
                                                    </p>
                                                )}
                                            </div>
                                        )}

                                        {slotError && <p id={slotErrorId} role="alert" className="text-label text-rb-red">{slotError}</p>}
                                    </div>
                                );
                            })}

                            <Button variant="secondary" className="border-dashed text-muted-foreground" onClick={() => setSlots(prev => [...prev, blankSlot()])}>
                                <RbPlus aria-hidden="true" />
                                Bölüm ekle
                            </Button>
                        </FieldGroup>

                        {/* Fiyat özeti */}
                        <div className="space-y-3 rounded-xl bg-muted p-4 text-body">
                            <div className="flex items-center justify-between gap-3">
                                <span className="text-muted-foreground">Ürünlerin toplamı</span>
                                <span className="font-medium tabular-nums text-foreground">{formatPrice(listPrice)} ₺</span>
                            </div>
                            <div className="space-y-1">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-muted-foreground">Menü indirimi</span>
                                    <DiscountInput
                                        label="Menü indirimi"
                                        type={menuDiscountType}
                                        value={menuDiscountValue}
                                        errorId={shown.menuDiscount ? 'set-menu-discount-error' : undefined}
                                        onChange={(type, value) => { setMenuDiscountType(type); setMenuDiscountValue(value); }}
                                    />
                                </div>
                                {shown.menuDiscount && <p id="set-menu-discount-error" role="alert" className="text-right text-label text-rb-red">{shown.menuDiscount}</p>}
                            </div>
                            <div className="space-y-1 border-t border-border pt-3">
                                <div className="flex items-center justify-between gap-3">
                                    <span className="font-semibold text-foreground">Menü fiyatı</span>
                                    <span className="text-title font-bold tabular-nums text-foreground">{formatPrice(menuPrice)} ₺</span>
                                </div>
                                {shown.price && <p role="alert" className="text-right text-label text-rb-red">{shown.price}</p>}
                            </div>
                            <div className="flex flex-wrap items-end justify-between gap-3">
                                <div>
                                    <p className="text-muted-foreground">
                                        Tahmini maliyet: <span className="font-semibold tabular-nums text-foreground">{formatPrice(estimatedCost)} ₺</span>
                                    </p>
                                    {margin && <p className={cn('text-label tabular-nums', margin.isLoss ? 'text-rb-red' : 'text-muted-foreground')}>{margin.text}</p>}
                                    <p className="text-xs text-muted-foreground">Ürün fiyatı değişince menü fiyatı kendiliğinden güncellenir. Maliyeti yalnızca yöneticiler görür.</p>
                                </div>
                                <Switch
                                    checked={isActive}
                                    onCheckedChange={setIsActive}
                                    aria-label="Satışta"
                                    label={<span className="text-label text-muted-foreground">{isActive ? 'Satışta' : 'Satış dışı'}</span>}
                                />
                            </div>
                            <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border bg-card px-3 py-2.5">
                                <input
                                    type="checkbox"
                                    className="mt-0.5 size-4 accent-rb-gold"
                                    checked={isFeatured}
                                    onChange={e => setIsFeatured(e.target.checked)}
                                />
                                <span className="flex flex-col">
                                    <span className="font-medium text-foreground">Şefin tavsiyesine koy</span>
                                    <span className="text-xs text-muted-foreground">Restoran sitesinde, QR masa menüsünde ve paket siparişte öne çıkan ürünlerin yanında gösterilir.</span>
                                </span>
                            </label>
                        </div>
                    </div>

                    <ModalFooter>
                        <Button variant="secondary" size="lg" onClick={close} disabled={isSaving}>
                            İptal
                        </Button>
                        <Button variant="primary" size="lg" onClick={handleSave} loading={isSaving}>
                            Kaydet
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

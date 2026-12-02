import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { productService } from "@/features/products/api/productService";
import { categoryService } from "@/features/categories/api/categoryService";
import type { ProductWithCost } from "@/features/products/types";
import type { Category, CategoryMenuDisplay } from "@/features/categories/types";
import ImageCropModal from "@/features/products/components/ImageCropModal";
import StockImagePickerModal from "@/features/stockImages/components/StockImagePickerModal";
import type { StockImage } from "@/features/stockImages/api/stockImageService";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { X, Check, Plus, Pencil, Image as ImageIcon, Images, Upload, Crop, UtensilsCrossed, Trash2 } from 'lucide-react';
import { EmptyState, SearchEmptyState } from '@/components/ui/empty-state';
import { SuggestedChips } from '@/components/ui/suggested-chips';
import { CATEGORY_SUGGESTIONS } from '@/features/categories/constants';
import { cn } from "@/lib/utils";
import axios from "axios";
import { formatPrice } from '@/lib/format';
import { Switch } from '@/components/ui/switch';
import { Modal, ModalFooter, ModalHeader, ModalPanel } from '@/components/ui/modal';
import { PageHeader } from '@/components/ui/page-header';
import { Chip, chipVariants } from '@/components/ui/chip';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { QueryState } from '@/components/ui/query-state';
import { SkeletonCards } from '@/components/ui/skeleton';
import { useLoader } from '@/lib/useLoader';
import { inputClass, labelClass } from '@/lib/formStyles';
import { getApiErrorMessage } from '@/lib/apiError';
import { SortModeButton } from '@/components/dnd/SortMode';
import MenuOrderPanel from './components/MenuOrderPanel';
import CategoryAvailabilityModal from './components/CategoryAvailabilityModal';
import { ALLERGENS, DIET_TAGS, flagsToLabel, toggleFlag, type DietaryOption } from '@/features/products/dietaryTags';


// Hazırlanma süresi ve KDV metin olarak tutulur: boş alan "yok / kategori varsayılanı" demektir.
const EMPTY_FORM = {
    name: '', price: 0, cost: 0, categoryId: '', isActive: true, id: '', description: '', isFeatured: false, isNew: false,
    prepMinutes: '', useCategoryTax: true, taxRate: '',
    // Alerjen ve diyet etiketleri (bayrak; features/products/dietaryTags).
    allergens: 0, dietTags: 0,
};
const PREP_MINUTES_MAX = 240;

// Satış fiyatı üzerinden kâr ve marj: "Kâr: ₺25 (%62)". Maliyet girilmemişse (0) gösterilmez.
function profitHint(price: number, cost: number): { text: string; isLoss: boolean } | null {
    if (price <= 0 || cost <= 0) return null;
    const profit = price - cost;
    const margin = Math.round((Math.abs(profit) / price) * 100);
    return {
        text: `${profit < 0 ? 'Zarar' : 'Kâr'}: ${formatPrice(Math.abs(profit))} ₺ (%${margin})`,
        isLoss: profit < 0,
    };
}

export default function Menu() {
    const [products, setProducts] = useState<ProductWithCost[]>([]);
    const [categories, setCategories] = useState<Category[]>([]);
    const [selectedCategory, setSelectedCategory] = useState<string | 'all'>('all');
    const [sorting, setSorting] = useState(false);

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editProduct, setEditProduct] = useState<ProductWithCost | null>(null);
    const [form, setForm] = useState({ ...EMPTY_FORM });
    // Pencere açıldığındaki form: değişiklik varsa dışarı tıklama / Escape pencereyi kapatmaz (bilgi kaybolmasın).
    const [initialForm, setInitialForm] = useState({ ...EMPTY_FORM });
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
    const [isSaving, setIsSaving] = useState(false);
    const [cropSource, setCropSource] = useState<{ src: string; revokeOnClose: boolean } | null>(null);
    const [pendingImage, setPendingImage] = useState<{ blob: Blob; previewUrl: string } | null>(null);
    // Hazır görsel seçimi: yüklenen görsel gibi kaydedince uygulanır (yeni üründe oluşturduktan sonra).
    const [pendingStock, setPendingStock] = useState<StockImage | null>(null);
    const [isStockPickerOpen, setIsStockPickerOpen] = useState(false);
    const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
    const [productDeleteError, setProductDeleteError] = useState<string | null>(null);

    const [isAddingCategory, setIsAddingCategory] = useState(false);
    const [editCategory, setEditCategory] = useState<Category | null>(null);
    const [newCategoryName, setNewCategoryName] = useState('');
    const [savingCategory, setSavingCategory] = useState(false);
    const [categoryDeleteTargetId, setCategoryDeleteTargetId] = useState<string | null>(null);
    const [categoryDeleteError, setCategoryDeleteError] = useState<string | null>(null);

    const [isEditingBannerTaxRate, setIsEditingBannerTaxRate] = useState(false);
    const [bannerTaxRateInput, setBannerTaxRateInput] = useState('');
    const [bannerUseGeneralTaxRate, setBannerUseGeneralTaxRate] = useState(false);
    const [bannerTaxRateSaving, setBannerTaxRateSaving] = useState(false);

    // "Sitenizi güzelleştirin" → "Ürünlere git": ?fotografsiz=1 yalnız fotoğrafsız aktif ürünleri gösterir.
    const [searchParams, setSearchParams] = useSearchParams();
    const withoutPhotoOnly = searchParams.get('fotografsiz') === '1';
    const filteredProducts = products.filter(p =>
        (selectedCategory === 'all' || p.categoryId === selectedCategory)
        && (!withoutPhotoOnly || (p.isActive && !p.imageUrl))
    );
    const activeCount = products.filter(p => p.isActive).length;
    const categoryCounts = categories.map(cat => ({
        category: cat,
        count: products.filter(p => p.categoryId === cat.id).length,
    }));

    // Hata yutulmaz: istek başarısızsa "Henüz yemek yok" değil, hata kutusu + Tekrar dene görünür.
    const load = useLoader(async () => {
        const [productList, categoryList] = await Promise.all([
            productService.getProductsWithCost(),
            categoryService.getCategories(),
        ]);
        setProducts(productList);
        setCategories(categoryList);
    });

    useEffect(() => {
        // Close the inline tax-rate editor whenever the selected category changes.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setIsEditingBannerTaxRate(false);
    }, [selectedCategory]);

    const startBannerTaxRateEdit = (cat: Category) => {
        setBannerUseGeneralTaxRate(cat.taxRate === null);
        setBannerTaxRateInput(cat.taxRate !== null ? String(cat.taxRate) : '');
        setIsEditingBannerTaxRate(true);
    };

    const cancelBannerTaxRateEdit = () => {
        setIsEditingBannerTaxRate(false);
        setBannerTaxRateInput('');
    };

    // Sitenin menü sayfasında kategorinin görünümü (otomatik / kart / liste): seçilince hemen kaydedilir.
    const [menuDisplaySaving, setMenuDisplaySaving] = useState(false);
    const [availabilityCategory, setAvailabilityCategory] = useState<Category | null>(null);
    const saveMenuDisplay = async (cat: Category, menuDisplay: CategoryMenuDisplay) => {
        setMenuDisplaySaving(true);
        try {
            await categoryService.updateCategory({ ...cat, menuDisplay });
            setCategories(await categoryService.getCategories());
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) toast.error(err.response?.data?.error ?? err.response?.data?.message ?? 'Görünüm kaydedilemedi.');
        } finally {
            setMenuDisplaySaving(false);
        }
    };

    const saveBannerTaxRate = async (cat: Category) => {
        let taxRateValue: number | null = null;
        if (!bannerUseGeneralTaxRate) {
            const parsed = Number(bannerTaxRateInput);
            if (bannerTaxRateInput.trim() === '' || Number.isNaN(parsed) || parsed < 0 || parsed > 100) {
                toast.error('KDV oranı 0 ile 100 arasında olmalıdır.');
                return;
            }
            taxRateValue = parsed;
        }
        setBannerTaxRateSaving(true);
        try {
            await categoryService.updateCategory({ ...cat, taxRate: taxRateValue });
            const updated = await categoryService.getCategories();
            setCategories(updated);
            setIsEditingBannerTaxRate(false);
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                toast.error(err.response?.data?.error ?? err.response?.data?.message ?? 'KDV oranı kaydedilemedi.');
            }
        } finally {
            setBannerTaxRateSaving(false);
        }
    };

    const clearPendingImage = () => {
        setPendingImage(prev => {
            if (prev) URL.revokeObjectURL(prev.previewUrl);
            return null;
        });
        setPendingStock(null);
    };

    const handleStockSelected = (image: StockImage) => {
        clearPendingImage();
        setPendingStock(image);
        setIsStockPickerOpen(false);
    };

    const openCreateModal = () => {
        setEditProduct(null);
        setForm({ ...EMPTY_FORM });
        setInitialForm({ ...EMPTY_FORM });
        setFieldErrors({});
        clearPendingImage();
        setIsModalOpen(true);
    };

    const openEditModal = (product: ProductWithCost) => {
        setEditProduct(product);
        const productForm = {
            name: product.name, price: product.price, cost: product.cost, categoryId: product.categoryId, isActive: product.isActive, id: product.id,
            description: product.description ?? '', isFeatured: product.isFeatured ?? false, isNew: product.isNew ?? false,
            prepMinutes: product.prepMinutes != null ? String(product.prepMinutes) : '',
            useCategoryTax: product.taxRate == null,
            taxRate: product.taxRate != null ? String(product.taxRate) : '',
            allergens: product.allergens ?? 0, dietTags: product.dietTags ?? 0,
        };
        setForm(productForm);
        setInitialForm(productForm);
        setFieldErrors({});
        clearPendingImage();
        setIsModalOpen(true);
    };

    const closeModal = () => {
        setIsModalOpen(false);
        clearPendingImage();
    };

    const closeCropModal = () => {
        setCropSource(prev => {
            if (prev?.revokeOnClose) URL.revokeObjectURL(prev.src);
            return null;
        });
    };

    const handleImageFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        setCropSource({ src: URL.createObjectURL(file), revokeOnClose: true });
    };

    const handleRecropExisting = () => {
        const src = pendingImage?.previewUrl ?? pendingStock?.url ?? editProduct?.imageUrl;
        if (!src) return;
        setCropSource({ src, revokeOnClose: false });
    };

    const handleCropConfirm = (blob: Blob) => {
        setPendingImage(prev => {
            if (prev) URL.revokeObjectURL(prev.previewUrl);
            return { blob, previewUrl: URL.createObjectURL(blob) };
        });
        setPendingStock(null);
        closeCropModal();
    };

    const handleToggleActive = async (product: ProductWithCost) => {
        try {
            await productService.updateProduct({ ...product, isActive: !product.isActive });
            setProducts(prev => prev.map(p => p.id === product.id ? { ...p, isActive: !p.isActive } : p));
        } catch (err) {
            console.error(err);
        }
    };

    // "Tükendi": ürün masada satılmaya devam eder; online siparişte görünür ama sepete eklenemez.
    const handleToggleStock = async (product: ProductWithCost) => {
        const next = !product.isOutOfStock;
        try {
            await productService.setStock(product.id, next);
            setProducts(prev => prev.map(p => p.id === product.id ? { ...p, isOutOfStock: next } : p));
            toast.success(next ? `${product.name} tükendi olarak işaretlendi.` : `${product.name} yeniden satışta.`);
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Stok durumu kaydedilemedi.'));
        }
    };

    const closeProductDeleteDialog = () => {
        setDeleteTargetId(null);
        setProductDeleteError(null);
    };

    const handleDelete = async () => {
        if (deleteTargetId === null) return;
        try {
            await productService.deleteProduct(deleteTargetId);
            setProducts(prev => prev.filter(p => p.id !== deleteTargetId));
            setDeleteTargetId(null);
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                setProductDeleteError(err.response?.data?.error ?? err.response?.data?.message ?? 'Ürün silinemedi.');
            }
        }
    };

    const branchTaxRate = categories.find(c => c.taxRate === null)?.effectiveTaxRate ?? null;

    const startEditCategory = (category: Category) => {
        setIsAddingCategory(false);
        setEditCategory(category);
        setNewCategoryName(category.name);
    };

    const startAddCategory = () => {
        setEditCategory(null);
        setNewCategoryName('');
        setIsAddingCategory(true);
    };

    // Hazır kategori çipleri (boş durum ve "Önerilenler" satırı): tek tıkla kategori oluşturur.
    const quickAddCategory = async (name: string) => {
        try {
            await categoryService.createCategory(name, null);
            setCategories(await categoryService.getCategories());
            toast.success(`${name} kategorisi eklendi.`);
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                toast.error(err.response?.data?.error ?? err.response?.data?.message ?? 'Kategori eklenemedi.');
            }
        }
    };

    const cancelCategoryEdit = () => {
        setIsAddingCategory(false);
        setEditCategory(null);
        setNewCategoryName('');
    };

    const handleSaveCategory = async () => {
        if (!newCategoryName.trim()) {
            toast.error('Kategori adı boş olamaz.');
            return;
        }

        setSavingCategory(true);
        try {
            if (editCategory) {
                await categoryService.updateCategory({ ...editCategory, name: newCategoryName.trim() });
            } else {
                await categoryService.createCategory(newCategoryName.trim(), null);
            }
            const updated = await categoryService.getCategories();
            setCategories(updated);
            cancelCategoryEdit();
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                toast.error(err.response?.data?.error ?? err.response?.data?.message ?? 'Kategori kaydedilemedi.');
            }
        } finally {
            setSavingCategory(false);
        }
    };

    const closeCategoryDeleteDialog = () => {
        setCategoryDeleteTargetId(null);
        setCategoryDeleteError(null);
    };

    const handleDeleteCategory = async () => {
        if (categoryDeleteTargetId === null) return;
        try {
            await categoryService.deleteCategory(categoryDeleteTargetId);
            setCategories(prev => prev.filter(c => c.id !== categoryDeleteTargetId));
            if (selectedCategory === categoryDeleteTargetId) setSelectedCategory('all');
            setCategoryDeleteTargetId(null);
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                setCategoryDeleteError(err.response?.data?.error ?? err.response?.data?.message ?? 'Kategori silinemedi.');
            }
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const errors: Record<string, string> = {};
        if (!form.name.trim()) errors.name = 'Ürün ismi boş bırakılamaz.';
        if (form.price <= 0) errors.price = "Fiyat 0'dan büyük olmalıdır.";
        if (form.cost < 0) errors.cost = "Maliyet 0'dan küçük olamaz.";
        if (!form.categoryId) errors.categoryId = 'Kategori seçiniz.';
        let prepMinutes: number | null = null;
        if (form.prepMinutes.trim() !== '') {
            const parsed = Number(form.prepMinutes);
            if (!Number.isInteger(parsed) || parsed < 1 || parsed > PREP_MINUTES_MAX)
                errors.prepMinutes = `Hazırlanma süresi 1 ile ${PREP_MINUTES_MAX} dakika arasında olmalıdır.`;
            else prepMinutes = parsed;
        }
        let taxRate: number | null = null;
        if (!form.useCategoryTax) {
            const parsed = Number(form.taxRate.replace(',', '.'));
            if (form.taxRate.trim() === '' || !Number.isFinite(parsed) || parsed < 0 || parsed > 100)
                errors.taxRate = 'KDV oranı 0 ile 100 arasında olmalıdır.';
            else taxRate = parsed;
        }
        if (Object.keys(errors).length > 0) { setFieldErrors(errors); return; }
        setFieldErrors({});
        setIsSaving(true);
        try {
            let productId: string | undefined = editProduct?.id;
            if (editProduct) {
                const currentIsActive = products.find(p => p.id === editProduct.id)?.isActive ?? form.isActive;
                await productService.updateProduct({
                    id: form.id, name: form.name, price: form.price, cost: form.cost, categoryId: form.categoryId, isActive: currentIsActive,
                    description: form.description, isFeatured: form.isFeatured,
                    // Yalnız değiştiyse gönderilir: açık kalan "Yeni" etiketinin 30 günü her kayıtta baştan başlamaz.
                    isNew: form.isNew !== (editProduct.isNew ?? false) ? form.isNew : undefined,
                    prepMinutes, taxRate,
                    allergens: form.allergens, dietTags: form.dietTags,
                });
            } else {
                await productService.createProduct({
                    name: form.name, price: form.price, cost: form.cost, categoryId: form.categoryId, isActive: true,
                    description: form.description, isFeatured: form.isFeatured, isNew: form.isNew || undefined,
                    prepMinutes, taxRate,
                    allergens: form.allergens, dietTags: form.dietTags,
                });
                const created = await productService.getProductsWithCost();
                setProducts(created);
                productId = created.find(p => p.name === form.name && p.categoryId === form.categoryId)?.id;
            }

            if (productId && pendingImage) {
                try {
                    await productService.uploadProductImage(productId, pendingImage.blob);
                } catch (imgErr: unknown) {
                    if (axios.isAxiosError(imgErr)) {
                        toast.error(imgErr.response?.data?.error ?? imgErr.response?.data?.message ?? 'Görsel yüklenemedi. Ürünü daha sonra düzenleyerek tekrar deneyebilirsiniz.');
                    }
                }
            } else if (productId && pendingStock) {
                try {
                    await productService.setStockImage(productId, pendingStock.id);
                } catch (stockErr: unknown) {
                    toast.error(getApiErrorMessage(stockErr, 'Hazır görsel kaydedilemedi. Ürünü daha sonra düzenleyerek tekrar deneyebilirsiniz.'));
                }
            }

            const updated = await productService.getProductsWithCost();
            setProducts(updated);
            closeModal();
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                setFieldErrors({ name: err.response?.data?.error ?? err.response?.data?.message ?? 'Ürün kaydedilemedi.' });
            }
        } finally {
            setIsSaving(false);
        }
    };

    const formDirty = isModalOpen && (
        JSON.stringify(form) !== JSON.stringify(initialForm) || pendingImage !== null || pendingStock !== null
    );

    const header = (
        <PageHeader
            title="Yemeklerimiz"
            description={load.status === 'ready' ? `${activeCount} aktif ürün` : undefined}
            actions={<>
                {categories.length > 0 && <SortModeButton active={sorting} onToggle={() => setSorting(v => !v)} />}
                {!sorting && (
                    <Button variant="primary" size="lg" onClick={openCreateModal} className="px-4">
                        <Plus aria-hidden="true" />
                        Ürün Ekle
                    </Button>
                )}
            </>}
        />
    );

    // Sıralama modu: kartlar ve düzenleme düğmeleri yerine sürüklenebilir kategori/ürün listeleri.
    if (sorting) {
        return (
            <div className="space-y-5">
                {header}
                <MenuOrderPanel
                    categories={categories}
                    products={products}
                    initialCategoryId={selectedCategory === 'all' ? null : selectedCategory}
                    onCategoriesChange={setCategories}
                    onProductsChange={setProducts}
                />
            </div>
        );
    }

    return (
        <div className="space-y-5">
            {header}

            {/* Applied Tax Rate Info */}
            {(() => {
                const activeCat = selectedCategory !== 'all' ? categories.find(c => c.id === selectedCategory) : null;
                const rate = activeCat ? activeCat.effectiveTaxRate : branchTaxRate;
                if (rate === null || rate === undefined) return null;
                const isInherited = activeCat ? activeCat.taxRate === null : true;
                return (
                    <div className="flex items-center gap-3 flex-wrap rounded-xl border border-border bg-card px-5 py-3.5">
                        <span className="text-sm text-foreground">
                            {activeCat ? `"${activeCat.name}" için KDV:` : 'Genel KDV Oranı:'}
                        </span>
                        {activeCat && isEditingBannerTaxRate ? (
                            <>
                                <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer select-none whitespace-nowrap">
                                    <input
                                        type="checkbox"
                                        checked={bannerUseGeneralTaxRate}
                                        onChange={e => setBannerUseGeneralTaxRate(e.target.checked)}
                                        className="h-3.5 w-3.5 rounded border-border"
                                    />
                                    Genel KDV'yi kullan
                                </label>
                                {!bannerUseGeneralTaxRate && (
                                    <input
                                        type="number"
                                        min={0}
                                        max={100}
                                        step="0.01"
                                        autoFocus
                                        value={bannerTaxRateInput}
                                        onChange={e => setBannerTaxRateInput(e.target.value)}
                                        onKeyDown={e => {
                                            if (e.key === 'Enter') saveBannerTaxRate(activeCat);
                                            if (e.key === 'Escape') cancelBannerTaxRateEdit();
                                        }}
                                        className="w-24 px-3 py-1.5 rounded-full text-sm border border-ring bg-field text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
                                    />
                                )}
                                <button
                                    onClick={() => saveBannerTaxRate(activeCat)}
                                    disabled={bannerTaxRateSaving}
                                    className="p-1.5 rounded-full bg-rb-green-bg text-rb-green hover:opacity-80 transition-colors disabled:opacity-50"
                                >
                                    <Check className="h-4 w-4" />
                                </button>
                                <button
                                    onClick={cancelBannerTaxRateEdit}
                                    className="p-1.5 rounded-full bg-muted text-muted-foreground hover:text-foreground transition-colors"
                                >
                                    <X className="h-4 w-4" />
                                </button>
                            </>
                        ) : (
                            <>
                                <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-rb-green-bg text-rb-green">
                                    %{rate} — {isInherited ? 'Genel Orandan' : 'Kategoriye Özel'}
                                </span>
                                {activeCat && (
                                    <button
                                        onClick={() => startBannerTaxRateEdit(activeCat)}
                                        className="px-3 py-1.5 rounded-lg border border-border text-xs font-medium text-foreground hover:bg-muted transition-colors"
                                    >
                                        {isInherited ? 'Bu Kategori İçin Özel KDV' : "KDV'yi Düzenle"}
                                    </button>
                                )}
                            </>
                        )}
                        {activeCat && (
                            <button type="button" onClick={() => setAvailabilityCategory(activeCat)}
                                title="Bu kategorinin müşteri QR ve online siparişte seçilebileceği saatler"
                                className="ml-auto flex min-h-8 items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted transition-colors">
                                <span className="text-muted-foreground">Servis saatleri:</span>
                                <span className="font-semibold">{activeCat.availabilityLabel || 'Her zaman'}</span>
                                {activeCat.availableNow === false && (
                                    <span className="rounded-full bg-rb-amber-bg px-1.5 py-0.5 text-[11px] font-bold text-rb-amber">Şu an kapalı</span>
                                )}
                            </button>
                        )}
                        {activeCat && (
                            <label className="flex items-center gap-2 text-sm text-foreground">
                                <span className="text-muted-foreground">Sitede görünüm</span>
                                <select value={activeCat.menuDisplay === 2 ? 2 : 1} disabled={menuDisplaySaving}
                                    onChange={e => saveMenuDisplay(activeCat, Number(e.target.value) as CategoryMenuDisplay)}
                                    title="Sitenin menü sayfasında bu kategorinin ürünleri: fotoğraflı kartlar (varsayılan) ya da fotoğrafsız sıkı liste (ad, fiyat, ekle)."
                                    className="h-8 rounded-lg border border-border bg-background px-2 text-sm text-foreground disabled:opacity-50">
                                    <option value={1}>Fotoğraflı kart</option>
                                    <option value={2}>Liste (fotoğrafsız)</option>
                                </select>
                            </label>
                        )}
                    </div>
                );
            })()}

            {availabilityCategory && (
                <CategoryAvailabilityModal
                    category={availabilityCategory}
                    onClose={() => setAvailabilityCategory(null)}
                    onSaved={() => { categoryService.getCategories().then(setCategories).catch(() => {}); }}
                />
            )}

            {/* Kategori çipleri: veri gelmeden "Tümü 0" görünmesin. */}
            {load.status === 'ready' && <div className="flex gap-2 flex-wrap">
                <Chip selected={selectedCategory === 'all'} count={products.length} onClick={() => setSelectedCategory('all')}>
                    Tümü
                </Chip>
                {categoryCounts.map(({ category: cat, count }) => (
                    editCategory?.id === cat.id ? (
                        <div key={cat.id} className="flex items-center gap-1.5">
                            <input
                                autoFocus
                                value={newCategoryName}
                                onChange={e => setNewCategoryName(e.target.value)}
                                onKeyDown={e => {
                                    if (e.key === 'Enter') handleSaveCategory();
                                    if (e.key === 'Escape') cancelCategoryEdit();
                                }}
                                className="px-4 py-1.5 rounded-full text-sm border border-ring bg-field text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/30 w-40"
                            />
                            <button
                                onClick={handleSaveCategory}
                                disabled={savingCategory}
                                className="p-1.5 rounded-full bg-rb-green-bg text-rb-green hover:opacity-80 transition-colors disabled:opacity-50"
                            >
                                <Check className="h-4 w-4" />
                            </button>
                            <button
                                onClick={cancelCategoryEdit}
                                className="p-1.5 rounded-full bg-muted text-muted-foreground hover:text-foreground transition-colors"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>
                    ) : (
                        // Çip + düzenle/sil: görünüm Chip ile aynı (chipVariants), içinde üç ayrı düğme.
                        <div
                            key={cat.id}
                            className={cn(chipVariants({ selected: selectedCategory === cat.id }), "gap-0.5 pr-1 pl-0")}
                        >
                            <button
                                type="button"
                                aria-pressed={selectedCategory === cat.id}
                                onClick={() => setSelectedCategory(cat.id)}
                                className="flex h-full items-center gap-1.5 rounded-full pl-3.5 pr-1 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                            >
                                {cat.name}
                                <span className={cn("tabular-nums", selectedCategory === cat.id ? "opacity-75" : "text-muted-foreground")}>{count}</span>
                            </button>
                            <button
                                onClick={() => startEditCategory(cat)}
                                aria-label={`${cat.name} kategorisini düzenle`}
                                className={cn(
                                    "flex size-7 items-center justify-center rounded-full transition-colors",
                                    selectedCategory === cat.id ? "hover:bg-background/20" : "hover:bg-muted"
                                )}
                            >
                                <Pencil className="h-3 w-3" />
                            </button>
                            <button
                                onClick={() => setCategoryDeleteTargetId(cat.id)}
                                aria-label={`${cat.name} kategorisini sil`}
                                className={cn(
                                    "flex size-7 items-center justify-center rounded-full transition-colors",
                                    selectedCategory === cat.id ? "hover:bg-background/20" : "hover:bg-muted"
                                )}
                            >
                                <Trash2 className="h-3 w-3" />
                            </button>
                        </div>
                    )
                ))}
                {isAddingCategory ? (
                    <div className="flex items-center gap-1.5">
                        <input
                            autoFocus
                            value={newCategoryName}
                            onChange={e => setNewCategoryName(e.target.value)}
                            onKeyDown={e => {
                                if (e.key === 'Enter') handleSaveCategory();
                                if (e.key === 'Escape') cancelCategoryEdit();
                            }}
                            placeholder="Kategori adı..."
                            className="px-4 py-1.5 rounded-full text-sm border border-ring bg-field text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/30 w-40"
                        />
                        <button
                            onClick={handleSaveCategory}
                            disabled={savingCategory}
                            className="p-1.5 rounded-full bg-rb-green-bg text-rb-green hover:opacity-80 transition-colors disabled:opacity-50"
                        >
                            <Check className="h-4 w-4" />
                        </button>
                        <button
                            onClick={cancelCategoryEdit}
                            className="p-1.5 rounded-full bg-muted text-muted-foreground hover:text-foreground transition-colors"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>
                ) : (
                    <Chip onClick={startAddCategory} className="border-dashed">
                        <Plus aria-hidden="true" />
                        Kategori Ekle
                    </Chip>
                )}
            </div>}

            {categories.length > 0 && (
                <SuggestedChips
                    options={CATEGORY_SUGGESTIONS}
                    existingNames={categories.map(c => c.name)}
                    onPick={quickAddCategory}
                    storageKey="menu.categorySuggestionsOpen"
                />
            )}

            {withoutPhotoOnly && (
                <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rb-gold/40 bg-rb-gold-bg px-4 py-3 text-sm">
                    <span className="text-foreground">
                        <span className="font-semibold">Fotoğrafsız ürünler ({products.filter(p => p.isActive && !p.imageUrl).length}).</span>{' '}
                        Ürünü düzenleyip fotoğraf yükleyin ya da <span className="font-semibold">“Hazır görsellerden seç”</span> ile hazır görsel arşivinden seçin.
                    </span>
                    <button type="button" onClick={() => setSearchParams({})} className="font-semibold text-foreground underline underline-offset-4">Tümünü göster</button>
                </div>
            )}

            {/* Kartlar */}
            <QueryState
                state={load}
                errorTitle="Menü yüklenemedi"
                loading={<SkeletonCards count={8} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4" cardClassName="h-72" />}
            >
            {() => products.length === 0 ? (
                <EmptyState
                    icon={UtensilsCrossed}
                    title={categories.length === 0 ? 'Önce bir kategori oluştur' : 'Henüz yemek yok'}
                    description={categories.length === 0
                        ? 'Ana yemekler, içecekler gibi başlıklar. Ürünler bu başlıkların altında listelenir; sık kullanılanlardan tek tıkla başla ya da kendi başlığını yaz.'
                        : 'Fiyatlarıyla birlikte ürünleri ekle. Garson ekranında sipariş alırken bu liste görünür.'}
                    quickAdds={categories.length === 0
                        ? { options: CATEGORY_SUGGESTIONS, onPick: quickAddCategory }
                        : undefined}
                    action={categories.length === 0
                        ? { label: 'Kendi kategorini ekle', onClick: startAddCategory }
                        : { label: 'İlk ürünü ekle', onClick: openCreateModal }}
                    hint={categories.length === 0
                        ? 'Kurulum listesinde 1. adım · sonra ürün, bölge, masa, kasa, personel'
                        : 'Kurulum listesinde 2. adım · sonra bölge, masa, kasa, personel'}
                />
            ) : filteredProducts.length === 0 ? (
                <SearchEmptyState
                    noun="ürün"
                    title="Bu kategoride ürün yok"
                    description="Ürün eklerken bu kategoriyi seç ya da tüm ürünlere dön."
                    onClear={() => setSelectedCategory('all')}
                    clearLabel="Tüm ürünleri göster"
                />
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    {filteredProducts.map(product => (
                        <Card key={product.id} className="h-full">
                            <div className="aspect-video rounded-lg bg-muted flex items-center justify-center overflow-hidden">
                                {product.imageUrl ? (
                                    <img
                                        src={product.imageUrl}
                                        alt={product.name}
                                        loading="lazy"
                                        className="h-full w-full object-cover"
                                    />
                                ) : (
                                    <ImageIcon className="h-6 w-6 text-muted-foreground/40" />
                                )}
                            </div>

                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <p className="text-body font-semibold text-foreground">{product.name}</p>
                                    <p className="text-xs text-muted-foreground truncate">{product.categoryName}</p>
                                    {(product.prepMinutes != null || product.taxRate != null) && (
                                        <p className="text-xs text-muted-foreground truncate">
                                            {[
                                                product.prepMinutes != null ? `~${product.prepMinutes} dk` : null,
                                                product.taxRate != null ? `KDV %${product.taxRate} (özel)` : null,
                                            ].filter(Boolean).join(' · ')}
                                        </p>
                                    )}
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                    {product.isOutOfStock && <Badge variant="danger">Tükendi</Badge>}
                                    <Badge variant={product.isActive ? 'success' : 'neutral'}>
                                        {product.isActive ? 'Aktif' : 'Pasif'}
                                    </Badge>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        onClick={() => openEditModal(product)}
                                        aria-label={`${product.name} ürününü düzenle`}
                                        className="text-muted-foreground"
                                    >
                                        <Pencil className="size-3.5" aria-hidden="true" />
                                    </Button>
                                </div>
                            </div>

                            {/* Alt blok (fiyat + çizgi + anahtarlar) karta en alta itilir; isteğe bağlı satırlar
                                olsa da olmasa da aynı satırdaki kartlarda fiyat ve çizgi hizalı kalır. */}
                            <div className="mt-auto space-y-3">
                                <div className="flex items-baseline justify-between gap-2">
                                    <p className="text-title font-bold tabular-nums text-foreground">{formatPrice(product.price)} ₺</p>
                                    {(() => {
                                        const hint = profitHint(product.price, product.cost);
                                        return hint && (
                                            <p className={cn("text-xs truncate", hint.isLoss ? "text-destructive" : "text-muted-foreground")}>
                                                {hint.text}
                                            </p>
                                        );
                                    })()}
                                </div>

                                <div className="border-t border-border pt-3 flex items-center justify-between gap-2">
                                    <Switch
                                        checked={product.isActive}
                                        onCheckedChange={() => handleToggleActive(product)}
                                        label={<span className="text-xs text-muted-foreground">{product.isActive ? 'Satışta' : 'Satış dışı'}</span>}
                                    />
                                    <Switch
                                        checked={!!product.isOutOfStock}
                                        onCheckedChange={() => handleToggleStock(product)}
                                        onClassName="bg-rb-red"
                                        aria-label={`${product.name}: tükendi`}
                                        label={<span className="text-xs text-muted-foreground">Tükendi</span>}
                                    />
                                    <Button
                                        variant="destructive"
                                        size="sm"
                                        onClick={() => setDeleteTargetId(product.id)}
                                        aria-label={`${product.name} ürününü sil`}
                                    >
                                        Sil
                                    </Button>
                                </div>
                            </div>
                        </Card>
                    ))}
                </div>
            )}
            </QueryState>

            {/* Modal */}
            {isModalOpen && (
                <Modal onClose={closeModal} dirty={formDirty || isSaving} overlayClassName="bg-black/40 backdrop-blur-sm">
                    <ModalPanel size="xl" className="sm:max-h-[90dvh]">
                        <ModalHeader title={editProduct ? 'Ürünü Düzenle' : 'Ürün Ekle'} onClose={closeModal} closeDisabled={isSaving} />

                        <form onSubmit={handleSubmit} className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4">
                            <div>
                                <label className={labelClass}>Ürün Görseli</label>
                                {(() => {
                                    const currentImageSrc = pendingImage?.previewUrl ?? pendingStock?.url ?? editProduct?.imageUrl;
                                    return currentImageSrc ? (
                                        <div className="w-full aspect-video rounded-lg overflow-hidden border border-border bg-muted/50">
                                            <img
                                                src={currentImageSrc}
                                                alt={form.name || 'Ürün görseli'}
                                                className="h-full w-full object-cover"
                                            />
                                        </div>
                                    ) : (
                                        <div className="w-full aspect-video rounded-lg border border-dashed border-border bg-muted/50 flex flex-col items-center justify-center gap-1.5 text-muted-foreground">
                                            <ImageIcon className="h-6 w-6" />
                                            <span className="text-xs">Henüz görsel yok</span>
                                        </div>
                                    );
                                })()}
                                <div className="flex items-center gap-3 mt-2">
                                    <label
                                        htmlFor="product-image-input"
                                        className="inline-flex items-center gap-1.5 text-xs font-medium text-rb-gold hover:opacity-80 cursor-pointer transition-opacity"
                                    >
                                        <Upload className="h-3.5 w-3.5" />
                                        {(pendingImage ?? pendingStock ?? editProduct?.imageUrl) ? 'Farklı görsel yükle' : 'Görsel seç'}
                                    </label>
                                    <button
                                        type="button"
                                        onClick={() => setIsStockPickerOpen(true)}
                                        className="inline-flex items-center gap-1.5 text-xs font-medium text-rb-gold hover:opacity-80 transition-opacity"
                                    >
                                        <Images className="h-3.5 w-3.5" />
                                        Hazır görsellerden seç
                                    </button>
                                    {(pendingImage ?? pendingStock ?? editProduct?.imageUrl) && (
                                        <button
                                            type="button"
                                            onClick={handleRecropExisting}
                                            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
                                        >
                                            <Crop className="h-3.5 w-3.5" />
                                            Yeniden kırp
                                        </button>
                                    )}
                                </div>
                                {pendingStock && (
                                    <p className="mt-1.5 text-xs text-muted-foreground">Hazır görsel: {pendingStock.title} (kaydedince uygulanır)</p>
                                )}
                                <input
                                    id="product-image-input"
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp"
                                    className="hidden"
                                    onChange={handleImageFileSelected}
                                />
                            </div>

                            <div>
                                <label className={labelClass}>Ad (Türkçe)</label>
                                <input
                                    className={cn(inputClass, fieldErrors.name && "border-destructive")}
                                    placeholder="Izgara Köfte"
                                    value={form.name}
                                    onChange={e => setForm({ ...form, name: e.target.value })}
                                    autoFocus
                                />
                                {fieldErrors.name && <p className="text-xs text-destructive mt-1">{fieldErrors.name}</p>}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label className={labelClass}>Fiyat (₺)</label>
                                    <input
                                        type="number"
                                        min={0}
                                        className={cn(inputClass, fieldErrors.price && "border-destructive")}
                                        placeholder="₺"
                                        value={form.price || ''}
                                        onChange={e => setForm({ ...form, price: Number(e.target.value) })}
                                    />
                                    {fieldErrors.price && <p className="text-xs text-destructive mt-1">{fieldErrors.price}</p>}
                                </div>
                                <div>
                                    <label htmlFor="product-cost" className={labelClass}>
                                        Maliyet (₺) <span className="font-normal text-muted-foreground">(isteğe bağlı)</span>
                                    </label>
                                    <input
                                        id="product-cost"
                                        type="number"
                                        min={0}
                                        step="0.01"
                                        className={cn(inputClass, fieldErrors.cost && "border-destructive")}
                                        placeholder="₺"
                                        value={form.cost || ''}
                                        onChange={e => setForm({ ...form, cost: Number(e.target.value) })}
                                    />
                                    {(() => {
                                        if (fieldErrors.cost) return <p className="text-xs text-destructive mt-1">{fieldErrors.cost}</p>;
                                        const hint = profitHint(form.price, form.cost);
                                        return hint
                                            ? <p className={cn("text-xs mt-1", hint.isLoss ? "text-destructive" : "text-muted-foreground")}>{hint.text}</p>
                                            : <p className="text-xs text-muted-foreground mt-1">Yalnızca yöneticiler görür.</p>;
                                    })()}
                                </div>
                            </div>

                            <div>
                                <label className={labelClass}>Kategori</label>
                                <select
                                    className={cn(inputClass, fieldErrors.categoryId && "border-destructive")}
                                    value={form.categoryId}
                                    onChange={e => setForm({ ...form, categoryId: e.target.value })}
                                >
                                    <option value="">Kategori seçin</option>
                                    {categories.map(c => (
                                        <option key={c.id} value={c.id}>{c.name}</option>
                                    ))}
                                </select>
                                {fieldErrors.categoryId && <p className="text-xs text-destructive mt-1">{fieldErrors.categoryId}</p>}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label htmlFor="product-prep" className={labelClass}>
                                        Hazırlanma süresi <span className="font-normal text-muted-foreground">(dk · isteğe bağlı)</span>
                                    </label>
                                    <input
                                        id="product-prep"
                                        type="number"
                                        inputMode="numeric"
                                        min={1}
                                        max={PREP_MINUTES_MAX}
                                        className={cn(inputClass, fieldErrors.prepMinutes && "border-destructive")}
                                        placeholder="Örn. 15"
                                        value={form.prepMinutes}
                                        onChange={e => setForm({ ...form, prepMinutes: e.target.value })}
                                    />
                                    {fieldErrors.prepMinutes
                                        ? <p className="text-xs text-destructive mt-1">{fieldErrors.prepMinutes}</p>
                                        : <p className="text-xs text-muted-foreground mt-1">Müşteri menüsünde, garsonda ve mutfakta görünür; süre aşılınca panele uyarı düşer.</p>}
                                </div>
                                <div>
                                    <label htmlFor="product-tax" className={labelClass}>KDV</label>
                                    {(() => {
                                        const cat = categories.find(c => c.id === form.categoryId);
                                        const inherited = cat?.effectiveTaxRate ?? branchTaxRate;
                                        return (
                                            <select
                                                id="product-tax"
                                                className={inputClass}
                                                value={form.useCategoryTax ? 'category' : 'custom'}
                                                onChange={e => setForm({ ...form, useCategoryTax: e.target.value === 'category' })}
                                            >
                                                <option value="category">
                                                    Kategori varsayılanı{inherited != null ? ` (%${inherited})` : ''}
                                                </option>
                                                <option value="custom">Bu ürüne özel oran</option>
                                            </select>
                                        );
                                    })()}
                                    {!form.useCategoryTax && (
                                        <div className="relative mt-2">
                                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">%</span>
                                            <input
                                                aria-label="Ürüne özel KDV oranı"
                                                inputMode="decimal"
                                                className={cn(inputClass, "pl-7", fieldErrors.taxRate && "border-destructive")}
                                                placeholder="Örn. 20"
                                                value={form.taxRate}
                                                onChange={e => setForm({ ...form, taxRate: e.target.value })}
                                            />
                                        </div>
                                    )}
                                    {fieldErrors.taxRate && <p className="text-xs text-destructive mt-1">{fieldErrors.taxRate}</p>}
                                </div>
                            </div>

                            <div>
                                <label htmlFor="product-description" className={labelClass}>
                                    Kısa açıklama <span className="font-normal text-muted-foreground">(isteğe bağlı · sitede görünür)</span>
                                </label>
                                <input
                                    id="product-description"
                                    className={cn(inputClass, fieldErrors.description && "border-destructive")}
                                    placeholder="Çift shot, günün çekirdeği"
                                    maxLength={160}
                                    value={form.description}
                                    onChange={e => setForm({ ...form, description: e.target.value })}
                                />
                                {fieldErrors.description && <p className="text-xs text-destructive mt-1">{fieldErrors.description}</p>}
                            </div>

                            <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border px-3 py-2.5">
                                <input
                                    type="checkbox"
                                    className="mt-0.5 h-4 w-4 accent-[var(--rb-gold)]"
                                    checked={form.isFeatured}
                                    onChange={e => setForm({ ...form, isFeatured: e.target.checked })}
                                />
                                <span className="flex flex-col">
                                    <span className="text-sm font-medium text-foreground">Sitede ve QR menüde öne çıkar</span>
                                    <span className="text-xs text-muted-foreground">Restoran sitesinin ana sayfasında "Ustanın seçtikleri" bölümünde ve masa QR menüsünün başındaki "Öne Çıkanlar" bölümünde gösterilir.</span>
                                </span>
                            </label>

                            <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border px-3 py-2.5">
                                <input
                                    type="checkbox"
                                    className="mt-0.5 h-4 w-4 accent-[var(--rb-gold)]"
                                    checked={form.isNew}
                                    onChange={e => setForm({ ...form, isNew: e.target.checked })}
                                />
                                <span className="flex flex-col">
                                    <span className="text-sm font-medium text-foreground">“Yeni” etiketi</span>
                                    <span className="text-xs text-muted-foreground">
                                        {editProduct?.isNew && editProduct.newUntil && form.isNew
                                            ? `Sitenin menüsünde “Yeni” yazar; ${new Date(editProduct.newUntil).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })} tarihinde kendiliğinden kalkar.`
                                            : 'Sitenin menüsünde “Yeni” yazar; 30 gün sonra kendiliğinden kalkar.'}
                                    </span>
                                </span>
                            </label>

                            <DietaryChips
                                legend="İçerir (alerjenler)"
                                hint="Müşteri menüsünde uyarı olarak görünür. Emin olmadığınız alerjeni işaretleyin."
                                options={ALLERGENS}
                                value={form.allergens}
                                onChange={allergens => setForm({ ...form, allergens })}
                            />
                            <DietaryChips
                                legend="Uygun"
                                hint="Yalnız gerçekten sağlıyorsa işaretleyin. Acılı bir bilgi etiketidir."
                                options={DIET_TAGS}
                                value={form.dietTags}
                                onChange={dietTags => setForm({ ...form, dietTags })}
                            />
                        </form>

                        <ModalFooter>
                            <Button variant="secondary" size="lg" onClick={closeModal} disabled={isSaving} className="px-4">
                                İptal
                            </Button>
                            <Button variant="primary" size="lg" onClick={handleSubmit} loading={isSaving} className="px-4">
                                {isSaving ? 'Kaydediliyor...' : 'Kaydet'}
                            </Button>
                        </ModalFooter>
                    </ModalPanel>
                </Modal>
            )}

            {isStockPickerOpen && (
                <StockImagePickerModal
                    initialQuery={form.name}
                    onClose={() => setIsStockPickerOpen(false)}
                    onSelect={handleStockSelected}
                />
            )}

            {/* Görsel Kırpma */}
            {cropSource && (
                <ImageCropModal
                    imageSrc={cropSource.src}
                    onCancel={closeCropModal}
                    onConfirm={handleCropConfirm}
                />
            )}

            {/* Delete Confirm */}
            <AlertDialog open={deleteTargetId !== null} onOpenChange={open => !open && closeProductDeleteDialog()}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Ürünü sil</AlertDialogTitle>
                        <AlertDialogDescription>
                            {productDeleteError ?? "Bu ürünü silmek istediğinizden emin misiniz? Bu işlem geri alınamaz."}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>İptal</AlertDialogCancel>
                        {!productDeleteError && (
                            <Button variant="danger" onClick={handleDelete}>Sil</Button>
                        )}
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* Kategori Silme Onay */}
            <AlertDialog open={categoryDeleteTargetId !== null} onOpenChange={open => !open && closeCategoryDeleteDialog()}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Kategoriyi sil</AlertDialogTitle>
                        <AlertDialogDescription>
                            {categoryDeleteError ?? "Bu kategoriyi silmek istediğinizden emin misiniz? Bu işlem geri alınamaz."}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>İptal</AlertDialogCancel>
                        {!categoryDeleteError && (
                            <Button variant="danger" onClick={handleDeleteCategory}>Sil</Button>
                        )}
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}

// Ürün formunda sabit listeden çoklu seçim: "İçerir" (alerjen uyarısı) ve "Uygun" (iddia) iki ayrı grup.
function DietaryChips({ legend, hint, options, value, onChange }: {
    legend: string;
    hint: string;
    options: readonly DietaryOption[];
    value: number;
    onChange: (value: number) => void;
}) {
    const selected = flagsToLabel(value, options);
    return (
        <fieldset className="rounded-lg border border-border px-3 py-2.5">
            <legend className="px-1 text-sm font-medium text-foreground">{legend}</legend>
            <p className="text-xs text-muted-foreground">{hint}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
                {options.map(o => {
                    const on = (value & o.value) !== 0;
                    return (
                        <Chip key={o.value} size="sm" selected={on} title={o.hint}
                            onClick={() => onChange(toggleFlag(value, o.value))}>
                            {on && <Check className="size-3.5" aria-hidden="true" />}
                            {o.label}
                        </Chip>
                    );
                })}
            </div>
            {selected && <p className="mt-2 text-xs text-muted-foreground">Seçili: {selected}</p>}
        </fieldset>
    );
}

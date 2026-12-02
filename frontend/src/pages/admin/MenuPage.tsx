import { useEffect, useRef, useState, type ReactNode } from "react";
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
import { formatDateLong, formatPrice, parseAmount } from '@/lib/format';
import { Switch } from '@/components/ui/switch';
import { Modal, ModalFooter, ModalHeader, ModalPanel } from '@/components/ui/modal';
import { PageHeader } from '@/components/ui/page-header';
import { Chip, chipVariants } from '@/components/ui/chip';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { QueryState } from '@/components/ui/query-state';
import { SkeletonCards } from '@/components/ui/skeleton';
import { useLoader } from '@/lib/useLoader';
import { Field, FieldGroup } from '@/components/ui/field';
import { Input, NativeSelect } from '@/components/ui/input';
import { getApiErrorMessage } from '@/lib/apiError';
import { SortModeButton } from '@/components/dnd/SortMode';
import MenuOrderPanel from './components/MenuOrderPanel';
import CategoryAvailabilityModal from './components/CategoryAvailabilityModal';
import { ALLERGENS, DIET_TAGS, flagsToLabel, toggleFlag, type DietaryOption } from '@/features/products/dietaryTags';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import SetMenusPage from './SetMenusPage';


// Hazırlanma süresi ve KDV metin olarak tutulur: boş alan "yok / kategori varsayılanı" demektir.
// Fiyat ve maliyet de metin: Türkçe virgül ("35,50") yazılabilsin, kaydederken parseAmount ile sayıya çevrilir.
const EMPTY_FORM = {
    name: '', price: '', cost: '', categoryId: '', isActive: true, id: '', description: '', isFeatured: false, isNew: false,
    prepMinutes: '', useCategoryTax: true, taxRate: '',
    // Alerjen ve diyet etiketleri (bayrak; features/products/dietaryTags).
    allergens: 0, dietTags: 0,
};
const PREP_MINUTES_MAX = 240;

/** Kayıtlı tutarı forma yazar: 35.5 → "35,5", 0 → "" (boş alan). */
function amountToInput(value: number | null | undefined): string {
    return value ? String(value).replace('.', ',') : '';
}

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

// "Yemeklerimiz" iki sekme: ürünler ve set menüler. Sekme adreste (?sekme=set-menuler) tutulur; geri tuşu ve paylaşılan
// bağlantı aynı sekmeyi açar. Eski /admin/set-menus adresi buraya yönlenir (App.tsx).
type MenuTab = 'urunler' | 'set-menuler';

export default function MenuPage() {
    const [searchParams, setSearchParams] = useSearchParams();
    const tab: MenuTab = searchParams.get('sekme') === 'set-menuler' ? 'set-menuler' : 'urunler';

    // Sekme değişince adres yenilenir (push): geri tuşu önceki sekmeye döner. Ürün filtresi (?fotografsiz) sekmeyle düşer.
    const changeTab = (value: string) => {
        if (value === tab) return;
        setSearchParams(value === 'set-menuler' ? { sekme: 'set-menuler' } : {});
    };

    const tabs = (
        <Tabs value={tab} onValueChange={changeTab}>
            <TabsList
                variant="line"
                aria-label="Yemeklerimiz bölümleri"
                className="w-full justify-start border-b border-border group-data-horizontal/tabs:h-auto [&>[data-slot=tabs-trigger]]:h-10 [&>[data-slot=tabs-trigger]]:flex-none"
            >
                <TabsTrigger value="urunler" className="px-3 text-body">Ürünler</TabsTrigger>
                <TabsTrigger value="set-menuler" className="px-3 text-body">Set menüler</TabsTrigger>
            </TabsList>
        </Tabs>
    );

    return tab === 'set-menuler' ? <SetMenusPage tabs={tabs} /> : <ProductsTab tabs={tabs} />;
}

function ProductsTab({ tabs }: { tabs: ReactNode }) {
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
    const [bannerTaxRateError, setBannerTaxRateError] = useState<string | null>(null);
    const imageInputRef = useRef<HTMLInputElement>(null);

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
        setBannerTaxRateInput(cat.taxRate !== null ? amountToInput(cat.taxRate) || '0' : '');
        setBannerTaxRateError(null);
        setIsEditingBannerTaxRate(true);
    };

    const cancelBannerTaxRateEdit = () => {
        setIsEditingBannerTaxRate(false);
        setBannerTaxRateInput('');
        setBannerTaxRateError(null);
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
            const parsed = parseAmount(bannerTaxRateInput);
            if (parsed === null || parsed > 100) {
                setBannerTaxRateError('KDV oranı 0 ile 100 arasında olmalıdır.');
                return;
            }
            taxRateValue = parsed;
        }
        setBannerTaxRateError(null);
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
            name: product.name, price: amountToInput(product.price), cost: amountToInput(product.cost), categoryId: product.categoryId, isActive: product.isActive, id: product.id,
            description: product.description ?? '', isFeatured: product.isFeatured ?? false, isNew: product.isNew ?? false,
            prepMinutes: product.prepMinutes != null ? String(product.prepMinutes) : '',
            useCategoryTax: product.taxRate == null,
            taxRate: product.taxRate != null ? amountToInput(product.taxRate) || '0' : '',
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
            toast.error(getApiErrorMessage(err, 'Satış durumu kaydedilemedi.'));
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
        const price = parseAmount(form.price);
        if (price === null || price <= 0) errors.price = form.price.trim() !== '' && price === null
            ? 'Geçerli bir fiyat girin (ör. 35,50).'
            : "Fiyat 0'dan büyük olmalıdır.";
        // Boş maliyet = girilmemiş (0).
        const cost = form.cost.trim() === '' ? 0 : parseAmount(form.cost);
        if (cost === null) errors.cost = 'Geçerli bir tutar girin (ör. 12,50).';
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
            const parsed = parseAmount(form.taxRate);
            if (parsed === null || parsed > 100)
                errors.taxRate = 'KDV oranı 0 ile 100 arasında olmalıdır.';
            else taxRate = parsed;
        }
        if (Object.keys(errors).length > 0 || price === null || cost === null) { setFieldErrors(errors); return; }
        setFieldErrors({});
        setIsSaving(true);
        try {
            let productId: string | undefined = editProduct?.id;
            if (editProduct) {
                const currentIsActive = products.find(p => p.id === editProduct.id)?.isActive ?? form.isActive;
                await productService.updateProduct({
                    id: form.id, name: form.name, price, cost, categoryId: form.categoryId, isActive: currentIsActive,
                    description: form.description, isFeatured: form.isFeatured,
                    // Yalnız değiştiyse gönderilir: açık kalan "Yeni" etiketinin 30 günü her kayıtta baştan başlamaz.
                    isNew: form.isNew !== (editProduct.isNew ?? false) ? form.isNew : undefined,
                    prepMinutes, taxRate,
                    allergens: form.allergens, dietTags: form.dietTags,
                });
            } else {
                await productService.createProduct({
                    name: form.name, price, cost, categoryId: form.categoryId, isActive: true,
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
                {tabs}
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
            {tabs}

            {/* Uygulanan KDV oranı + kategori ayarları */}
            {(() => {
                const activeCat = selectedCategory !== 'all' ? categories.find(c => c.id === selectedCategory) : null;
                const rate = activeCat ? activeCat.effectiveTaxRate : branchTaxRate;
                if (rate === null || rate === undefined) return null;
                const isInherited = activeCat ? activeCat.taxRate === null : true;
                return (
                    <Card padding="none" className="flex-row flex-wrap items-center gap-3 px-5 py-3.5">
                        <span className="text-body text-foreground">
                            {activeCat ? `"${activeCat.name}" için KDV:` : 'Genel KDV Oranı:'}
                        </span>
                        {activeCat && isEditingBannerTaxRate ? (
                            <>
                                <label className="flex cursor-pointer items-center gap-2 whitespace-nowrap text-label text-muted-foreground select-none">
                                    <input
                                        type="checkbox"
                                        checked={bannerUseGeneralTaxRate}
                                        onChange={e => { setBannerUseGeneralTaxRate(e.target.checked); setBannerTaxRateError(null); }}
                                        className="size-4 accent-[var(--rb-gold)]"
                                    />
                                    Genel KDV'yi kullan
                                </label>
                                {!bannerUseGeneralTaxRate && (
                                    <Input
                                        size="sm"
                                        inputMode="decimal"
                                        autoFocus
                                        aria-label="Kategoriye özel KDV oranı (%)"
                                        aria-invalid={bannerTaxRateError ? true : undefined}
                                        aria-describedby={bannerTaxRateError ? 'banner-tax-error' : undefined}
                                        placeholder="%"
                                        value={bannerTaxRateInput}
                                        onChange={e => { setBannerTaxRateInput(e.target.value); setBannerTaxRateError(null); }}
                                        onKeyDown={e => {
                                            if (e.key === 'Enter') saveBannerTaxRate(activeCat);
                                            if (e.key === 'Escape') cancelBannerTaxRateEdit();
                                        }}
                                        className="w-24"
                                    />
                                )}
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => saveBannerTaxRate(activeCat)}
                                    loading={bannerTaxRateSaving}
                                    aria-label="KDV oranını kaydet"
                                    className="text-rb-green hover:bg-rb-green-bg hover:text-rb-green"
                                >
                                    {!bannerTaxRateSaving && <Check aria-hidden="true" />}
                                </Button>
                                <Button variant="ghost" size="icon" onClick={cancelBannerTaxRateEdit} aria-label="Vazgeç" className="text-muted-foreground">
                                    <X aria-hidden="true" />
                                </Button>
                                {bannerTaxRateError && (
                                    <p id="banner-tax-error" role="alert" className="basis-full text-label text-rb-red">{bannerTaxRateError}</p>
                                )}
                            </>
                        ) : (
                            <>
                                <Badge variant="success" size="lg">
                                    %{rate} · {isInherited ? 'Genel orandan' : 'Kategoriye özel'}
                                </Badge>
                                {activeCat && (
                                    <Button variant="secondary" size="sm" onClick={() => startBannerTaxRateEdit(activeCat)}>
                                        {isInherited ? 'Bu kategori için özel KDV' : "KDV'yi düzenle"}
                                    </Button>
                                )}
                            </>
                        )}
                        {activeCat && (
                            <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => setAvailabilityCategory(activeCat)}
                                title="Bu kategorinin müşteri QR ve online siparişte seçilebileceği saatler"
                                className="ml-auto"
                            >
                                <span className="text-muted-foreground">Servis saatleri:</span>
                                <span className="font-semibold">{activeCat.availabilityLabel || 'Her zaman'}</span>
                                {activeCat.availableNow === false && <Badge variant="warning">Şu an kapalı</Badge>}
                            </Button>
                        )}
                        {activeCat && (
                            <div className="flex items-center gap-2">
                                <label htmlFor="category-menu-display" className="text-label text-muted-foreground">Sitede görünüm</label>
                                <NativeSelect
                                    id="category-menu-display"
                                    size="sm"
                                    wrapperClassName="w-48"
                                    value={activeCat.menuDisplay === 2 ? 2 : 1}
                                    disabled={menuDisplaySaving}
                                    onChange={e => saveMenuDisplay(activeCat, Number(e.target.value) as CategoryMenuDisplay)}
                                    title="Sitenin menü sayfasında bu kategorinin ürünleri: fotoğraflı kartlar (varsayılan) ya da fotoğrafsız sıkı liste (ad, fiyat, ekle)."
                                >
                                    <option value={1}>Fotoğraflı kart</option>
                                    <option value={2}>Liste (fotoğrafsız)</option>
                                </NativeSelect>
                            </div>
                        )}
                    </Card>
                );
            })()}

            {availabilityCategory && (
                <CategoryAvailabilityModal
                    category={availabilityCategory}
                    onClose={() => setAvailabilityCategory(null)}
                    onSaved={() => {
                        categoryService.getCategories().then(setCategories)
                            .catch(err => toast.error(getApiErrorMessage(err, 'Kategoriler yenilenemedi; sayfayı yenileyin.')));
                    }}
                />
            )}

            {/* Kategori çipleri: veri gelmeden "Tümü 0" görünmesin. */}
            {load.status === 'ready' && <div className="flex gap-2 flex-wrap">
                <Chip selected={selectedCategory === 'all'} count={products.length} onClick={() => setSelectedCategory('all')}>
                    Tümü
                </Chip>
                {categoryCounts.map(({ category: cat, count }) => (
                    editCategory?.id === cat.id ? (
                        <CategoryNameEditor
                            key={cat.id}
                            value={newCategoryName}
                            onChange={setNewCategoryName}
                            onSave={handleSaveCategory}
                            onCancel={cancelCategoryEdit}
                            saving={savingCategory}
                            label={`${cat.name} kategorisinin yeni adı`}
                        />
                    ) : (
                        // Çip + düzenle/sil: görünüm Chip ile aynı (chipVariants), içinde üç ayrı düğme.
                        <div
                            key={cat.id}
                            className={cn(chipVariants({ selected: selectedCategory === cat.id }), "gap-0.5 pr-0.5 pl-0")}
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
                                type="button"
                                onClick={() => startEditCategory(cat)}
                                aria-label={`${cat.name} kategorisini düzenle`}
                                className={cn(
                                    "flex size-8 items-center justify-center rounded-full outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
                                    selectedCategory === cat.id ? "hover:bg-background/20" : "hover:bg-muted"
                                )}
                            >
                                <Pencil className="size-3.5" aria-hidden="true" />
                            </button>
                            <button
                                type="button"
                                onClick={() => setCategoryDeleteTargetId(cat.id)}
                                aria-label={`${cat.name} kategorisini sil`}
                                className={cn(
                                    "flex size-8 items-center justify-center rounded-full outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
                                    selectedCategory === cat.id ? "hover:bg-background/20" : "hover:bg-muted"
                                )}
                            >
                                <Trash2 className="size-3.5" aria-hidden="true" />
                            </button>
                        </div>
                    )
                ))}
                {isAddingCategory ? (
                    <CategoryNameEditor
                        value={newCategoryName}
                        onChange={setNewCategoryName}
                        onSave={handleSaveCategory}
                        onCancel={cancelCategoryEdit}
                        saving={savingCategory}
                        label="Yeni kategori adı"
                        placeholder="Kategori adı..."
                    />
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
                <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rb-gold/40 bg-rb-gold-bg px-4 py-3 text-body">
                    <span className="text-foreground">
                        <span className="font-semibold">Fotoğrafsız ürünler ({products.filter(p => p.isActive && !p.imageUrl).length}).</span>{' '}
                        Ürünü düzenleyip fotoğraf yükleyin ya da <span className="font-semibold">“Hazır görsellerden seç”</span> ile hazır görsel arşivinden seçin.
                    </span>
                    <Button variant="link" onClick={() => setSearchParams({})} className="font-semibold text-foreground underline">Tümünü göster</Button>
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
                                    <ImageIcon className="size-6 text-muted-foreground/40" aria-hidden="true" />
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
                <Modal onClose={closeModal} dirty={formDirty || isSaving}>
                    <ModalPanel size="xl" className="sm:max-h-[90dvh]">
                        <ModalHeader title={editProduct ? 'Ürünü Düzenle' : 'Ürün Ekle'} onClose={closeModal} closeDisabled={isSaving} />

                        <form onSubmit={handleSubmit} noValidate className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4">
                            <FieldGroup legend="Ürün görseli" className="space-y-2">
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
                                            <ImageIcon className="size-6" aria-hidden="true" />
                                            <span className="text-xs">Henüz görsel yok</span>
                                        </div>
                                    );
                                })()}
                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                                    <Button variant="link" size="sm" className="text-label" onClick={() => imageInputRef.current?.click()}>
                                        <Upload aria-hidden="true" />
                                        {(pendingImage ?? pendingStock ?? editProduct?.imageUrl) ? 'Farklı görsel yükle' : 'Görsel seç'}
                                    </Button>
                                    <Button variant="link" size="sm" className="text-label" onClick={() => setIsStockPickerOpen(true)}>
                                        <Images aria-hidden="true" />
                                        Hazır görsellerden seç
                                    </Button>
                                    {(pendingImage ?? pendingStock ?? editProduct?.imageUrl) && (
                                        <Button variant="ghost" size="sm" className="text-label text-muted-foreground" onClick={handleRecropExisting}>
                                            <Crop aria-hidden="true" />
                                            Yeniden kırp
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
                                    ref={imageInputRef}
                                    id="product-image-input"
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp"
                                    className="hidden"
                                    tabIndex={-1}
                                    aria-hidden="true"
                                    onChange={handleImageFileSelected}
                                />
                            </FieldGroup>

                            <Field label="Ad (Türkçe)" error={fieldErrors.name}>
                                <Input
                                    placeholder="Izgara Köfte"
                                    value={form.name}
                                    onChange={e => setForm({ ...form, name: e.target.value })}
                                    autoFocus
                                />
                            </Field>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <Field label="Fiyat (₺)" error={fieldErrors.price}>
                                    <Input
                                        type="text"
                                        inputMode="decimal"
                                        placeholder="Örn. 35,50"
                                        className="tabular-nums"
                                        value={form.price}
                                        onChange={e => setForm({ ...form, price: e.target.value })}
                                    />
                                </Field>
                                {(() => {
                                    const hint = profitHint(parseAmount(form.price) ?? 0, parseAmount(form.cost) ?? 0);
                                    return (
                                        <Field
                                            label="Maliyet (₺)"
                                            error={fieldErrors.cost}
                                            hint={hint
                                                ? <span className={hint.isLoss ? 'text-rb-red' : undefined}>{hint.text}</span>
                                                : 'İsteğe bağlı · yalnızca yöneticiler görür.'}
                                        >
                                            <Input
                                                id="product-cost"
                                                type="text"
                                                inputMode="decimal"
                                                placeholder="Örn. 12,50"
                                                className="tabular-nums"
                                                value={form.cost}
                                                onChange={e => setForm({ ...form, cost: e.target.value })}
                                            />
                                        </Field>
                                    );
                                })()}
                            </div>

                            <Field label="Kategori" error={fieldErrors.categoryId}>
                                <NativeSelect
                                    value={form.categoryId}
                                    onChange={e => setForm({ ...form, categoryId: e.target.value })}
                                >
                                    <option value="">Kategori seçin</option>
                                    {categories.map(c => (
                                        <option key={c.id} value={c.id}>{c.name}</option>
                                    ))}
                                </NativeSelect>
                            </Field>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <Field
                                    label="Hazırlanma süresi (dk)"
                                    error={fieldErrors.prepMinutes}
                                    hint="İsteğe bağlı. Müşteri menüsünde, garsonda ve mutfakta görünür; süre aşılınca panele uyarı düşer."
                                >
                                    <Input
                                        id="product-prep"
                                        type="number"
                                        inputMode="numeric"
                                        min={1}
                                        max={PREP_MINUTES_MAX}
                                        placeholder="Örn. 15"
                                        value={form.prepMinutes}
                                        onChange={e => setForm({ ...form, prepMinutes: e.target.value })}
                                    />
                                </Field>
                                <div className="flex flex-col gap-3">
                                    {(() => {
                                        const cat = categories.find(c => c.id === form.categoryId);
                                        const inherited = cat?.effectiveTaxRate ?? branchTaxRate;
                                        return (
                                            <Field label="KDV">
                                                <NativeSelect
                                                    id="product-tax"
                                                    value={form.useCategoryTax ? 'category' : 'custom'}
                                                    onChange={e => setForm({ ...form, useCategoryTax: e.target.value === 'category' })}
                                                >
                                                    <option value="category">
                                                        Kategori varsayılanı{inherited != null ? ` (%${inherited})` : ''}
                                                    </option>
                                                    <option value="custom">Bu ürüne özel oran</option>
                                                </NativeSelect>
                                            </Field>
                                        );
                                    })()}
                                    {!form.useCategoryTax && (
                                        <Field label="Ürüne özel KDV (%)" error={fieldErrors.taxRate}>
                                            <Input
                                                inputMode="decimal"
                                                placeholder="Örn. 20"
                                                className="tabular-nums"
                                                value={form.taxRate}
                                                onChange={e => setForm({ ...form, taxRate: e.target.value })}
                                            />
                                        </Field>
                                    )}
                                </div>
                            </div>

                            <Field label="Kısa açıklama" error={fieldErrors.description} hint="İsteğe bağlı · sitede görünür.">
                                <Input
                                    id="product-description"
                                    placeholder="Çift shot, günün çekirdeği"
                                    maxLength={160}
                                    value={form.description}
                                    onChange={e => setForm({ ...form, description: e.target.value })}
                                />
                            </Field>

                            <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border px-3 py-2.5 has-focus-visible:ring-3 has-focus-visible:ring-ring/50">
                                <input
                                    type="checkbox"
                                    className="mt-0.5 size-4 accent-[var(--rb-gold)]"
                                    checked={form.isFeatured}
                                    onChange={e => setForm({ ...form, isFeatured: e.target.checked })}
                                />
                                <span className="flex flex-col">
                                    <span className="text-body font-medium text-foreground">Sitede ve QR menüde öne çıkar</span>
                                    <span className="text-xs text-muted-foreground">Restoran sitesinin ana sayfasında "Ustanın seçtikleri" bölümünde ve masa QR menüsünün başındaki "Öne Çıkanlar" bölümünde gösterilir.</span>
                                </span>
                            </label>

                            <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border px-3 py-2.5 has-focus-visible:ring-3 has-focus-visible:ring-ring/50">
                                <input
                                    type="checkbox"
                                    className="mt-0.5 size-4 accent-[var(--rb-gold)]"
                                    checked={form.isNew}
                                    onChange={e => setForm({ ...form, isNew: e.target.checked })}
                                />
                                <span className="flex flex-col">
                                    <span className="text-body font-medium text-foreground">“Yeni” etiketi</span>
                                    <span className="text-xs text-muted-foreground">
                                        {editProduct?.isNew && editProduct.newUntil && form.isNew
                                            ? `Sitenin menüsünde “Yeni” yazar; ${formatDateLong(editProduct.newUntil)} tarihinde kendiliğinden kalkar.`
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
        <FieldGroup legend={legend} hint={hint} className="space-y-2">
            <div className="flex flex-wrap gap-2">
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
            {selected && <p className="text-xs text-muted-foreground">Seçili: {selected}</p>}
        </FieldGroup>
    );
}

// Kategori çip satırında ad düzenleme/ekleme: Enter kaydeder, Escape vazgeçer.
function CategoryNameEditor({ value, onChange, onSave, onCancel, saving, label, placeholder }: {
    value: string;
    onChange: (value: string) => void;
    onSave: () => void;
    onCancel: () => void;
    saving: boolean;
    label: string;
    placeholder?: string;
}) {
    return (
        <div className="flex items-center gap-1">
            <Input
                size="sm"
                autoFocus
                aria-label={label}
                placeholder={placeholder}
                value={value}
                onChange={e => onChange(e.target.value)}
                onKeyDown={e => {
                    if (e.key === 'Enter') onSave();
                    if (e.key === 'Escape') onCancel();
                }}
                className="w-40 rounded-full px-4"
            />
            <Button
                variant="ghost"
                size="icon"
                onClick={onSave}
                loading={saving}
                aria-label="Kategoriyi kaydet"
                className="rounded-full text-rb-green hover:bg-rb-green-bg hover:text-rb-green"
            >
                {!saving && <Check aria-hidden="true" />}
            </Button>
            <Button variant="ghost" size="icon" onClick={onCancel} aria-label="Vazgeç" className="rounded-full text-muted-foreground">
                <X aria-hidden="true" />
            </Button>
        </div>
    );
}

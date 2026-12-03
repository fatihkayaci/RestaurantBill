import { useCallback, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Image as ImageIcon, Star } from 'lucide-react';
import { RbPencil, RbPlus, RbSetMenu } from '@/components/icons';
import { setMenuService } from '@/features/setMenus/api/setMenuService';
import { toSetMenuInput, type SetMenu } from '@/features/setMenus/types';
import { marginText } from '@/features/setMenus/setMenuCost';
import SetMenuEditorModal from '@/features/setMenus/components/SetMenuEditorModal';
import { productService } from '@/features/products/api/productService';
import type { ProductWithCost } from '@/features/products/types';
import { categoryService } from '@/features/categories/api/categoryService';
import type { Category } from '@/features/categories/types';
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { QueryState } from '@/components/ui/query-state';
import { SkeletonCards } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { getApiErrorMessage } from '@/lib/apiError';
import { formatPrice } from '@/lib/format';
import { useLoader } from '@/lib/useLoader';
import { cn } from '@/lib/utils';
import { SortableList, SortableRow } from '@/components/dnd/SortableList';
import { SortModeBanner, SortModeButton } from '@/components/dnd/SortMode';

// "İçecek: Ayran / Kola (+10 ₺)" — kartta menünün içeriği tek bakışta.
function slotSummary(menu: SetMenu): string[] {
    return menu.slots.map(slot => {
        const options = slot.options
            .map(o => `${o.productName}${o.isProductActive ? '' : ' (satış dışı)'}${o.surcharge > 0 ? ` (+${formatPrice(o.surcharge)} ₺)` : ''}`)
            .join(' / ');
        return slot.isFixed ? options : `${slot.name}: ${options}`;
    });
}

// Set menüler ("Adana Menü"): sabit fiyatlı paketler. Siparişte tek satır, mutfakta içindeki ürünler ayrı ayrı.
// Ayrı sayfa değil: "Yemeklerimiz"in (MenuPage) "Set menüler" sekmesi; tabs, başlığın altındaki sekme şeridi.
export default function SetMenusPage({ tabs }: { tabs: ReactNode }) {
    const [menus, setMenus] = useState<SetMenu[]>([]);
    const [products, setProducts] = useState<ProductWithCost[]>([]);
    const [categories, setCategories] = useState<Category[]>([]);
    const [sorting, setSorting] = useState(false);
    // undefined: kapalı, null: yeni menü.
    const [editing, setEditing] = useState<SetMenu | null | undefined>(undefined);
    const [deleteTarget, setDeleteTarget] = useState<SetMenu | null>(null);
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const [deleting, setDeleting] = useState(false);

    const loadMenus = useCallback(() => setMenuService.getSetMenusWithCost().then(setMenus), []);

    // Menüler, ürünler ve kategoriler birlikte yüklenir; biri başarısızsa "Henüz menü yok" değil hata + Tekrar dene çıkar.
    const load = useLoader(() => Promise.all([
        loadMenus(),
        productService.getProductsWithCost().then(setProducts),
        categoryService.getCategories().then(setCategories),
    ]));

    const handleToggleActive = async (menu: SetMenu) => {
        try {
            await setMenuService.updateSetMenu(menu.id, { ...toSetMenuInput(menu), isActive: !menu.isActive });
            setMenus(prev => prev.map(m => m.id === menu.id ? { ...m, isActive: !m.isActive } : m));
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Menü güncellenemedi.'));
        }
    };

    const handleToggleFeatured = async (menu: SetMenu) => {
        try {
            await setMenuService.updateSetMenu(menu.id, { ...toSetMenuInput(menu), isFeatured: !menu.isFeatured });
            setMenus(prev => prev.map(m => m.id === menu.id ? { ...m, isFeatured: !m.isFeatured } : m));
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Menü güncellenemedi.'));
        }
    };

    const handleDelete = async () => {
        if (!deleteTarget) return;
        setDeleting(true);
        try {
            await setMenuService.deleteSetMenu(deleteTarget.id);
            setMenus(prev => prev.filter(m => m.id !== deleteTarget.id));
            setDeleteTarget(null);
        } catch (err) {
            setDeleteError(getApiErrorMessage(err, 'Menü silinemedi.'));
        } finally {
            setDeleting(false);
        }
    };

    const closeDeleteDialog = () => {
        setDeleteTarget(null);
        setDeleteError(null);
    };

    const handleSaved = () => {
        setEditing(undefined);
        // Kayıt tamam; yalnız liste yenilenemediyse söylenir (eski liste ekranda kalır).
        loadMenus().catch(err => {
            console.error(err);
            toast.error(getApiErrorMessage(err, 'Menü kaydedildi ama liste yenilenemedi. Sayfayı yenileyin.'));
        });
    };

    const activeCount = menus.filter(m => m.isActive).length;

    // Sürükle-bırak sonrası sıra hemen kaydedilir; hata olursa eski sıra geri gelir.
    const handleReorder = async (next: SetMenu[]) => {
        const previous = menus;
        setMenus(next);
        try {
            await setMenuService.reorderSetMenus(next.map(m => m.id));
            toast.success('Menü sırası kaydedildi.');
        } catch (err) {
            setMenus(previous);
            toast.error(getApiErrorMessage(err, 'Menü sırası kaydedilemedi.'));
        }
    };

    const ready = load.status === 'ready';

    return (
        <div className="space-y-5">
            <PageHeader
                title="Yemeklerimiz"
                description={ready ? `${activeCount} aktif set menü` : undefined}
                actions={ready && (
                    <>
                        {menus.length > 1 && <SortModeButton active={sorting} onToggle={() => setSorting(v => !v)} />}
                        {/* Liste boşken ana eylem boş durum kartında: ekranda tek primary. */}
                        {!sorting && menus.length > 0 && (
                            <Button variant="primary" size="lg" onClick={() => setEditing(null)} disabled={products.length === 0}>
                                <RbPlus aria-hidden="true" />
                                Menü ekle
                            </Button>
                        )}
                    </>
                )}
            />
            {tabs}

            {sorting && menus.length > 1 ? (
                <div className="space-y-4">
                    <SortModeBanner>
                        Menüleri tutamaktan tutup sürükleyin (telefonda basılı tutun). Bırakınca sıra kaydedilir; restoran sitesinde,
                        QR menüde, online siparişte ve garson ekranında bu sırayla görünür.
                    </SortModeBanner>
                    <SortableList
                        items={menus}
                        getName={m => m.name}
                        onReorder={next => void handleReorder(next)}
                        className="flex max-w-2xl flex-col gap-2"
                        renderItem={(menu, state) => (
                            <SortableRow state={state} label={`${menu.name} menüsünü taşı`}>
                                <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted">
                                    {menu.imageUrl
                                        ? <img src={menu.imageUrl} alt="" loading="lazy" draggable={false} className="size-full object-cover" />
                                        : <ImageIcon className="size-4 text-muted-foreground" aria-hidden="true" />}
                                </div>
                                <div className="flex min-w-0 flex-1 flex-col">
                                    <span className={cn('truncate text-body font-semibold', menu.isActive ? 'text-foreground' : 'text-muted-foreground')}>{menu.name}</span>
                                    <span className="truncate text-xs text-muted-foreground">
                                        {menu.isActive ? (menu.categoryName ?? 'Set menü') : 'Satış dışı'}
                                    </span>
                                </div>
                                <span className="shrink-0 text-body font-semibold tabular-nums text-foreground">{formatPrice(menu.price)} ₺</span>
                            </SortableRow>
                        )}
                    />
                </div>
            ) : (
                <QueryState
                    state={load}
                    errorTitle="Set menüler yüklenemedi"
                    isEmpty={menus.length === 0}
                    loading={<SkeletonCards count={8} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" cardClassName="h-80" />}
                    empty={
                        <EmptyState
                            icon={RbSetMenu}
                            title={products.length === 0 ? 'Önce yemek ekleyin' : 'Henüz menü yok'}
                            description={products.length === 0
                                ? 'Set menüler Yemeklerimiz\'deki ürünlerden oluşur. Önce ürünleri ekleyin.'
                                : 'Birkaç ürünü tek fiyatla satın: "Adana Menü" = Adana Kebap + içecek seçimi + patates. Hesapta tek satır, mutfakta her ürün kendi istasyonunda.'}
                            action={products.length === 0 ? undefined : { label: 'İlk menüyü ekle', onClick: () => setEditing(null) }}
                            link={products.length === 0 ? { label: 'Yemeklerimiz\'e git', to: '/admin/menu' } : undefined}
                        />
                    }
                >
                    {() => (
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                            {menus.map(menu => {
                                const margin = marginText(menu.price, menu.estimatedCost ?? 0);
                                const hasInactiveProduct = menu.slots.some(s => s.options.some(o => !o.isProductActive));
                                return (
                                    <Card key={menu.id} className="h-full">
                                        <div className="flex aspect-video items-center justify-center overflow-hidden rounded-md bg-muted">
                                            {menu.imageUrl
                                                ? <img src={menu.imageUrl} alt={menu.name} loading="lazy" className="size-full object-cover" />
                                                : <ImageIcon className="size-6 text-muted-foreground" aria-hidden="true" />}
                                        </div>

                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <p className="text-body font-semibold text-foreground">{menu.name}</p>
                                                {menu.categoryName && <p className="truncate text-xs text-muted-foreground">{menu.categoryName}</p>}
                                            </div>
                                            <div className="flex shrink-0 items-center gap-1">
                                                <Badge variant={menu.isActive ? 'success' : 'neutral'}>
                                                    {menu.isActive ? 'Aktif' : 'Pasif'}
                                                </Badge>
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    onClick={() => handleToggleFeatured(menu)}
                                                    aria-pressed={menu.isFeatured}
                                                    aria-label={menu.isFeatured ? `${menu.name} menüsünü şefin tavsiyesinden çıkar` : `${menu.name} menüsünü şefin tavsiyesine koy`}
                                                    title={menu.isFeatured ? 'Şefin tavsiyesinde (çıkarmak için tıkla)' : 'Şefin tavsiyesine koy'}
                                                    className={menu.isFeatured ? 'text-rb-gold hover:text-rb-gold' : 'text-muted-foreground'}
                                                >
                                                    <Star className={cn(menu.isFeatured && 'fill-current')} aria-hidden="true" />
                                                </Button>
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    onClick={() => setEditing(menu)}
                                                    aria-label={`${menu.name} menüsünü düzenle`}
                                                    className="text-muted-foreground"
                                                >
                                                    <RbPencil aria-hidden="true" />
                                                </Button>
                                            </div>
                                        </div>

                                        <ul className="space-y-0.5 text-label text-muted-foreground">
                                            {slotSummary(menu).map(line => <li key={line}>{line}</li>)}
                                        </ul>
                                        {hasInactiveProduct && (
                                            <p className="text-label text-rb-red">"Satış dışı" işaretli ürün siparişte seçilemez.</p>
                                        )}

                                        <div className="mt-auto space-y-3">
                                            <div className="flex items-baseline justify-between gap-2">
                                                <p className="text-title font-bold tabular-nums text-foreground">{formatPrice(menu.price)} ₺</p>
                                                {margin && (
                                                    <p className={cn('truncate text-xs tabular-nums', margin.isLoss ? 'text-rb-red' : 'text-muted-foreground')}
                                                        title={`Tahmini maliyet ${formatPrice(menu.estimatedCost ?? 0)} ₺ (varsayılan seçeneklerle)`}>
                                                        {margin.text}
                                                    </p>
                                                )}
                                            </div>
                                            <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
                                                <Switch
                                                    checked={menu.isActive}
                                                    onCheckedChange={() => handleToggleActive(menu)}
                                                    aria-label={`${menu.name} satışta`}
                                                    label={<span className="text-label text-muted-foreground">{menu.isActive ? 'Satışta' : 'Satış dışı'}</span>}
                                                />
                                                <Button variant="destructive" onClick={() => setDeleteTarget(menu)} aria-label={`${menu.name} menüsünü sil`}>
                                                    Sil
                                                </Button>
                                            </div>
                                        </div>
                                    </Card>
                                );
                            })}
                        </div>
                    )}
                </QueryState>
            )}

            {editing !== undefined && (
                <SetMenuEditorModal
                    menu={editing}
                    products={products}
                    categories={categories}
                    onClose={() => setEditing(undefined)}
                    onSaved={handleSaved}
                />
            )}

            <AlertDialog open={deleteTarget !== null} onOpenChange={open => !open && !deleting && closeDeleteDialog()}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Menüyü sil</AlertDialogTitle>
                        <AlertDialogDescription>
                            {deleteError ?? `${deleteTarget?.name ?? 'Bu menü'} silinsin mi? Bu işlem geri alınamaz.`}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={deleting}>{deleteError ? 'Kapat' : 'İptal'}</AlertDialogCancel>
                        {!deleteError && <Button variant="danger" onClick={handleDelete} loading={deleting}>Sil</Button>}
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}

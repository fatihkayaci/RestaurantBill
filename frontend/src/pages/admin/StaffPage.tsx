import { useState } from "react";
import { Search, Pencil, Plus, Users } from 'lucide-react';
import { EmptyState, SearchEmptyState } from '@/components/ui/empty-state';
import { toast } from "sonner";
import { userService } from "@/features/users/api/userService";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import type { CreateUser, User } from "@/features/users/types";
import axios from "axios";
import { cn } from "@/lib/utils";
import { Switch } from '@/components/ui/switch';
import { Modal, ModalFooter, ModalHeader, ModalPanel } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Chip, SegmentedControl } from '@/components/ui/chip';
import { Field } from '@/components/ui/field';
import { Input, NativeSelect } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { QueryState } from '@/components/ui/query-state';
import { SkeletonCards } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useLoader } from '@/lib/useLoader';
import { regionService } from '@/features/regions/api/regionService';
import type { Region } from '@/features/regions/types';
import { categoryService } from '@/features/categories/api/categoryService';
import type { Category } from '@/features/categories/types';
import { tableService } from '@/features/tables/api/tableService';
import type { Table } from '@/features/tables/types';

const roleMap: Record<number, string> = { 1: "Yönetici", 2: "Garson", 3: "Kasiyer", 4: "Mutfak", 6: "Kurye" };

// Bölge/masa kapsamı garsonda ve kasiyerde, garson yetkileri yalnızca garsonda, kasiyer yetkileri yalnızca kasiyerde,
// menü kategorileri yalnızca mutfakta.
const WAITER = 2;
const CASHIER = 3;
const KITCHEN = 4;
const usesRegions = (role: number) => role === WAITER || role === CASHIER;
const usesCategories = (role: number) => role === KITCHEN;
const hasAccessTab = (role: number) => usesRegions(role) || usesCategories(role) || role === CASHIER;
const accessTabLabel: Record<number, string> = { [WAITER]: 'Bölge ve Yetkiler', [CASHIER]: 'Bölge ve Yetkiler', [KITCHEN]: 'Kategoriler' };
// Bölge/masa açıklamalarında rolün adı: "Garson yalnızca ...", "Kasiyer yalnızca ...".
const scopedRoleNoun = (role: number) => (role === CASHIER ? 'Kasiyer' : 'Garson');

type PermissionKey = 'canTakeOrders' | 'canTakePayment' | 'canCancelAndDiscount' | 'canTransferAndReserve' | 'canLockQr';

const WAITER_PERMISSIONS: { key: PermissionKey; label: string; short: string; hint: string }[] = [
    { key: 'canTakeOrders', label: 'Masa aç / sipariş al', short: 'Sipariş', hint: 'Boş masada sipariş başlatır, siparişe ürün ekler.' },
    { key: 'canTakePayment', label: 'Hesap al (ödeme)', short: 'Ödeme', hint: 'Masanın hesabını kapatır; nakit, kart, IBAN ödeme alır.' },
    { key: 'canCancelAndDiscount', label: 'İptal ve indirim', short: 'İptal/İndirim', hint: 'Gönderilmiş ürünü ya da siparişi iptal eder, indirim/ikram uygular.' },
    { key: 'canTransferAndReserve', label: 'Masa taşı ve rezervasyon', short: 'Taşıma/Rezervasyon', hint: 'Masa taşır/birleştirir, rezervasyonları ve QR sipariş taleplerini yönetir.' },
    { key: 'canLockQr', label: 'QR siparişini kilitleme', short: 'QR kilidi', hint: 'Masada QR ile siparişi kapatır ya da yeniden açar; müşteri menüye bakar, hesabı görür ama sipariş gönderemez.' },
];

// Yeni garson yalnızca sipariş alabilir; diğer yetkileri yönetici açar.
const DEFAULT_WAITER_PERMISSIONS: Record<PermissionKey, boolean> = {
    canTakeOrders: true, canTakePayment: false, canCancelAndDiscount: false, canTransferAndReserve: false, canLockQr: false,
};

type CashierPermissionKey = 'canApplyDiscount' | 'canTransferTables' | 'canViewDelivery';

const CASHIER_PERMISSIONS: { key: CashierPermissionKey; label: string; short: string; hint: string }[] = [
    { key: 'canApplyDiscount', label: 'İndirim ve ikram', short: 'İndirim', hint: 'Ödeme alırken yüzde ya da tutar olarak indirim, tamamı ikram uygular.' },
    { key: 'canTransferTables', label: 'Masa taşı / birleştir', short: 'Taşıma', hint: 'Açık hesabı başka masaya taşır ya da iki masayı birleştirir.' },
    { key: 'canViewDelivery', label: 'Paket siparişler', short: 'Paket', hint: 'Online paket siparişleri görür, onaylar ve hesabını alır. Kapalıysa "Paket siparişler" sekmesi görünmez.' },
];

// Kasiyer bugüne kadar hepsini yapabiliyordu; yeni kasiyer de aynı yetkilerle başlar, indirim sınırı yoktur (%100).
const DEFAULT_CASHIER_PERMISSIONS = { canApplyDiscount: true, maxDiscountPercent: 100, canTransferTables: true, canViewDelivery: true };

// Masalar sunucudan yöneticinin verdiği sırayla gelir (bölge → masa sırası → doğal ad); burada yeniden sıralanmaz.

// "Masa 1", "Masa 2", "Masa 5" → "Masa 1, 2, 5". Adlar aynı ön ek + numara biçiminde değilse olduğu gibi yazılır.
function compactTableNames(names: string[]): string {
    const parts = names.map(name => /^(.*?)(\d+)$/.exec(name));
    const prefix = parts[0]?.[1];
    if (parts.every(p => p && p[1] === prefix)) {
        return `${prefix}${parts.map(p => p![2]).join(', ')}`;
    }
    return names.join(', ');
}

// Garsonun/kasiyerin bölge başına kapsamı. restricted = "Seçili masalar" (yalnızca tables), değilse bölgenin tamamı.
// Silinmiş ya da artık o bölgede olmayan masalar sayılmaz; sunucu da onları yok sayar.
type RegionCoverage = { regionId: string; restricted: boolean; tables: Table[] };

function waiterCoverage(regionIds: string[], restrictedRegionIds: string[], tableIds: string[], tables: Table[]): RegionCoverage[] {
    const picked = new Set(tableIds);
    return regionIds.map(regionId => ({
        regionId,
        restricted: restrictedRegionIds.includes(regionId),
        tables: tables.filter(t => t.regionId === regionId && picked.has(t.id)),
    }));
}

function coverageLabel(c: RegionCoverage): string {
    if (!c.restricted) return 'tümü';
    if (c.tables.length === 0) return 'masa yok';
    return compactTableNames(c.tables.map(t => t.name));
}

// Rol rengi yalnız avatar ve rol etiketinde; metin rolü söyler. Mavi yok (DESIGN.md §1).
const roleStyle: Record<number, string> = {
    1: 'bg-rb-purple-bg text-rb-purple',
    2: 'bg-rb-gold-bg text-rb-gold',
    3: 'bg-rb-green-bg text-rb-green',
    4: 'bg-rb-amber-bg text-rb-amber',
    6: 'bg-rb-orange-bg text-rb-orange-text',
};

const STAFF_FORM_ID = 'staff-form';

export default function StaffPage() {
    const [users, setUsers] = useState<User[]>([]);
    const [search, setSearch] = useState('');

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editUser, setEditUser] = useState<User | null>(null);
    const [saving, setSaving] = useState(false);
    // Pencere açıldığındaki form: değişiklik varken dışarı tıklama/Escape pencereyi kapatmaz.
    const [initialForm, setInitialForm] = useState('');
    const [form, setForm] = useState<CreateUser>({
        fullName: '', userName: '', email: '', phoneNumber: '',
        passwordHash: '', role: 2
    });
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
    const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<'personal' | 'login' | 'access'>('personal');
    const [regions, setRegions] = useState<Region[]>([]);
    const [categories, setCategories] = useState<Category[]>([]);
    const [tables, setTables] = useState<Table[]>([]);

    // Çalışanlar ve kartlarda/pencerede gereken bölge, kategori, masa adları birlikte yüklenir; biri başarısızsa
    // "Henüz çalışan yok" değil hata kutusu + Tekrar dene görünür.
    const load = useLoader(async () => {
        const [u, r, c, t] = await Promise.all([
            userService.getUsersByRestaurantId(),
            regionService.getRegions(),
            categoryService.getCategories(),
            tableService.getTables(),
        ]);
        setUsers(u); setRegions(r); setCategories(c); setTables(t);
    });

    const regionNameById = new Map(regions.map(r => [r.id, r.name]));
    const categoryNameById = new Map(categories.map(c => [c.id, c.name]));

    // Bölgeyi "Tüm masalar"a döndürür: masa masa işareti kalkar, bölgeden seçilmiş masalar bırakılır.
    // Listede bulunmayan (silinmiş) masaları sunucu atar.
    const withoutRegionRestriction = (prev: CreateUser, regionId: string): CreateUser => ({
        ...prev,
        restrictedRegionIds: (prev.restrictedRegionIds ?? []).filter(id => id !== regionId),
        tableIds: (prev.tableIds ?? []).filter(id => tables.find(t => t.id === id)?.regionId !== regionId),
    });

    const toggleRegion = (regionId: string) => {
        setForm(prev => {
            const current = prev.regionIds ?? [];
            if (current.includes(regionId)) {
                return { ...withoutRegionRestriction(prev, regionId), regionIds: current.filter(id => id !== regionId) };
            }
            return { ...prev, regionIds: [...current, regionId] };
        });
    };

    // Bölge satırındaki "Tüm masalar" / "Seçili masalar" seçimi.
    const setRegionRestricted = (regionId: string, restricted: boolean) => {
        setForm(prev => restricted
            ? { ...prev, restrictedRegionIds: [...(prev.restrictedRegionIds ?? []).filter(id => id !== regionId), regionId] }
            : withoutRegionRestriction(prev, regionId));
    };

    const toggleTable = (tableId: string) => {
        setForm(prev => {
            const current = prev.tableIds ?? [];
            return {
                ...prev,
                tableIds: current.includes(tableId) ? current.filter(id => id !== tableId) : [...current, tableId],
            };
        });
    };

    const toggleCategory = (categoryId: string) => {
        setForm(prev => {
            const current = prev.categoryIds ?? [];
            return {
                ...prev,
                categoryIds: current.includes(categoryId) ? current.filter(id => id !== categoryId) : [...current, categoryId],
            };
        });
    };

    const generatePassword = () => {
        const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
        return Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
    };

    const openCreateModal = () => {
        setEditUser(null);
        const next: CreateUser = {
            fullName: '', userName: '', email: '', phoneNumber: '', passwordHash: generatePassword(), role: 2,
            regionIds: [], restrictedRegionIds: [], tableIds: [], categoryIds: [], ...DEFAULT_WAITER_PERMISSIONS, ...DEFAULT_CASHIER_PERMISSIONS,
        };
        setForm(next);
        setInitialForm(JSON.stringify(next));
        setFieldErrors({});
        setActiveTab('personal');
        setIsModalOpen(true);
    };

    const openEditModal = (user: User) => {
        setEditUser(user);
        // Garson olmayan biri garsona çevrilirse yeni garson varsayılanlarıyla başlar.
        const permissions = user.role === WAITER
            ? {
                canTakeOrders: user.canTakeOrders ?? true,
                canTakePayment: user.canTakePayment ?? false,
                canCancelAndDiscount: user.canCancelAndDiscount ?? false,
                canTransferAndReserve: user.canTransferAndReserve ?? false,
                canLockQr: user.canLockQr ?? false,
            }
            : DEFAULT_WAITER_PERMISSIONS;
        const cashierPermissions = user.role === CASHIER
            ? {
                canApplyDiscount: user.canApplyDiscount ?? true,
                maxDiscountPercent: user.maxDiscountPercent ?? 100,
                canTransferTables: user.canTransferTables ?? true,
                canViewDelivery: user.canViewDelivery ?? true,
            }
            : DEFAULT_CASHIER_PERMISSIONS;
        const next: CreateUser = {
            fullName: user.fullName, userName: user.userName, email: user.email, phoneNumber: user.phoneNumber, passwordHash: '', role: user.role,
            regionIds: usesRegions(user.role) ? (user.regionIds ?? []) : [],
            restrictedRegionIds: usesRegions(user.role) ? (user.restrictedRegionIds ?? []) : [],
            tableIds: usesRegions(user.role) ? (user.tableIds ?? []) : [],
            categoryIds: usesCategories(user.role) ? (user.categoryIds ?? []) : [],
            ...permissions,
            ...cashierPermissions,
        };
        setForm(next);
        setInitialForm(JSON.stringify(next));
        setFieldErrors({});
        setActiveTab('personal');
        setIsModalOpen(true);
    };

    const personalFields = ['fullName', 'email', 'phoneNumber'];
    const loginFields = ['userName', 'passwordHash'];

    const handleDelete = async () => {
        if (!deleteTargetId) return;
        try {
            await userService.deleteUser(deleteTargetId);
            setUsers(prev => prev.filter(u => u.id !== deleteTargetId));
            toast.success('Çalışan silindi.');
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                toast.error(err.response?.data?.error ?? err.response?.data?.message ?? 'Çalışan silinemedi.');
            }
        } finally {
            setDeleteTargetId(null);
        }
    };

    const toggleActive = async (user: User) => {
        try {
            await userService.updateUser({
                id: user.id, fullName: user.fullName, userName: user.userName, email: user.email,
                phoneNumber: user.phoneNumber, role: user.role, isActive: !user.isActive
            });
            setUsers(prev => prev.map(u => u.id === user.id ? { ...u, isActive: !u.isActive } : u));
            toast.success(user.isActive ? 'Çalışan pasif yapıldı.' : 'Çalışan aktif yapıldı.');
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                toast.error(err.response?.data?.error ?? err.response?.data?.message ?? 'Durum güncellenemedi.');
            }
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        if (saving) { e.preventDefault(); return; }
        e.preventDefault();
        const errors: Record<string, string> = {};
        if (!form.fullName.trim()) errors.fullName = 'Ad soyad boş bırakılamaz.';
        else if (form.fullName.length > 100) errors.fullName = 'En fazla 100 karakter.';
        if (!form.userName.trim()) errors.userName = 'Kullanıcı adı boş bırakılamaz.';
        else if (form.userName.length > 50) errors.userName = 'En fazla 50 karakter.';
        if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) errors.email = 'Geçerli bir e-posta giriniz.';
        if (!editUser) {
            if (!form.passwordHash) errors.passwordHash = 'Şifre boş bırakılamaz.';
            else if (form.passwordHash.length < 6) errors.passwordHash = 'En az 6 karakter.';
        } else if (form.passwordHash && form.passwordHash.length < 6) {
            errors.passwordHash = 'En az 6 karakter.';
        }
        const isCashier = form.role === CASHIER;
        // İndirim kapalıyken sınır gönderilmez, kayıtlı değer korunur.
        const limitsDiscount = isCashier && (form.canApplyDiscount ?? true);
        const maxDiscountPercent = form.maxDiscountPercent ?? 100;
        if (limitsDiscount && (!Number.isInteger(maxDiscountPercent) || maxDiscountPercent < 1 || maxDiscountPercent > 100)) {
            errors.maxDiscountPercent = 'İndirim sınırı %1 ile %100 arasında olmalı.';
        }
        if (Object.keys(errors).length > 0) {
            setFieldErrors(errors);
            if (personalFields.some(f => errors[f]) && !loginFields.some(f => errors[f])) setActiveTab('personal');
            else if (loginFields.some(f => errors[f])) setActiveTab('login');
            else if (errors.maxDiscountPercent) setActiveTab('access');
            return;
        }
        setFieldErrors({});
        // Bölgeler garsonda ve kasiyerde, garson yetkileri yalnızca garsonda, kasiyer yetkileri yalnızca kasiyerde, kategoriler
        // yalnızca mutfakta gönderilir.
        const isWaiter = form.role === WAITER;
        const payload: CreateUser = {
            ...form,
            regionIds: usesRegions(form.role) ? (form.regionIds ?? []) : [],
            // Tüm bölgelere bakan garsonda/kasiyerde masa seçimi anlamsız; sunucu da aynı kuralı uygular.
            restrictedRegionIds: usesRegions(form.role) && (form.regionIds?.length ?? 0) > 0 ? (form.restrictedRegionIds ?? []) : [],
            tableIds: usesRegions(form.role) && (form.regionIds?.length ?? 0) > 0 ? (form.tableIds ?? []) : [],
            categoryIds: usesCategories(form.role) ? (form.categoryIds ?? []) : [],
            canTakeOrders: isWaiter ? form.canTakeOrders : undefined,
            canTakePayment: isWaiter ? form.canTakePayment : undefined,
            canCancelAndDiscount: isWaiter ? form.canCancelAndDiscount : undefined,
            canTransferAndReserve: isWaiter ? form.canTransferAndReserve : undefined,
            canLockQr: isWaiter ? form.canLockQr : undefined,
            canApplyDiscount: isCashier ? form.canApplyDiscount : undefined,
            maxDiscountPercent: limitsDiscount ? maxDiscountPercent : undefined,
            canTransferTables: isCashier ? form.canTransferTables : undefined,
            canViewDelivery: isCashier ? form.canViewDelivery : undefined,
        };
        setSaving(true);
        try {
            if (editUser) {
                await userService.updateUser({ id: editUser.id, ...payload, password: form.passwordHash, isActive: editUser.isActive });
            } else {
                await userService.createUser(payload);
            }
            const updated = await userService.getUsersByRestaurantId();
            setUsers(updated);
            setIsModalOpen(false);
            toast.success(editUser ? 'Çalışan güncellendi.' : 'Çalışan eklendi.');
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                const data = err.response?.data;
                const backendErrors = data?.errors as Record<string, string[]> | undefined;
                if (backendErrors) {
                    const mapped: Record<string, string> = {};
                    for (const key in backendErrors) mapped[key.charAt(0).toLowerCase() + key.slice(1)] = backendErrors[key][0];
                    setFieldErrors(mapped);
                    if (personalFields.some(f => mapped[f]) && !loginFields.some(f => mapped[f])) setActiveTab('personal');
                    else if (loginFields.some(f => mapped[f])) setActiveTab('login');
                } else if (data?.error ?? data?.message) {
                    const message = (data.error ?? data.message) as string;
                    const duplicateFieldMap: Record<string, string> = {
                        'kullanıcı adı': 'userName',
                        'e-posta': 'email',
                    };
                    const duplicateField = Object.entries(duplicateFieldMap).find(([phrase]) => message.includes(phrase))?.[1];
                    if (duplicateField) {
                        setFieldErrors({ [duplicateField]: message });
                        setActiveTab(personalFields.includes(duplicateField) ? 'personal' : 'login');
                    } else {
                        toast.error(message);
                    }
                } else {
                    toast.error('Bir hata oluştu.');
                }
            }
        } finally {
            setSaving(false);
        }
    };

    const filtered = users.filter(u => u.fullName.toLowerCase().includes(search.toLowerCase()));

    const closeModal = () => setIsModalOpen(false);
    const formDirty = isModalOpen && JSON.stringify(form) !== initialForm;

    // Yetki/kapsam rozeti: açık yeşil, kapalı gri + üstü çizili (metin "açık/kapalı"yı title ile de söyler).
    const permissionTag = (key: string, label: string, short: string, on: boolean) => (
        <span
            key={key}
            title={`${label}: ${on ? 'açık' : 'kapalı'}`}
            className={cn(
                "rounded-md px-1.5 py-0.5 text-xs font-medium",
                on ? "bg-rb-green-bg text-rb-green" : "bg-muted text-muted-foreground line-through"
            )}
        >
            {short}
        </span>
    );

    return (
        <div className="space-y-5">
            <PageHeader
                title="Çalışanlar"
                description={load.status === 'ready' ? `${users.length} çalışan` : undefined}
                actions={
                    <Button variant="primary" size="lg" onClick={openCreateModal}>
                        <Plus aria-hidden="true" />Çalışan ekle
                    </Button>
                }
            />

            <QueryState
                state={load}
                errorTitle="Çalışanlar yüklenemedi"
                isEmpty={users.length === 0}
                empty={
                    <EmptyState
                        icon={Users}
                        title="Henüz çalışan yok"
                        description="Garson, mutfak ve kasiyer hesapları oluştur. Her biri kullanıcı adıyla giriş yapar."
                        action={{ label: 'İlk çalışanı ekle', onClick: openCreateModal }}
                        hint="Kurulum listesinde 6. adım · son adım"
                    />
                }
                loading={<SkeletonCards count={8} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" cardClassName="h-44" />}
            >
                {() => (
                    <div className="space-y-5">
                        <div className="relative w-full sm:w-72">
                            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                            <Input
                                className="pl-9"
                                placeholder="Çalışan ara..."
                                aria-label="Çalışan ara"
                                value={search}
                                onChange={e => setSearch(e.target.value)}
                            />
                        </div>

                        {filtered.length === 0 ? (
                            <SearchEmptyState query={search} noun="çalışan" onClear={() => setSearch('')} />
                        ) : (
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                                {filtered.map(user => {
                                    const style = roleStyle[user.role] ?? roleStyle[1];
                                    const initials = user.fullName.split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase();
                                    const isActive = user.isActive;
                                    return (
                                        // Kart tam yükseklikte bir sütun: alt kısım (çizgi + erişim/sil) mt-auto ile dibe itilir ki
                                        // aynı satırdaki kartların çizgileri, rozet sayısından bağımsız aynı hizada olsun.
                                        <Card key={user.id} className="h-full">
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="flex min-w-0 items-center gap-3">
                                                    <div className={cn("flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-bold", style)} aria-hidden="true">
                                                        {initials}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <p className="truncate text-body font-semibold text-foreground">{user.fullName}</p>
                                                        <p className="truncate text-label text-muted-foreground">@{user.userName}</p>
                                                    </div>
                                                </div>
                                                <div className="flex shrink-0 items-center gap-1">
                                                    <Badge variant={isActive ? 'success' : 'neutral'}>{isActive ? 'Aktif' : 'Pasif'}</Badge>
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        onClick={() => openEditModal(user)}
                                                        aria-label={`Düzenle: ${user.fullName}`}
                                                        className="text-muted-foreground"
                                                    >
                                                        <Pencil aria-hidden="true" />
                                                    </Button>
                                                </div>
                                            </div>

                                            <div className="flex items-center justify-between gap-2 text-label text-muted-foreground">
                                                <Badge className={style}>{roleMap[user.role] ?? 'Bilinmiyor'}</Badge>
                                                {usesRegions(user.role) && (user.regionIds?.length ?? 0) === 0 && (
                                                    <span className="truncate text-right" title="Bölgeler">Tüm bölgeler</span>
                                                )}
                                                {usesCategories(user.role) && (user.categoryIds?.length ?? 0) === 0 && (
                                                    <span className="truncate text-right" title="Kategoriler">Tüm kategoriler</span>
                                                )}
                                            </div>

                                            {usesRegions(user.role) && (user.regionIds?.length ?? 0) > 0 && (
                                                // Bölge başına bir rozet: "Bahçe: Masa 1, 2, 5", "Salon: tümü", "Teras: masa yok".
                                                <div className="flex flex-wrap gap-1" aria-label="Bölgeler ve masalar">
                                                    {waiterCoverage(user.regionIds ?? [], user.restrictedRegionIds ?? [], user.tableIds ?? [], tables).map(c => (
                                                        <span
                                                            key={c.regionId}
                                                            className={cn(
                                                                "rounded-md px-1.5 py-0.5 text-xs font-medium",
                                                                c.restricted && c.tables.length === 0 ? "bg-rb-amber-bg text-rb-amber" : "bg-muted text-foreground"
                                                            )}
                                                        >
                                                            {regionNameById.get(c.regionId) ?? '—'}: {coverageLabel(c)}
                                                        </span>
                                                    ))}
                                                </div>
                                            )}

                                            {usesCategories(user.role) && (user.categoryIds?.length ?? 0) > 0 && (
                                                <div className="flex flex-wrap gap-1" aria-label="Mutfak kategorileri">
                                                    {(user.categoryIds ?? []).map(id => (
                                                        <span key={id} className="rounded-md bg-muted px-1.5 py-0.5 text-xs font-medium text-foreground">
                                                            {categoryNameById.get(id) ?? '—'}
                                                        </span>
                                                    ))}
                                                </div>
                                            )}

                                            {user.role === WAITER && (
                                                <div className="flex flex-wrap gap-1" aria-label="Garson yetkileri">
                                                    {WAITER_PERMISSIONS.map(p => permissionTag(p.key, p.label, p.short, user[p.key] ?? false))}
                                                </div>
                                            )}

                                            {user.role === CASHIER && (
                                                <div className="flex flex-wrap gap-1" aria-label="Kasiyer yetkileri">
                                                    {CASHIER_PERMISSIONS.map(p => permissionTag(p.key, p.label, p.short, user[p.key] ?? true))}
                                                    {(user.canApplyDiscount ?? true) && (user.maxDiscountPercent ?? 100) < 100 && (
                                                        <span title="Bir ödemede uygulanabilecek en yüksek indirim" className="rounded-md bg-rb-amber-bg px-1.5 py-0.5 text-xs font-medium text-rb-amber">
                                                            En fazla %{user.maxDiscountPercent}
                                                        </span>
                                                    )}
                                                </div>
                                            )}

                                            <div className="mt-auto flex items-center justify-between gap-2 border-t border-border pt-3">
                                                <Switch
                                                    checked={isActive}
                                                    onCheckedChange={() => toggleActive(user)}
                                                    aria-label={`${user.fullName}: erişim ${isActive ? 'açık' : 'kapalı'}`}
                                                    buttonClassName="min-h-8 rounded-md focus-visible:ring-3 focus-visible:ring-ring/50 outline-none"
                                                    label={<span className="text-label text-muted-foreground">{isActive ? 'Erişim açık' : 'Erişim kapalı'}</span>}
                                                />
                                                <Button variant="destructive" size="sm" onClick={() => setDeleteTargetId(user.id)}>
                                                    Sil
                                                </Button>
                                            </div>
                                        </Card>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}
            </QueryState>

            {/* Çalışan ekle / düzenle */}
            {isModalOpen && (
                <Modal onClose={closeModal} dirty={formDirty}>
                    <ModalPanel size="md">
                        <ModalHeader
                            title={editUser ? 'Çalışanı düzenle' : 'Çalışan ekle'}
                            onClose={closeModal}
                            closeDisabled={saving}
                            className="border-b-0 pb-2"
                        />

                        <Tabs
                            value={activeTab}
                            onValueChange={value => setActiveTab(value as typeof activeTab)}
                            className="min-h-0 flex-1 gap-0"
                        >
                            <div className="shrink-0 border-b border-border px-6">
                                <TabsList variant="line" className="h-10 gap-3">
                                    <TabsTrigger value="personal" className="flex-none px-1 text-body">Kişisel bilgiler</TabsTrigger>
                                    <TabsTrigger value="login" className="flex-none px-1 text-body">Giriş bilgileri</TabsTrigger>
                                    {hasAccessTab(form.role) && (
                                        <TabsTrigger value="access" className="flex-none px-1 text-body">{accessTabLabel[form.role]}</TabsTrigger>
                                    )}
                                </TabsList>
                            </div>

                            <form id={STAFF_FORM_ID} onSubmit={handleSubmit} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
                                {activeTab === 'personal' && (
                                    <>
                                        <Field label="Ad Soyad" required error={fieldErrors.fullName}>
                                            <Input
                                                placeholder="Ad Soyad..."
                                                value={form.fullName}
                                                onChange={e => setForm({ ...form, fullName: e.target.value })}
                                            />
                                        </Field>

                                        <Field label="E-posta" error={fieldErrors.email}>
                                            <Input
                                                type="email"
                                                placeholder="ornek@mail.com"
                                                value={form.email ?? ''}
                                                onChange={e => setForm({ ...form, email: e.target.value })}
                                            />
                                        </Field>

                                        <Field label="Telefon" error={fieldErrors.phoneNumber}>
                                            <Input
                                                type="tel"
                                                placeholder="0532 000 00 00"
                                                value={form.phoneNumber}
                                                onChange={e => setForm({ ...form, phoneNumber: e.target.value })}
                                            />
                                        </Field>
                                    </>
                                )}

                                {activeTab === 'login' && (
                                    <>
                                        <Field label="Kullanıcı adı" required error={fieldErrors.userName}>
                                            <Input
                                                placeholder="kullanici_adi"
                                                value={form.userName}
                                                onChange={e => setForm({ ...form, userName: e.target.value })}
                                            />
                                        </Field>

                                        <Field label="Rol" required>
                                            <NativeSelect
                                                value={form.role}
                                                onChange={e => setForm({ ...form, role: Number(e.target.value) })}
                                            >
                                                <option value={2}>Garson</option>
                                                <option value={3}>Kasiyer</option>
                                                <option value={4}>Mutfak</option>
                                                <option value={6}>Kurye</option>
                                            </NativeSelect>
                                        </Field>

                                        <Field
                                            label="Şifre"
                                            required={!editUser}
                                            error={fieldErrors.passwordHash}
                                            hint={editUser ? 'Boş bırakırsanız değişmez.' : undefined}
                                        >
                                            <Input
                                                type="text"
                                                placeholder={editUser ? "Yeni şifre..." : "Şifre..."}
                                                value={form.passwordHash}
                                                onChange={e => setForm({ ...form, passwordHash: e.target.value })}
                                            />
                                        </Field>
                                    </>
                                )}

                                {activeTab === 'access' && usesCategories(form.role) && (
                                    <fieldset className="space-y-2">
                                        <legend className="mb-1.5 text-xs font-semibold tracking-widest text-muted-foreground uppercase">Kategoriler</legend>
                                        {categories.length === 0 ? (
                                            <p className="text-label text-muted-foreground">Bu şubede henüz menü kategorisi yok.</p>
                                        ) : (
                                            <div className="flex flex-wrap gap-2">
                                                {categories.map(category => (
                                                    <Chip
                                                        key={category.id}
                                                        selected={form.categoryIds?.includes(category.id) ?? false}
                                                        onClick={() => toggleCategory(category.id)}
                                                    >
                                                        {category.name}
                                                    </Chip>
                                                ))}
                                            </div>
                                        )}
                                        <p className="text-label text-muted-foreground">
                                            Boş bırakılırsa tüm kategoriler. Mutfak ekranında yalnızca seçili kategorilerdeki ürünler görünür
                                            (ör. ızgara ustası aynı masanın tatlılarını görmez).
                                        </p>
                                    </fieldset>
                                )}

                                {activeTab === 'access' && form.role === CASHIER && (
                                    <fieldset className="space-y-3">
                                        <legend className="mb-1.5 text-xs font-semibold tracking-widest text-muted-foreground uppercase">Kasiyer yetkileri</legend>
                                        {CASHIER_PERMISSIONS.map(p => (
                                            <div key={p.key}>
                                                <Switch
                                                    checked={form[p.key] ?? true}
                                                    onCheckedChange={checked => setForm(prev => ({ ...prev, [p.key]: checked }))}
                                                    label={<span className="text-body text-foreground">{p.label}</span>}
                                                />
                                                <p className="mt-0.5 pl-11 text-label text-muted-foreground">{p.hint}</p>
                                            </div>
                                        ))}

                                        {(form.canApplyDiscount ?? true) && (
                                            <Field
                                                label="En yüksek indirim (%)"
                                                className="pt-1"
                                                error={fieldErrors.maxDiscountPercent}
                                                hint="Bir ödemede uygulanabilecek en yüksek indirim. 100 = sınırsız (tamamı ikram dahil)."
                                            >
                                                <Input
                                                    type="number"
                                                    inputMode="numeric"
                                                    min={1}
                                                    max={100}
                                                    step={1}
                                                    className="tabular-nums"
                                                    value={Number.isNaN(form.maxDiscountPercent) ? '' : (form.maxDiscountPercent ?? 100)}
                                                    onChange={e => setForm({ ...form, maxDiscountPercent: e.target.valueAsNumber })}
                                                />
                                            </Field>
                                        )}
                                    </fieldset>
                                )}

                                {activeTab === 'access' && usesRegions(form.role) && (
                                    <>
                                        <fieldset className="space-y-2">
                                            <legend className="mb-1.5 text-xs font-semibold tracking-widest text-muted-foreground uppercase">Bölgeler</legend>
                                            {regions.length === 0 ? (
                                                <p className="text-label text-muted-foreground">Bu şubede henüz bölge yok.</p>
                                            ) : (
                                                <div className="flex flex-wrap gap-2">
                                                    {regions.map(region => (
                                                        <Chip
                                                            key={region.id}
                                                            selected={form.regionIds?.includes(region.id) ?? false}
                                                            onClick={() => toggleRegion(region.id)}
                                                        >
                                                            {region.name}
                                                        </Chip>
                                                    ))}
                                                </div>
                                            )}
                                            <p className="text-label text-muted-foreground">
                                                Boş bırakılırsa tüm bölgeler. {scopedRoleNoun(form.role)} yalnızca seçili bölgelerin masalarını görür
                                                {form.role === CASHIER && '; paket siparişler "Paket siparişler" yetkisine bağlıdır'}.
                                            </p>
                                        </fieldset>

                                        <fieldset className="space-y-2">
                                            <legend className="mb-1.5 text-xs font-semibold tracking-widest text-muted-foreground uppercase">Masalar</legend>
                                            {(form.regionIds?.length ?? 0) === 0 ? (
                                                <p className="text-label text-muted-foreground">Masa seçmek için önce bölge seçin.</p>
                                            ) : (
                                                <div className="space-y-2">
                                                    {waiterCoverage(form.regionIds ?? [], form.restrictedRegionIds ?? [], form.tableIds ?? [], tables).map(({ regionId, restricted, tables: picked }) => {
                                                        const regionTables = tables.filter(t => t.regionId === regionId);
                                                        const regionName = regionNameById.get(regionId) ?? '—';
                                                        return (
                                                            <div key={regionId} className="space-y-2 rounded-lg border border-border p-3">
                                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                                    <span className="text-body font-medium text-foreground">{regionName}</span>
                                                                    <SegmentedControl
                                                                        label={`${regionName}: masa kapsamı`}
                                                                        size="sm"
                                                                        value={restricted ? 'picked' : 'all'}
                                                                        onChange={value => setRegionRestricted(regionId, value === 'picked')}
                                                                        options={[{ value: 'all', label: 'Tüm masalar' }, { value: 'picked', label: 'Seçili masalar' }]}
                                                                    />
                                                                </div>
                                                                {restricted && (
                                                                    <div className="flex flex-wrap gap-2">
                                                                        {regionTables.map(table => (
                                                                            <Chip
                                                                                key={table.id}
                                                                                size="sm"
                                                                                selected={picked.some(t => t.id === table.id)}
                                                                                onClick={() => toggleTable(table.id)}
                                                                            >
                                                                                {table.name}
                                                                            </Chip>
                                                                        ))}
                                                                        {regionTables.length === 0 && (
                                                                            <p className="self-center text-label text-muted-foreground">Bu bölgede masa yok.</p>
                                                                        )}
                                                                    </div>
                                                                )}
                                                                {restricted && picked.length === 0 && (
                                                                    <p className="text-label text-rb-amber">
                                                                        Bu bölgede hiç masa seçilmedi. {scopedRoleNoun(form.role)} bu bölgede hiçbir masaya bakamaz.
                                                                    </p>
                                                                )}
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                            <p className="text-label text-muted-foreground">
                                                "Seçili masalar" denen bölgede {scopedRoleNoun(form.role).toLocaleLowerCase('tr')} yalnızca işaretli masalara bakar; seçili masa silinir ya da
                                                taşınırsa o bölgede yetkisi daralır, genişlemez.
                                            </p>
                                        </fieldset>

                                        {form.role === WAITER && (
                                            <fieldset className="space-y-3">
                                                <legend className="mb-1.5 text-xs font-semibold tracking-widest text-muted-foreground uppercase">Yetkiler</legend>
                                                {WAITER_PERMISSIONS.map(p => (
                                                    <div key={p.key}>
                                                        <Switch
                                                            checked={form[p.key] ?? false}
                                                            onCheckedChange={checked => setForm(prev => ({ ...prev, [p.key]: checked }))}
                                                            label={<span className="text-body text-foreground">{p.label}</span>}
                                                        />
                                                        <p className="mt-0.5 pl-11 text-label text-muted-foreground">{p.hint}</p>
                                                    </div>
                                                ))}
                                            </fieldset>
                                        )}
                                    </>
                                )}
                            </form>
                        </Tabs>

                        <ModalFooter>
                            <Button variant="secondary" size="lg" onClick={closeModal} disabled={saving}>İptal</Button>
                            <Button variant="primary" size="lg" type="submit" form={STAFF_FORM_ID} loading={saving}>Kaydet</Button>
                        </ModalFooter>
                    </ModalPanel>
                </Modal>
            )}

            {/* Silme onayı */}
            <AlertDialog open={deleteTargetId !== null} onOpenChange={open => !open && setDeleteTargetId(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Çalışanı sil</AlertDialogTitle>
                        <AlertDialogDescription>
                            Bu çalışanı silmek istediğinizden emin misiniz? Bu işlem geri alınamaz.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>İptal</AlertDialogCancel>
                        <Button variant="danger" onClick={handleDelete}>Sil</Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}

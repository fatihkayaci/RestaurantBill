import { useEffect, useState } from "react";
import { Pencil, Plus, Store, ShieldCheck } from 'lucide-react';
import { EmptyState } from '@/components/ui/empty-state';
import { toast } from "sonner";
import { userService } from "@/features/users/api/userService";
import { branchService } from "@/features/branches/api/branchService";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import type { Branch } from "@/features/branches/types";
import type { CreateUser, User } from "@/features/users/types";
import axios from "axios";
import { cn } from "@/lib/utils";
import { isValidEmail, isValidPhone } from "@/lib/validators";
import { getSession } from "@/lib/auth";
import { Switch } from '@/components/ui/switch';
import { Modal, ModalFooter, ModalHeader, ModalPanel } from '@/components/ui/modal';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { QueryState } from '@/components/ui/query-state';
import { SkeletonCards } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useLoader } from '@/lib/useLoader';

const ADMIN_ROLE = 1;
const FORM_ID = 'admin-form';

export default function AdminsPage() {
    const [admins, setAdmins] = useState<User[]>([]);
    const [branches, setBranches] = useState<Branch[]>([]);

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editAdmin, setEditAdmin] = useState<User | null>(null);
    const [form, setForm] = useState<CreateUser>({
        fullName: '', userName: '', email: '', phoneNumber: '',
        passwordHash: '', role: ADMIN_ROLE, branchId: undefined, branchIds: []
    });
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
    const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<'personal' | 'login'>('personal');
    // Pencere açıldığındaki form: değişiklik varken dışarı tıklama/Escape pencereyi kapatmaz (Modal dirty).
    const [initialForm, setInitialForm] = useState<CreateUser | null>(null);
    const [saving, setSaving] = useState(false);

    // Hata "Henüz yönetici yok" gibi görünmesin: yükleniyor / hata / boş / veri ayrı (QueryState).
    const load = useLoader(async () => {
        const users = await userService.getUsersByRestaurantId(true);
        setAdmins(users.filter(u => u.role === ADMIN_ROLE));
    });
    const loadAdmins = () => { void load.reload(); };

    useEffect(() => {
        branchService.getMyBranches()
            .then(setBranches)
            .catch(console.error);
    }, []);

    const generatePassword = () => {
        const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
        return Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
    };

    // Şube modundaki owner için varsayılan seçim aktif şube; "Tümü" modunda ilk şube.
    const defaultBranchIds = () => {
        const session = getSession();
        const active = session && !session.isCompanyScope ? session.restaurantId : null;
        const first = (active && branches.some(b => b.id === active)) ? active : branches[0]?.id;
        return first ? [first] : [];
    };

    const toggleBranch = (branchId: string, checked: boolean) => {
        setForm(prev => {
            const current = prev.branchIds ?? [];
            const next = checked ? [...current.filter(id => id !== branchId), branchId] : current.filter(id => id !== branchId);
            return { ...prev, branchIds: next, branchId: next[0] };
        });
    };

    const openCreateModal = () => {
        setEditAdmin(null);
        const initial = defaultBranchIds();
        const next: CreateUser = { fullName: '', userName: '', email: '', phoneNumber: '', passwordHash: generatePassword(), role: ADMIN_ROLE, branchId: initial[0], branchIds: initial };
        setForm(next);
        setInitialForm(next);
        setFieldErrors({});
        setActiveTab('personal');
        setIsModalOpen(true);
    };

    const openEditModal = (admin: User) => {
        setEditAdmin(admin);
        const initial = admin.branchIds?.length ? admin.branchIds : [admin.branchId];
        const next: CreateUser = { fullName: admin.fullName, userName: admin.userName, email: admin.email, phoneNumber: admin.phoneNumber, passwordHash: '', role: ADMIN_ROLE, branchId: initial[0], branchIds: initial };
        setForm(next);
        setInitialForm(next);
        setFieldErrors({});
        setActiveTab('personal');
        setIsModalOpen(true);
    };

    const personalFields = ['fullName', 'email', 'phoneNumber', 'branchId'];
    const loginFields = ['userName', 'passwordHash'];

    const handleDelete = async () => {
        if (!deleteTargetId) return;
        try {
            await userService.deleteUser(deleteTargetId);
            setAdmins(prev => prev.filter(u => u.id !== deleteTargetId));
            toast.success('Yönetici silindi.');
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                toast.error(err.response?.data?.error ?? err.response?.data?.message ?? 'Yönetici silinemedi.');
            }
        } finally {
            setDeleteTargetId(null);
        }
    };

    const toggleActive = async (admin: User) => {
        try {
            await userService.updateUser({
                id: admin.id, fullName: admin.fullName, userName: admin.userName, email: admin.email,
                phoneNumber: admin.phoneNumber, role: ADMIN_ROLE, isActive: !admin.isActive
            });
            setAdmins(prev => prev.map(u => u.id === admin.id ? { ...u, isActive: !u.isActive } : u));
            toast.success(admin.isActive ? 'Yönetici pasif yapıldı.' : 'Yönetici aktif yapıldı.');
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                toast.error(err.response?.data?.error ?? err.response?.data?.message ?? 'Durum güncellenemedi.');
            }
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const errors: Record<string, string> = {};
        if (!form.fullName.trim()) errors.fullName = 'Ad soyad boş bırakılamaz.';
        else if (form.fullName.length > 100) errors.fullName = 'En fazla 100 karakter.';
        if (!form.userName.trim()) errors.userName = 'Kullanıcı adı boş bırakılamaz.';
        else if (form.userName.length > 50) errors.userName = 'En fazla 50 karakter.';
        if (form.email && !isValidEmail(form.email)) errors.email = 'Geçerli bir e-posta giriniz.';
        if (form.phoneNumber.trim() && !isValidPhone(form.phoneNumber)) errors.phoneNumber = 'Geçerli bir telefon numarası giriniz.';
        if (!form.branchIds?.length) errors.branchId = 'En az bir şube seçilmelidir.';
        if (!editAdmin) {
            if (!form.passwordHash) errors.passwordHash = 'Şifre boş bırakılamaz.';
            else if (form.passwordHash.length < 6) errors.passwordHash = 'En az 6 karakter.';
        } else if (form.passwordHash && form.passwordHash.length < 6) {
            errors.passwordHash = 'En az 6 karakter.';
        }
        if (Object.keys(errors).length > 0) {
            setFieldErrors(errors);
            if (personalFields.some(f => errors[f]) && !loginFields.some(f => errors[f])) setActiveTab('personal');
            else if (loginFields.some(f => errors[f])) setActiveTab('login');
            return;
        }
        setFieldErrors({});
        setSaving(true);
        try {
            if (editAdmin) {
                await userService.updateUser({ id: editAdmin.id, ...form, role: ADMIN_ROLE, password: form.passwordHash, isActive: editAdmin.isActive });
            } else {
                await userService.createUser({ ...form, role: ADMIN_ROLE });
            }
            loadAdmins();
            setIsModalOpen(false);
            toast.success(editAdmin ? 'Yönetici güncellendi.' : 'Yönetici eklendi.');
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

    const formDirty = initialForm !== null && JSON.stringify(form) !== JSON.stringify(initialForm);

    return (
        <div className="space-y-5">
            <PageHeader
                title="Yöneticiler"
                description={load.status === 'ready' ? `${admins.length} yönetici hesabı` : undefined}
                actions={
                    <Button variant="primary" size="lg" onClick={openCreateModal}>
                        <Plus aria-hidden="true" />
                        Yönetici Ekle
                    </Button>
                }
            />

            <QueryState
                state={load}
                errorTitle="Yöneticiler yüklenemedi"
                isEmpty={admins.length === 0}
                empty={
                    <EmptyState
                        icon={ShieldCheck}
                        title="Henüz yönetici yok"
                        description="Şubeyi senin adına yönetecek kişiler. Bir yöneticiye birden fazla şube verebilirsin."
                        action={{ label: 'Yönetici ekle', onClick: openCreateModal }}
                    />
                }
                loading={<SkeletonCards count={4} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" cardClassName="h-40" />}
            >
                {() => (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                        {admins.map(admin => {
                            const initials = admin.fullName.split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase();
                            return (
                                <Card key={admin.id}>
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="flex min-w-0 items-center gap-3">
                                            <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-rb-purple-bg text-xs font-bold text-rb-purple" aria-hidden="true">
                                                {initials}
                                            </div>
                                            <div className="min-w-0">
                                                <p className="truncate text-body font-semibold text-foreground">{admin.fullName}</p>
                                                <p className="truncate text-label text-muted-foreground">{admin.email || '—'}</p>
                                            </div>
                                        </div>
                                        <div className="flex shrink-0 items-center gap-1">
                                            <Badge variant={admin.isActive ? 'success' : 'neutral'}>
                                                {admin.isActive ? 'Aktif' : 'Pasif'}
                                            </Badge>
                                            <Button
                                                variant="ghost"
                                                size="icon-sm"
                                                onClick={() => openEditModal(admin)}
                                                aria-label={`${admin.fullName} düzenle`}
                                                className="text-muted-foreground"
                                            >
                                                <Pencil aria-hidden="true" />
                                            </Button>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-1.5 text-label text-muted-foreground">
                                        <Store className="size-3.5 shrink-0" aria-hidden="true" />
                                        <span className="truncate">{admin.branchName || '—'}</span>
                                    </div>

                                    <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
                                        <Switch
                                            checked={admin.isActive}
                                            onCheckedChange={() => toggleActive(admin)}
                                            buttonClassName="min-h-8 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                                            label={<span className="text-label text-muted-foreground">{admin.isActive ? 'Erişim açık' : 'Erişim kapalı'}</span>}
                                        />
                                        <Button variant="destructive" size="sm" onClick={() => setDeleteTargetId(admin.id)}>
                                            Sil
                                        </Button>
                                    </div>
                                </Card>
                            );
                        })}
                    </div>
                )}
            </QueryState>

            {isModalOpen && (
                <Modal onClose={() => setIsModalOpen(false)} dirty={formDirty || saving}>
                    <ModalPanel size="md">
                        <ModalHeader
                            title={editAdmin ? 'Yöneticiyi Düzenle' : 'Yönetici Ekle'}
                            onClose={() => setIsModalOpen(false)}
                            closeDisabled={saving}
                        />

                        <Tabs value={activeTab} onValueChange={v => setActiveTab(v as 'personal' | 'login')} className="min-h-0 flex-1 gap-0">
                            <TabsList variant="line" className="shrink-0 justify-start border-b border-border px-6 pt-2 group-data-horizontal/tabs:h-auto [&>[data-slot=tabs-trigger]]:h-10 [&>[data-slot=tabs-trigger]]:flex-none">
                                <TabsTrigger value="personal">Kişisel Bilgiler</TabsTrigger>
                                <TabsTrigger value="login">Giriş Bilgileri</TabsTrigger>
                            </TabsList>

                            <form id={FORM_ID} onSubmit={handleSubmit} noValidate className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
                                <TabsContent value="personal" className="space-y-4">
                                    <div className="flex flex-col gap-1.5">
                                        <p id="admin-branches-label" className="text-xs font-semibold tracking-widest uppercase text-muted-foreground">
                                            Şubeler<span className="ml-0.5 text-rb-red" aria-hidden="true">*</span>
                                        </p>
                                        <div
                                            role="group"
                                            aria-labelledby="admin-branches-label"
                                            aria-describedby={fieldErrors.branchId ? 'admin-branches-error' : 'admin-branches-hint'}
                                            className={cn("divide-y divide-border overflow-hidden rounded-lg border border-border", fieldErrors.branchId && "border-destructive")}
                                        >
                                            {branches.map(branch => {
                                                const checked = form.branchIds?.includes(branch.id) ?? false;
                                                return (
                                                    <label key={branch.id} className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 text-body hover:bg-muted/50 has-[:focus-visible]:bg-muted/50">
                                                        <input
                                                            type="checkbox"
                                                            className="size-4 accent-rb-gold"
                                                            checked={checked}
                                                            onChange={e => toggleBranch(branch.id, e.target.checked)}
                                                        />
                                                        <span className="flex-1 text-foreground">{branch.branchName}</span>
                                                    </label>
                                                );
                                            })}
                                            {branches.length === 0 && (
                                                <p className="px-3 py-2.5 text-label text-muted-foreground">Henüz şube yok.</p>
                                            )}
                                        </div>
                                        {fieldErrors.branchId ? (
                                            <p id="admin-branches-error" role="alert" className="text-label text-rb-red">{fieldErrors.branchId}</p>
                                        ) : (
                                            <p id="admin-branches-hint" className="text-label text-muted-foreground">Birden fazla şube seçersen admin bu şubeler arasında sol alttaki seçiciden geçiş yapar.</p>
                                        )}
                                    </div>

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
                                            inputMode="tel"
                                            placeholder="0532 000 00 00"
                                            value={form.phoneNumber}
                                            onChange={e => setForm({ ...form, phoneNumber: e.target.value })}
                                        />
                                    </Field>
                                </TabsContent>

                                <TabsContent value="login" className="space-y-4">
                                    <Field label="Kullanıcı Adı" required error={fieldErrors.userName}>
                                        <Input
                                            placeholder="kullanici_adi"
                                            autoComplete="off"
                                            value={form.userName}
                                            onChange={e => setForm({ ...form, userName: e.target.value })}
                                        />
                                    </Field>

                                    <Field
                                        label="Şifre"
                                        required={!editAdmin}
                                        error={fieldErrors.passwordHash}
                                        hint={editAdmin ? 'Boş bırakırsanız değişmez.' : undefined}
                                    >
                                        <Input
                                            type="text"
                                            autoComplete="off"
                                            placeholder={editAdmin ? "Yeni şifre..." : "Şifre..."}
                                            value={form.passwordHash}
                                            onChange={e => setForm({ ...form, passwordHash: e.target.value })}
                                        />
                                    </Field>
                                </TabsContent>
                            </form>
                        </Tabs>

                        <ModalFooter>
                            <Button variant="secondary" size="lg" onClick={() => setIsModalOpen(false)} disabled={saving}>
                                İptal
                            </Button>
                            <Button variant="primary" size="lg" type="submit" form={FORM_ID} loading={saving}>
                                Kaydet
                            </Button>
                        </ModalFooter>
                    </ModalPanel>
                </Modal>
            )}

            <AlertDialog open={deleteTargetId !== null} onOpenChange={open => !open && setDeleteTargetId(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Yöneticiyi sil</AlertDialogTitle>
                        <AlertDialogDescription>
                            Bu admini silmek istediğinizden emin misiniz? Bu işlem geri alınamaz.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>İptal</AlertDialogCancel>
                        <AlertDialogAction variant="danger" onClick={handleDelete}>
                            Sil
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}

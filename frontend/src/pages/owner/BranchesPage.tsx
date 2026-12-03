import { useEffect, useState } from "react";
import { RbPlus, RbStore, RbTrash } from '@/components/icons';
import { EmptyState } from '@/components/ui/empty-state';
import axios from "axios";
import { toast } from "sonner";
import { BRANCHES_CHANGED_EVENT, branchService } from "@/features/branches/api/branchService";
import DeleteBranchDialog from "@/features/branches/components/DeleteBranchDialog";
import { authService } from "@/features/auth/api/authService";
import { getSession, startSession } from "@/lib/auth";
import { getApiErrorMessage } from "@/lib/apiError";
import type { Branch, CreateBranch, UpdateBranch } from "@/features/branches/types";
import { getTurkeyProvinces, type Province } from "@/lib/turkeyLocations";
import { cn } from "@/lib/utils";
import { formatPrice } from '@/lib/format';
import { useLoader } from '@/lib/useLoader';
import { Modal, ModalBody, ModalFooter, ModalHeader, ModalPanel } from '@/components/ui/modal';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { cardVariants } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input, NativeSelect } from '@/components/ui/input';
import { QueryState } from '@/components/ui/query-state';
import { SkeletonCards } from '@/components/ui/skeleton';


const EMPTY_FORM: CreateBranch = { name: '', managerName: '', phoneNumber: '', email: '', city: '', district: '', openAddress: '', taxRate: '' };

const sameForm = (a: CreateBranch, b: CreateBranch) =>
    (Object.keys(EMPTY_FORM) as (keyof CreateBranch)[]).every(key => a[key] === b[key]);

const isValidPhone = (value: string) => {
    if (!value.trim()) return true;
    const digits = value.replace(/\D/g, '').replace(/^90/, '').replace(/^0/, '');
    return /^\d{10}$/.test(digits);
};

export default function BranchesPage() {
    const [branches, setBranches] = useState<Branch[]>([]);

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [createForm, setCreateForm] = useState<CreateBranch>({ name: '', managerName: '', phoneNumber: '', email: '', city: '', district: '', openAddress: '', taxRate: '' });
    const [createErrors, setCreateErrors] = useState<Record<string, string>>({});
    const [saving, setSaving] = useState(false);

    const [editTarget, setEditTarget] = useState<Branch | null>(null);

    const [infoForm, setInfoForm] = useState<UpdateBranch>({ name: '', managerName: '', phoneNumber: '', email: '', city: '', district: '', openAddress: '', taxRate: '' });
    const [infoErrors, setInfoErrors] = useState<Record<string, string>>({});
    const [infoSaving, setInfoSaving] = useState(false);

    const [dayEndTimeInput, setDayEndTimeInput] = useState('00:00');
    const [timeZoneIdInput, setTimeZoneIdInput] = useState('Europe/Istanbul');
    const [dayEndSaving, setDayEndSaving] = useState(false);

    const [provinces, setProvinces] = useState<Province[]>([]);
    const districtsFor = (cityName: string) => provinces.find(p => p.name === cityName)?.districts ?? [];

    const [deleteTarget, setDeleteTarget] = useState<Branch | null>(null);

    // Yükleniyor / hata / boş ayrımı: istek başarısızsa "Henüz şube yok" değil hata kutusu çıkar.
    const load = useLoader(async () => { setBranches(await branchService.getMyBranches()); });
    const loadBranches = () => { void load.reload(); };

    useEffect(() => {
        getTurkeyProvinces().then(setProvinces).catch(console.error);
    }, []);

    const openCreateModal = () => {
        setCreateForm({ name: '', managerName: '', phoneNumber: '', email: '', city: '', district: '', openAddress: '', taxRate: '' });
        setCreateErrors({});
        setIsModalOpen(true);
    };

    const openEditModal = (branch: Branch) => {
        setEditTarget(branch);
        setInfoForm({
            name: branch.branchName,
            managerName: branch.managerName,
            phoneNumber: branch.number,
            email: branch.email,
            city: branch.city,
            district: branch.district,
            openAddress: branch.openAddress,
            taxRate: String(branch.taxRate),
        });
        setInfoErrors({});
        setDayEndTimeInput(branch.dayEndTime?.slice(0, 5) || '00:00');
        setTimeZoneIdInput(branch.timeZoneId || 'Europe/Istanbul');
    };

    const handleDayEndSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editTarget) return;
        setDayEndSaving(true);
        try {
            const dayEndTime = `${dayEndTimeInput}:00`;
            await branchService.updateDayEndSettings(editTarget.id, dayEndTime, timeZoneIdInput);
            setEditTarget(prev => prev ? { ...prev, dayEndTime, timeZoneId: timeZoneIdInput } : null);
            loadBranches();
            toast.success('Gün sonu ayarları güncellendi.');
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                toast.error(err.response?.data?.error ?? 'Gün sonu ayarları güncellenemedi.');
            }
        } finally {
            setDayEndSaving(false);
        }
    };

    const handleInfoSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editTarget) return;
        const errors: Record<string, string> = {};
        if (!infoForm.name.trim()) errors.name = 'Şube adı boş bırakılamaz.';
        if (infoForm.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(infoForm.email)) errors.email = 'Geçerli bir e-posta giriniz.';
        if (!isValidPhone(infoForm.phoneNumber)) errors.phoneNumber = 'Geçerli bir telefon numarası giriniz.';
        const infoTaxRate = Number(infoForm.taxRate);
        if (infoForm.taxRate.trim() === '' || Number.isNaN(infoTaxRate) || infoTaxRate < 0 || infoTaxRate > 100) {
            errors.taxRate = 'KDV oranı 0 ile 100 arasında olmalıdır.';
        }
        if (Object.keys(errors).length > 0) {
            setInfoErrors(errors);
            return;
        }
        setInfoErrors({});
        setInfoSaving(true);
        try {
            await branchService.updateBranch(editTarget.id, infoForm);
            setEditTarget(prev => prev ? {
                ...prev,
                branchName: infoForm.name,
                managerName: infoForm.managerName,
                number: infoForm.phoneNumber,
                email: infoForm.email,
                city: infoForm.city,
                district: infoForm.district,
                openAddress: infoForm.openAddress,
                taxRate: infoTaxRate,
            } : null);
            loadBranches();
            toast.success('Şube bilgileri güncellendi.');
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                toast.error(err.response?.data?.error ?? err.response?.data?.message ?? 'Şube bilgileri güncellenirken bir hata oluştu.');
            }
        } finally {
            setInfoSaving(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const errors: Record<string, string> = {};
        if (!createForm.name.trim()) errors.name = 'Şube adı boş bırakılamaz.';
        if (createForm.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(createForm.email)) errors.email = 'Geçerli bir e-posta giriniz.';
        if (!isValidPhone(createForm.phoneNumber)) errors.phoneNumber = 'Geçerli bir telefon numarası giriniz.';
        const createTaxRate = Number(createForm.taxRate);
        if (createForm.taxRate.trim() === '' || Number.isNaN(createTaxRate) || createTaxRate < 0 || createTaxRate > 100) {
            errors.taxRate = 'KDV oranı 0 ile 100 arasında olmalıdır.';
        }
        if (Object.keys(errors).length > 0) {
            setCreateErrors(errors);
            return;
        }
        setCreateErrors({});
        setSaving(true);
        try {
            await branchService.createBranch(createForm);
            loadBranches();
            window.dispatchEvent(new Event(BRANCHES_CHANGED_EVENT));
            setIsModalOpen(false);
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                setCreateErrors({ name: err.response?.data?.error ?? err.response?.data?.message ?? 'Şube eklenirken bir hata oluştu.' });
            }
        } finally {
            setSaving(false);
        }
    };

    const handleBranchDeleted = async (deleted: Branch) => {
        setDeleteTarget(null);
        setEditTarget(null);
        const remaining = branches.filter(b => b.id !== deleted.id);

        // Oturum silinen şubede açıksa token artık geçersiz bir kapsamı taşır: tek şube kaldıysa ona, yoksa "Tümü"ne geçilir.
        if (getSession()?.restaurantId === deleted.id) {
            const next = remaining.length === 1 ? remaining[0].id : null;
            try {
                const token = await authService.switchBranch(next);
                startSession(token);
                window.location.assign(next ? '/admin/branches' : '/owner/branches');
            } catch (err) {
                toast.error(getApiErrorMessage(err, 'Şube silindi ama görünüm değiştirilemedi. Lütfen yeniden giriş yapın.'));
            }
            return;
        }

        setBranches(remaining);
        loadBranches();
        window.dispatchEvent(new Event(BRANCHES_CHANGED_EVENT));
        toast.success(`${deleted.branchName} şubesi silindi.`);
    };

    // Kaydedilmemiş değişiklik varken dışarı tıklama / Escape pencereyi kapatmaz.
    const createDirty = isModalOpen && !sameForm(createForm, EMPTY_FORM);
    const editDirty = !!editTarget && (
        !sameForm(infoForm, {
            name: editTarget.branchName,
            managerName: editTarget.managerName,
            phoneNumber: editTarget.number,
            email: editTarget.email,
            city: editTarget.city,
            district: editTarget.district,
            openAddress: editTarget.openAddress,
            taxRate: String(editTarget.taxRate),
        })
        || dayEndTimeInput !== (editTarget.dayEndTime?.slice(0, 5) || '00:00')
        || timeZoneIdInput !== (editTarget.timeZoneId || 'Europe/Istanbul')
    );

    return (
        <div className="space-y-5">
            <PageHeader
                title="Şubeler"
                description={load.status === 'ready' ? `${branches.length} şube` : undefined}
                actions={
                    <Button variant="primary" size="lg" onClick={openCreateModal}>
                        <RbPlus aria-hidden="true" />
                        Şube Ekle
                    </Button>
                }
            />

            <QueryState
                state={load}
                errorTitle="Şubeler yüklenemedi"
                isEmpty={branches.length === 0}
                loading={<SkeletonCards count={3} className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3" cardClassName="h-48" />}
                empty={
                    <EmptyState
                        icon={RbStore}
                        title="Henüz şube yok"
                        description="Her şube kendi menüsü, masaları ve kasasıyla çalışır."
                        action={{ label: 'Yeni şube ekle', onClick: openCreateModal }}
                    />
                }
            >
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {branches.map(branch => {
                        const address = [branch.district, branch.city].filter(Boolean).join(', ');
                        return (
                            <button
                                key={branch.id}
                                type="button"
                                onClick={() => openEditModal(branch)}
                                aria-label={`${branch.branchName} şubesini düzenle`}
                                className={cn(
                                    cardVariants({ padding: 'lg', interactive: true }),
                                    'gap-0 text-left outline-none hover:border-rb-gold/50 focus-visible:ring-3 focus-visible:ring-ring/50',
                                )}
                            >
                                <h2 className="font-serif text-title font-bold text-foreground">{branch.branchName}</h2>
                                <p className="mt-1 text-body text-muted-foreground">{address || '—'}</p>
                                <div className="mt-4 grid grid-cols-3 gap-2 border-t border-border pt-4 text-center">
                                    <div>
                                        <p className="font-serif text-title font-bold text-foreground tabular-nums">{branch.tableCount ?? 0}</p>
                                        <p className="text-xs text-muted-foreground">Masa</p>
                                    </div>
                                    <div>
                                        <p className="font-serif text-title font-bold text-foreground tabular-nums">{branch.staffCount ?? 0}</p>
                                        <p className="text-xs text-muted-foreground">Çalışan</p>
                                    </div>
                                    <div>
                                        <p className="font-serif text-title font-bold text-foreground tabular-nums">{formatPrice(branch.revenue ?? 0)} ₺</p>
                                        <p className="text-xs text-muted-foreground">Toplam ciro</p>
                                    </div>
                                </div>
                                <div className="mt-3 flex items-center justify-between border-t border-border pt-3 text-body">
                                    <span className="text-muted-foreground">Yönetici</span>
                                    <span className="font-semibold text-foreground">{branch.managerName || '—'}</span>
                                </div>
                            </button>
                        );
                    })}
                </div>
            </QueryState>

            {/* Create Modal */}
            {isModalOpen && (
                <Modal onClose={() => setIsModalOpen(false)} dirty={createDirty}>
                    <ModalPanel size="lg">
                        <ModalHeader title="Şube Ekle" onClose={() => setIsModalOpen(false)} closeDisabled={saving} />

                        <form id="branch-create-form" onSubmit={handleSubmit} noValidate className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <Field label="Şube adı" error={createErrors.name} required>
                                    <Input
                                        placeholder="Örn. Kadıköy Şubesi"
                                        value={createForm.name}
                                        onChange={e => setCreateForm({ ...createForm, name: e.target.value })}
                                    />
                                </Field>
                                <Field label="Yönetici adı">
                                    <Input
                                        placeholder="Şube yöneticisi..."
                                        value={createForm.managerName}
                                        onChange={e => setCreateForm({ ...createForm, managerName: e.target.value })}
                                    />
                                </Field>
                            </div>
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <Field label="Telefon" error={createErrors.phoneNumber}>
                                    <Input
                                        type="tel"
                                        inputMode="tel"
                                        placeholder="0212 000 00 00"
                                        value={createForm.phoneNumber}
                                        onChange={e => setCreateForm({ ...createForm, phoneNumber: e.target.value })}
                                    />
                                </Field>
                                <Field label="E-posta" error={createErrors.email}>
                                    <Input
                                        type="email"
                                        value={createForm.email}
                                        onChange={e => setCreateForm({ ...createForm, email: e.target.value })}
                                    />
                                </Field>
                            </div>
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <Field label="Şehir">
                                    <NativeSelect
                                        value={createForm.city}
                                        onChange={e => setCreateForm({ ...createForm, city: e.target.value, district: '' })}
                                    >
                                        <option value="">Seçiniz...</option>
                                        {provinces.map(p => (
                                            <option key={p.name} value={p.name}>{p.name}</option>
                                        ))}
                                    </NativeSelect>
                                </Field>
                                <Field label="İlçe">
                                    <NativeSelect
                                        value={createForm.district}
                                        onChange={e => setCreateForm({ ...createForm, district: e.target.value })}
                                        disabled={!createForm.city}
                                    >
                                        <option value="">Seçiniz...</option>
                                        {districtsFor(createForm.city).map(d => (
                                            <option key={d.id} value={d.name}>{d.name}</option>
                                        ))}
                                    </NativeSelect>
                                </Field>
                            </div>
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <Field label="Açık adres">
                                    <Input
                                        placeholder="Cadde, sokak, no..."
                                        value={createForm.openAddress}
                                        onChange={e => setCreateForm({ ...createForm, openAddress: e.target.value })}
                                    />
                                </Field>
                                <Field label="KDV oranı (%)" error={createErrors.taxRate} required>
                                    <Input
                                        type="number"
                                        inputMode="decimal"
                                        min={0}
                                        max={100}
                                        step="0.01"
                                        placeholder="Örn. 10"
                                        value={createForm.taxRate}
                                        onChange={e => setCreateForm({ ...createForm, taxRate: e.target.value })}
                                    />
                                </Field>
                            </div>
                        </form>

                        <ModalFooter>
                            <Button variant="secondary" size="lg" onClick={() => setIsModalOpen(false)} disabled={saving}>
                                İptal
                            </Button>
                            <Button variant="primary" size="lg" type="submit" form="branch-create-form" loading={saving}>
                                Kaydet
                            </Button>
                        </ModalFooter>
                    </ModalPanel>
                </Modal>
            )}

            {/* Branch Detail Modal */}
            {editTarget && (
                <Modal onClose={() => setEditTarget(null)} dirty={editDirty}>
                    <ModalPanel size="lg">
                        <ModalHeader title={editTarget.branchName} onClose={() => setEditTarget(null)} />

                        <ModalBody className="space-y-0 p-0">
                            <form onSubmit={handleInfoSubmit} noValidate className="space-y-3 px-6 py-5">
                                <h3 className="text-body font-semibold text-foreground">Şube bilgileri</h3>
                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                    <Field label="Şube adı" error={infoErrors.name} required>
                                        <Input
                                            value={infoForm.name}
                                            onChange={e => setInfoForm({ ...infoForm, name: e.target.value })}
                                        />
                                    </Field>
                                    <Field label="Yönetici adı">
                                        <Input
                                            placeholder="Şube yöneticisi..."
                                            value={infoForm.managerName}
                                            onChange={e => setInfoForm({ ...infoForm, managerName: e.target.value })}
                                        />
                                    </Field>
                                </div>
                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                    <Field label="Telefon" error={infoErrors.phoneNumber}>
                                        <Input
                                            type="tel"
                                            inputMode="tel"
                                            placeholder="0212 000 00 00"
                                            value={infoForm.phoneNumber}
                                            onChange={e => setInfoForm({ ...infoForm, phoneNumber: e.target.value })}
                                        />
                                    </Field>
                                    <Field label="E-posta" error={infoErrors.email}>
                                        <Input
                                            type="email"
                                            value={infoForm.email}
                                            onChange={e => setInfoForm({ ...infoForm, email: e.target.value })}
                                        />
                                    </Field>
                                </div>
                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                    <Field label="Şehir">
                                        <NativeSelect
                                            value={infoForm.city}
                                            onChange={e => setInfoForm({ ...infoForm, city: e.target.value, district: '' })}
                                        >
                                            <option value="">Seçiniz...</option>
                                            {provinces.map(p => (
                                                <option key={p.name} value={p.name}>{p.name}</option>
                                            ))}
                                        </NativeSelect>
                                    </Field>
                                    <Field label="İlçe">
                                        <NativeSelect
                                            value={infoForm.district}
                                            onChange={e => setInfoForm({ ...infoForm, district: e.target.value })}
                                            disabled={!infoForm.city}
                                        >
                                            <option value="">Seçiniz...</option>
                                            {districtsFor(infoForm.city).map(d => (
                                                <option key={d.id} value={d.name}>{d.name}</option>
                                            ))}
                                        </NativeSelect>
                                    </Field>
                                </div>
                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                    <Field label="Açık adres">
                                        <Input
                                            placeholder="Cadde, sokak, no..."
                                            value={infoForm.openAddress}
                                            onChange={e => setInfoForm({ ...infoForm, openAddress: e.target.value })}
                                        />
                                    </Field>
                                    <Field label="KDV oranı (%)" error={infoErrors.taxRate} required>
                                        <Input
                                            type="number"
                                            inputMode="decimal"
                                            min={0}
                                            max={100}
                                            step="0.01"
                                            placeholder="Örn. 10"
                                            value={infoForm.taxRate}
                                            onChange={e => setInfoForm({ ...infoForm, taxRate: e.target.value })}
                                        />
                                    </Field>
                                </div>
                                <div className="flex justify-end">
                                    <Button variant="primary" size="lg" type="submit" loading={infoSaving}>
                                        Şube bilgilerini kaydet
                                    </Button>
                                </div>
                            </form>

                            <form onSubmit={handleDayEndSubmit} className="space-y-3 border-t border-border px-6 py-5">
                                <div>
                                    <h3 className="text-body font-semibold text-foreground">Gün sonu ayarları</h3>
                                    <p className="mt-1 text-label text-muted-foreground">
                                        Şubede o gün açık kalan vardiyalar bu saatte otomatik olarak (sayım istenmeden) kapatılır.
                                    </p>
                                </div>
                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                    <Field label="Gün sonu saati" hint="24 saat biçiminde (SS:DD)">
                                        <Input
                                            type="time"
                                            value={dayEndTimeInput}
                                            onChange={e => setDayEndTimeInput(e.target.value)}
                                        />
                                    </Field>
                                    <Field label="Saat dilimi">
                                        <NativeSelect
                                            value={timeZoneIdInput}
                                            onChange={e => setTimeZoneIdInput(e.target.value)}
                                        >
                                            <option value="Europe/Istanbul">İstanbul (UTC+3)</option>
                                            <option value="UTC">UTC</option>
                                        </NativeSelect>
                                    </Field>
                                </div>
                                <div className="flex justify-end">
                                    <Button variant="secondary" size="lg" type="submit" loading={dayEndSaving}>
                                        Gün sonu ayarlarını kaydet
                                    </Button>
                                </div>
                            </form>

                            <div className="space-y-2 border-t border-border px-6 py-5">
                                <h3 className="text-body font-semibold text-foreground">Şubeyi sil</h3>
                                {branches.length > 1 ? (
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <p className="min-w-48 flex-1 text-label text-muted-foreground">
                                            Şube listelerden ve müşteri sitesinden kalkar; geçmiş adisyon ve ödemeler raporlarda kalır.
                                        </p>
                                        <Button variant="destructive" size="lg" onClick={() => setDeleteTarget(editTarget)}>
                                            <RbTrash aria-hidden="true" />
                                            Şubeyi sil
                                        </Button>
                                    </div>
                                ) : (
                                    <p className="text-label text-muted-foreground">
                                        Restoranın tek şubesi silinemez. Bilgilerini yukarıdan düzenleyebilir ya da önce yeni bir şube ekleyebilirsiniz.
                                    </p>
                                )}
                            </div>
                        </ModalBody>

                        <ModalFooter>
                            <Button variant="secondary" size="lg" onClick={() => setEditTarget(null)}>
                                Kapat
                            </Button>
                        </ModalFooter>
                    </ModalPanel>
                </Modal>
            )}

            <DeleteBranchDialog
                branch={deleteTarget}
                onClose={() => setDeleteTarget(null)}
                onDeleted={deleted => { void handleBranchDeleted(deleted); }}
            />
        </div>
    );
}

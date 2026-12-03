import { useState } from "react";
import { toast } from "sonner";
import { ChevronRight, Lock } from "lucide-react";
import { cardVariants } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { InlineError } from "@/components/ui/page-state";
import { QueryState } from "@/components/ui/query-state";
import { getSession, startSession } from "@/lib/auth";
import { authService } from "@/features/auth/api/authService";
import { branchService } from "@/features/branches/api/branchService";
import { branchSiteInfoService, type BranchSiteInfo } from "@/features/branches/api/branchSiteInfoService";
import { companyService } from "@/features/companies/api/companyService";
import type { Branch } from "@/features/branches/types";
import { isSingleBranchOwner, useMyBranches } from "@/features/branches/useMyBranches";
import { getApiErrorMessage } from "@/lib/apiError";
import { useLoader } from "@/lib/useLoader";
import { slugify } from "@/lib/slug";
import { isValidEmail, isValidPhone } from "@/lib/validators";
import { cn } from "@/lib/utils";
import { SettingsSection, SettingsSkeleton } from "./SettingsFields";
import { timeOptions } from "./hoursTime";
import SettingsSaveBar from "./SettingsSaveBar";
import SiteAddressSection from "./SiteAddressSection";
import { useSettingsDirty } from "./settingsTabs";

// Ayarlar → Restoranım: restoranla ilgili temel bilgilerin hepsi tek formda, tek Kaydet'le.
// Kaynaklar ayrı: şube bilgileri (Şubeler'deki aynı uç, yalnız sahip), gün sonu (sahip + yönetici), WhatsApp ve
// "nasıl gelinir" (site-info), marka adı ve site adresi (şirket geneli). Kaydet yalnızca değişen parçaları
// gönderir. Yönetici şube bilgilerini ve şirket alanlarını göremez/değiştiremez; görür ama kilitli.
// Marka adı ve site adresi bütün şubelere ortak: burada yalnız tek şubeli sahip değiştirir. Çok şubeli sahip bunları
// "Tümü" modundaki "Marka ve site adresi" sayfasında (/owner/branding) değiştirir; burada yalnız okunur.

interface Draft {
    brandName: string;
    slug: string;
    branchName: string;
    managerName: string;
    phone: string;
    email: string;
    city: string;
    district: string;
    openAddress: string;
    taxRate: string;
    whatsapp: string;
    directions: string;
    dayEndTime: string;
    timeZoneId: string;
}

interface Loaded {
    branch: Branch;
    siteInfo: BranchSiteInfo;
    companyId: string | null;
    draft: Draft;
}

// Sınırlar SiteInfoTab ile aynı (backend Branch / SiteContent).
const LIMITS = { whatsapp: 20, directions: 200 } as const;

const toDraft = (branch: Branch, siteInfo: BranchSiteInfo, company: { name: string; slug: string } | null): Draft => ({
    brandName: company?.name ?? '',
    slug: company?.slug ?? branch.slug ?? '',
    branchName: branch.branchName ?? '',
    managerName: branch.managerName ?? '',
    phone: branch.number ?? '',
    email: branch.email ?? '',
    city: branch.city ?? '',
    district: branch.district ?? '',
    openAddress: branch.openAddress ?? '',
    taxRate: String(branch.taxRate ?? ''),
    whatsapp: siteInfo.whatsappPhone ?? '',
    directions: siteInfo.directionsNote ?? '',
    dayEndTime: branch.dayEndTime?.slice(0, 5) || '00:00',
    timeZoneId: branch.timeZoneId || 'Europe/Istanbul',
});

const BRANCH_KEYS = ['branchName', 'managerName', 'phone', 'email', 'city', 'district', 'openAddress', 'taxRate'] as const;
const changed = (a: Draft, b: Draft, keys: readonly (keyof Draft)[]) => keys.some(k => a[k] !== b[k]);

export default function RestaurantInfoTab() {
    const isOwner = getSession()?.role === 'Owner';
    const myBranches = useMyBranches();
    const singleBranch = isSingleBranchOwner(getSession()?.role, myBranches);
    const multiBranch = myBranches !== null && myBranches.length > 1;
    // Şirket alanları (marka adı, site adresi) burada yalnız tek şubeli sahipte düzenlenir.
    const canEditCompany = isOwner && singleBranch;
    const [loaded, setLoaded] = useState<Loaded | null>(null);
    const [draft, setDraft] = useState<Draft | null>(null);
    const [errors, setErrors] = useState<Partial<Record<keyof Draft, string>>>({});
    const [saving, setSaving] = useState(false);

    // useLoader: yükleniyor / hata + Tekrar dene ayrımı; state yalnız istek bittikten sonra yazılır.
    const load = useLoader(async () => {
        const [branch, siteInfo, company] = await Promise.all([
            branchService.getMyBranch(),
            branchSiteInfoService.get(),
            isOwner ? companyService.getMyCompany() : Promise.resolve(null),
        ]);
        const next = toDraft(branch, siteInfo, company);
        setLoaded({ branch, siteInfo, companyId: company?.id ?? null, draft: next });
        setDraft(next);
        setErrors({});
    }, isOwner ? 'owner' : 'staff');

    const dirty = !!loaded && !!draft && JSON.stringify(loaded.draft) !== JSON.stringify(draft);
    useSettingsDirty('restoran', dirty);

    const set = (patch: Partial<Draft>) => {
        setDraft(d => (d ? { ...d, ...patch } : d));
        setErrors(e => {
            const next = { ...e };
            (Object.keys(patch) as (keyof Draft)[]).forEach(k => delete next[k]);
            return next;
        });
    };

    const validate = (d: Draft): Partial<Record<keyof Draft, string>> => {
        const e: Partial<Record<keyof Draft, string>> = {};
        if (canEditCompany) {
            if (!d.brandName.trim()) e.brandName = 'Marka adı boş bırakılamaz.';
            if (!slugify(d.slug)) e.slug = 'Geçerli bir adres girin.';
        }
        if (isOwner) {
            if (!d.branchName.trim()) e.branchName = 'Şube adı boş bırakılamaz.';
            if (!isValidPhone(d.phone)) e.phone = 'Geçerli bir telefon numarası girin.';
            if (!isValidEmail(d.email)) e.email = 'Geçerli bir e-posta girin.';
            const tax = Number(d.taxRate);
            if (d.taxRate.trim() === '' || Number.isNaN(tax) || tax < 0 || tax > 100) e.taxRate = 'KDV oranı 0 ile 100 arasında olmalı.';
        }
        return e;
    };

    const save = async () => {
        if (!loaded || !draft) return;
        const found = validate(draft);
        setErrors(found);
        if (Object.keys(found).length > 0) {
            toast.error('Bazı alanlar hatalı; kırmızı yazılara bakın.');
            return;
        }

        const before = loaded.draft;
        const failures: string[] = [];
        const run = async (fallback: string, job: () => Promise<unknown>) => {
            try { await job(); } catch (err) { failures.push(getApiErrorMessage(err, fallback)); }
        };

        setSaving(true);
        if (isOwner && changed(before, draft, BRANCH_KEYS)) {
            await run('Şube bilgileri kaydedilemedi.', () => branchService.updateBranch(loaded.branch.id, {
                name: draft.branchName.trim(),
                managerName: draft.managerName.trim(),
                phoneNumber: draft.phone.trim(),
                email: draft.email.trim(),
                city: draft.city.trim(),
                district: draft.district.trim(),
                openAddress: draft.openAddress.trim(),
                taxRate: draft.taxRate,
            }));
        }
        if (changed(before, draft, ['dayEndTime', 'timeZoneId'])) {
            await run('Gün sonu ayarları kaydedilemedi.', () =>
                branchService.updateDayEndSettings(loaded.branch.id, `${draft.dayEndTime}:00`, draft.timeZoneId));
        }
        if (changed(before, draft, ['whatsapp', 'directions'])) {
            await run('WhatsApp ve tarif bilgisi kaydedilemedi.', () => branchSiteInfoService.update({
                ...loaded.siteInfo,
                whatsappPhone: draft.whatsapp.trim(),
                directionsNote: draft.directions.trim(),
            }));
        }
        if (canEditCompany && draft.brandName !== before.brandName) {
            await run('Marka adı kaydedilemedi.', () => companyService.updateCompany({ name: draft.brandName.trim() }));
        }
        if (canEditCompany && loaded.companyId && slugify(draft.slug) !== before.slug) {
            await run('Site adresi kaydedilemedi.', () => companyService.setBranchSlug(loaded.companyId!, slugify(draft.slug)));
        }
        setSaving(false);

        if (failures.length > 0) {
            failures.forEach(msg => toast.error(msg));
        } else {
            toast.success('Restoran bilgileri kaydedildi.');
        }
        // Başarılı parçalar sunucudan taze gelsin; başarısız olanlarda taslak korunur.
        if (failures.length === 0) await load.reload();
    };

    // Çok şubeli sahip: "Tümü" görünümüne geçip "Marka ve site adresi" sayfasını açar (şube seçicideki geçişle aynı).
    // Kaydedilmemiş değişiklik varsa tarayıcının "ayrıl" uyarısı çıkar (Ayarlar sayfasının beforeunload'u).
    const openCompanyBranding = async () => {
        try {
            const token = await authService.switchBranch(null);
            startSession(token);
            window.location.assign('/owner/branding');
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Tümü görünümüne geçilemedi.'));
        }
    };

    if (!loaded || !draft) {
        return <QueryState state={load} errorTitle="Restoran bilgileri yüklenemedi" loading={<SettingsSkeleton />}>{null}</QueryState>;
    }

    const lockBranch = !isOwner;

    return (
        <div className="grid gap-4">
            {load.error != null && <InlineError onRetry={() => void load.reload()} retrying={load.refreshing} />}
            {lockBranch && (
                <div className="flex items-center gap-2 rounded-xl border border-rb-amber/20 bg-rb-amber-bg px-4 py-3 text-body text-rb-amber">
                    <Lock className="size-4 shrink-0" aria-hidden="true" />
                    <span>Ad, adres ve telefonu restoran sahibi değiştirir. WhatsApp, tarif ve gün sonu saatini sen de değiştirebilirsin.</span>
                </div>
            )}

            <SettingsSection title="Temel bilgiler">
                <div className="grid gap-4 sm:grid-cols-2">
                    {isOwner && (
                        <Field label="Marka adı" hint={canEditCompany ? 'Sitede ve müşteri ekranlarında görünen ad.' : 'Bütün şubeler için ortak.'} error={errors.brandName}>
                            <Input value={draft.brandName} disabled={!canEditCompany} onChange={e => set({ brandName: e.target.value })} />
                        </Field>
                    )}
                    <Field label="Şube adı" hint="Panelde ve şube seçicide görünen ad." error={errors.branchName}>
                        <Input value={draft.branchName} disabled={lockBranch} onChange={e => set({ branchName: e.target.value })} />
                    </Field>
                    <Field label="Telefon" error={errors.phone}>
                        <Input type="tel" value={draft.phone} disabled={lockBranch} onChange={e => set({ phone: e.target.value })} />
                    </Field>
                    <Field label="WhatsApp" hint="Sitede WhatsApp düğmesi olur; IBAN ödemesinde dekont buraya gelir.">
                        <Input type="tel" maxLength={LIMITS.whatsapp} value={draft.whatsapp} placeholder="0532 000 48 48"
                            onChange={e => set({ whatsapp: e.target.value })} />
                    </Field>
                    <Field label="E-posta" error={errors.email}>
                        <Input type="email" value={draft.email} disabled={lockBranch} onChange={e => set({ email: e.target.value })} />
                    </Field>
                    <Field label="Yönetici">
                        <Input value={draft.managerName} disabled={lockBranch} onChange={e => set({ managerName: e.target.value })} />
                    </Field>
                </div>
            </SettingsSection>

            <SettingsSection title="Adres" description="Sitede, haritada ve kurye yol tarifinde bu adres kullanılır.">
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="İl">
                        <Input value={draft.city} disabled={lockBranch} onChange={e => set({ city: e.target.value })} />
                    </Field>
                    <Field label="İlçe">
                        <Input value={draft.district} disabled={lockBranch} onChange={e => set({ district: e.target.value })} />
                    </Field>
                </div>
                <Field label="Açık adres">
                    <Input value={draft.openAddress} disabled={lockBranch} onChange={e => set({ openAddress: e.target.value })}
                        placeholder="Mahalle, sokak, numara" />
                </Field>
                <Field label="Nasıl gelinir (isteğe bağlı)" hint="Metro, otobüs, otopark: kısa bir tarif. Sitede adresin altında görünür.">
                    <Textarea rows={2} maxLength={LIMITS.directions} value={draft.directions} placeholder="Kağıthane metrosundan 5 dk yürüme."
                        onChange={e => set({ directions: e.target.value })} className="resize-y" />
                </Field>
            </SettingsSection>

            <SiteAddressSection value={draft.slug} savedSlug={loaded.draft.slug} editable={canEditCompany} error={errors.slug}
                onChange={slug => set({ slug })} sharedAcrossBranches={!singleBranch}
                onOpenCompanySettings={isOwner && multiBranch ? openCompanyBranding : undefined} />

            <details className={cn(cardVariants({ padding: 'none' }), "group p-4 sm:p-5")}>
                <summary className="flex cursor-pointer list-none items-center gap-2 rounded-md text-title font-semibold text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
                    <ChevronRight className="size-4 shrink-0 transition-transform group-open:rotate-90" aria-hidden="true" />
                    Gelişmiş: KDV oranı, gün sonu saati, saat dilimi
                </summary>
                <div className="mt-4 grid gap-4 sm:grid-cols-3">
                    <Field label="KDV oranı (%)" error={errors.taxRate}>
                        <Input type="number" inputMode="decimal" min={0} max={100} value={draft.taxRate} disabled={lockBranch}
                            onChange={e => set({ taxRate: e.target.value })} className="tabular-nums" />
                    </Field>
                    <Field label="Gün sonu saati" hint="Açık kalan vardiyalar bu saatte kapanır.">
                        <NativeSelect value={draft.dayEndTime} onChange={e => set({ dayEndTime: e.target.value })} className="tabular-nums">
                            {timeOptions(30, draft.dayEndTime).map(t => <option key={t} value={t}>{t}</option>)}
                        </NativeSelect>
                    </Field>
                    <Field label="Saat dilimi">
                        <NativeSelect value={draft.timeZoneId} onChange={e => set({ timeZoneId: e.target.value })}>
                            <option value="Europe/Istanbul">İstanbul (UTC+3)</option>
                            <option value="UTC">UTC</option>
                        </NativeSelect>
                    </Field>
                </div>
            </details>

            <SettingsSaveBar dirty={dirty} saving={saving} onSave={save} onDiscard={() => { setDraft(loaded.draft); setErrors({}); }} />
        </div>
    );
}

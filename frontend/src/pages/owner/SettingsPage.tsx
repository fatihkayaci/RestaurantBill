import { useEffect, useState } from "react";
import { toast } from "sonner";
import { companyService } from "@/features/companies/api/companyService";
import { getApiErrorMessage } from "@/lib/apiError";
import { slugify } from "@/lib/slug";
import { useLoader } from "@/lib/useLoader";
import { PageHeader } from "@/components/ui/page-header";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { InlineError } from "@/components/ui/page-state";
import { QueryState } from "@/components/ui/query-state";
import { SettingsSection, SettingsSkeleton } from "@/pages/admin/settings/SettingsFields";
import SettingsSaveBar from "@/pages/admin/settings/SettingsSaveBar";
import SiteAddressSection from "@/pages/admin/settings/SiteAddressSection";

// "Tümü" modunda (çok şubeli sahip) şirket geneli marka adı ve site adresi. Tek şubede aynı alanlar
// Ayarlar → Restoranım'da; /admin/branding oraya yönlenir. Alanlar ve kaydetme Restoranım ile aynı:
// tek kaydet çubuğu, yalnız değişen parça gönderilir (önce marka adı, sonra adres).

interface Draft {
    brandName: string;
    slug: string;
}

interface Loaded {
    companyId: string;
    draft: Draft;
}

export default function SettingsPage() {
    const [loaded, setLoaded] = useState<Loaded | null>(null);
    const [draft, setDraft] = useState<Draft | null>(null);
    const [errors, setErrors] = useState<Partial<Record<keyof Draft, string>>>({});
    const [saving, setSaving] = useState(false);

    // Yüklenemezse boş form değil hata + Tekrar dene görünür (boş adla kaydetme riski de kalkar).
    const load = useLoader(async () => {
        const company = await companyService.getMyCompany();
        const next = { brandName: company.name, slug: company.slug ?? '' };
        setLoaded({ companyId: company.id, draft: next });
        setDraft(next);
        setErrors({});
    });

    const dirty = !!loaded && !!draft && JSON.stringify(loaded.draft) !== JSON.stringify(draft);

    // Kaydedilmemiş değişiklik varken sayfayı yenilemek/kapatmak tarayıcının uyarısını açar.
    useEffect(() => {
        if (!dirty) return;
        const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
        window.addEventListener('beforeunload', onBeforeUnload);
        return () => window.removeEventListener('beforeunload', onBeforeUnload);
    }, [dirty]);

    const set = (patch: Partial<Draft>) => {
        setDraft(d => (d ? { ...d, ...patch } : d));
        setErrors(e => {
            const next = { ...e };
            (Object.keys(patch) as (keyof Draft)[]).forEach(k => delete next[k]);
            return next;
        });
    };

    const save = async () => {
        if (!loaded || !draft) return;
        const found: Partial<Record<keyof Draft, string>> = {};
        if (!draft.brandName.trim()) found.brandName = 'Marka adı boş bırakılamaz.';
        if (!slugify(draft.slug)) found.slug = 'Geçerli bir adres girin.';
        setErrors(found);
        if (Object.keys(found).length > 0) {
            toast.error('Bazı alanlar hatalı; kırmızı yazılara bakın.');
            return;
        }

        const before = loaded.draft;
        const failed: Partial<Record<keyof Draft, string>> = {};
        const run = async (key: keyof Draft, fallback: string, job: () => Promise<unknown>) => {
            try { await job(); } catch (err) { failed[key] = getApiErrorMessage(err, fallback); }
        };

        setSaving(true);
        if (draft.brandName !== before.brandName) {
            await run('brandName', 'Marka adı kaydedilemedi.', () => companyService.updateCompany({ name: draft.brandName.trim() }));
        }
        if (slugify(draft.slug) !== before.slug) {
            await run('slug', 'Site adresi kaydedilemedi.', () => companyService.setBranchSlug(loaded.companyId, slugify(draft.slug)));
        }
        setSaving(false);

        const messages = Object.values(failed);
        if (messages.length > 0) {
            // Hata hem alanın altında hem toast'ta: ör. "bu adres alınmış" adres kutusunun altında kalır.
            setErrors(failed);
            messages.forEach(msg => toast.error(msg));
            return;
        }
        toast.success('Marka adı ve site adresi kaydedildi.');
        await load.reload();
    };

    return (
        <div className="space-y-5">
            <PageHeader title="Marka ve site adresi" description="Bütün şubeler için ortak marka adı ve site adresi." />

            {!loaded || !draft ? (
                <QueryState state={load} errorTitle="Marka ve site adresi yüklenemedi" loading={<SettingsSkeleton />}>{null}</QueryState>
            ) : (
                <div className="grid gap-4">
                    {load.error != null && <InlineError onRetry={() => void load.reload()} retrying={load.refreshing} />}

                    <SettingsSection title="Marka">
                        <Field label="Marka adı" hint="Sitede ve müşteri ekranlarında görünen ad. Bütün şubeler için ortak." error={errors.brandName}
                            className="sm:max-w-md">
                            <Input value={draft.brandName} onChange={e => set({ brandName: e.target.value })} />
                        </Field>
                    </SettingsSection>

                    <SiteAddressSection value={draft.slug} savedSlug={loaded.draft.slug} editable error={errors.slug}
                        onChange={slug => set({ slug })} sharedAcrossBranches />

                    <SettingsSaveBar dirty={dirty} saving={saving} onSave={save} onDiscard={() => { setDraft(loaded.draft); setErrors({}); }} />
                </div>
            )}
        </div>
    );
}

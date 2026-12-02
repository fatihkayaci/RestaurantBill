import { useRef, useState, type ReactNode } from "react";
import { QRCodeCanvas } from "qrcode.react";
import { toast } from "sonner";
import { AlertTriangle, ChevronRight, ExternalLink, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cardVariants, CardDescription, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { InlineError } from "@/components/ui/page-state";
import { QueryState } from "@/components/ui/query-state";
import { getSession } from "@/lib/auth";
import { branchService } from "@/features/branches/api/branchService";
import { branchSiteInfoService, type BranchSiteInfo } from "@/features/branches/api/branchSiteInfoService";
import { companyService } from "@/features/companies/api/companyService";
import type { Branch } from "@/features/branches/types";
import { isSingleBranchOwner, useMyBranches } from "@/features/branches/useMyBranches";
import { downloadCanvasPng, staffLoginHost, staffLoginUrl } from "@/lib/loginAddress";
import { getApiErrorMessage } from "@/lib/apiError";
import { useLoader } from "@/lib/useLoader";
import { slugify } from "@/lib/slug";
import { ROOT_DOMAIN } from "@/lib/tenant";
import { isValidEmail, isValidPhone } from "@/lib/validators";
import { cn } from "@/lib/utils";
import { SettingsSkeleton } from "./SettingsFields";
import { timeOptions } from "./hoursTime";
import SettingsSaveBar from "./SettingsSaveBar";
import { useSettingsDirty } from "./settingsTabs";

// Ayarlar → Restoranım: restoranla ilgili temel bilgilerin hepsi tek formda, tek Kaydet'le.
// Kaynaklar ayrı: şube bilgileri (Şubeler'deki aynı uç, yalnız sahip), gün sonu (sahip + yönetici), WhatsApp ve
// "nasıl gelinir" (site-info), marka adı ve site adresi (şirket geneli, yalnız sahip). Kaydet yalnızca değişen parçaları
// gönderir. Yönetici şube bilgilerini ve şirket alanlarını göremez/değiştiremez; görür ama kilitli.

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

function Section({ title, description, children, className }: { title: string; description?: string; children: ReactNode; className?: string }) {
    return (
        <section className={cn(cardVariants({ padding: 'none' }), "gap-4 p-4 sm:p-5", className)}>
            <div>
                <CardTitle>{title}</CardTitle>
                {description && <CardDescription className="mt-0.5">{description}</CardDescription>}
            </div>
            <div className="grid gap-4">{children}</div>
        </section>
    );
}

export default function RestaurantInfoTab() {
    const isOwner = getSession()?.role === 'Owner';
    const singleBranch = isSingleBranchOwner(getSession()?.role, useMyBranches());
    const [loaded, setLoaded] = useState<Loaded | null>(null);
    const [draft, setDraft] = useState<Draft | null>(null);
    const [errors, setErrors] = useState<Partial<Record<keyof Draft, string>>>({});
    const [saving, setSaving] = useState(false);
    const qrRef = useRef<HTMLCanvasElement>(null);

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
        if (isOwner) {
            if (!d.brandName.trim()) e.brandName = 'Marka adı boş bırakılamaz.';
            if (!slugify(d.slug)) e.slug = 'Geçerli bir adres girin.';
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
        if (isOwner && draft.brandName !== before.brandName) {
            await run('Marka adı kaydedilemedi.', () => companyService.updateCompany({ name: draft.brandName.trim() }));
        }
        if (isOwner && loaded.companyId && slugify(draft.slug) !== before.slug) {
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

    if (!loaded || !draft) {
        return <QueryState state={load} errorTitle="Restoran bilgileri yüklenemedi" loading={<SettingsSkeleton />}>{null}</QueryState>;
    }

    const cleanSlug = slugify(draft.slug);
    const slugChanged = isOwner && cleanSlug !== loaded.draft.slug;
    const savedSlug = loaded.draft.slug;
    const staffUrl = savedSlug ? staffLoginUrl(savedSlug) : '';
    const lockBranch = !isOwner;

    const copyLink = async () => {
        try {
            await navigator.clipboard.writeText(staffUrl);
            toast.success('Bağlantı kopyalandı.');
        } catch {
            toast.error('Bağlantı kopyalanamadı.');
        }
    };

    return (
        <div className="grid gap-4">
            {load.error != null && <InlineError onRetry={() => void load.reload()} retrying={load.refreshing} />}
            {lockBranch && (
                <div className="flex items-center gap-2 rounded-xl border border-rb-amber/20 bg-rb-amber-bg px-4 py-3 text-body text-rb-amber">
                    <Lock className="size-4 shrink-0" aria-hidden="true" />
                    <span>Ad, adres ve telefonu restoran sahibi değiştirir. WhatsApp, tarif ve gün sonu saatini sen de değiştirebilirsin.</span>
                </div>
            )}

            <Section title="Temel bilgiler">
                <div className="grid gap-4 sm:grid-cols-2">
                    {isOwner && (
                        <Field label="Marka adı" hint={singleBranch ? 'Sitede ve müşteri ekranlarında görünen ad.' : 'Bütün şubeler için ortak.'} error={errors.brandName}>
                            <Input value={draft.brandName} onChange={e => set({ brandName: e.target.value })} />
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
            </Section>

            <Section title="Adres" description="Sitede, haritada ve kurye yol tarifinde bu adres kullanılır.">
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
            </Section>

            <section className={cn(cardVariants({ padding: 'none' }), "grid gap-5 p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_auto]")}>
                <div className="flex min-w-0 flex-col gap-3">
                    <div>
                        <CardTitle>Site adresi</CardTitle>
                        <CardDescription className="mt-0.5">
                            Müşterilerin siteye, personelin girişe geldiği adres.{!singleBranch && ' Bütün şubeler için ortak.'}
                        </CardDescription>
                    </div>
                    {isOwner ? (
                        <SlugField value={draft.slug} error={errors.slug} onChange={slug => set({ slug })} />
                    ) : (
                        <p className="text-body font-medium text-foreground">{savedSlug ? staffLoginHost(savedSlug) : '—'}</p>
                    )}
                    {slugChanged && cleanSlug && (
                        <div className="flex items-start gap-2 rounded-xl border border-rb-amber/30 bg-rb-amber-bg px-3 py-2.5 text-body text-foreground">
                            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-rb-amber" aria-hidden="true" />
                            <span>
                                Kaydedince adres <strong>{cleanSlug}.{ROOT_DOMAIN}</strong> olur. Eski adres
                                ({savedSlug}.{ROOT_DOMAIN}) çalışmaz; basılı QR'ları yeniden basman gerekir.
                            </span>
                        </div>
                    )}
                    {savedSlug && (
                        <a href={`https://${savedSlug}.${ROOT_DOMAIN}`} target="_blank" rel="noreferrer"
                            className="inline-flex w-fit items-center gap-1 rounded-sm text-body font-semibold text-rb-gold outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">
                            Siteyi aç <ExternalLink className="size-3.5" aria-hidden="true" />
                        </a>
                    )}
                </div>

                <div className="flex flex-col items-center gap-2 lg:w-56">
                    <span className="text-body font-semibold text-foreground">Personel giriş QR'ı</span>
                    {staffUrl ? (
                        // QR her temada beyaz zeminde kalır (okutulabilsin diye).
                        <div className="rounded-lg bg-white p-2.5">
                            <QRCodeCanvas ref={qrRef} value={staffUrl} size={136} />
                        </div>
                    ) : (
                        <div className="flex size-36 items-center justify-center rounded-lg border border-dashed border-border px-3 text-center text-xs text-muted-foreground">
                            Adres henüz belirlenmedi
                        </div>
                    )}
                    <p className="text-center text-xs text-muted-foreground">Çalışanlar bu QR'ı okutup giriş yapar.</p>
                    <div className="grid w-full grid-cols-2 gap-2">
                        <Button variant="secondary" size="lg" onClick={copyLink} disabled={!staffUrl} className="font-semibold">
                            Kopyala
                        </Button>
                        <Button variant="secondary" size="lg" onClick={() => downloadCanvasPng(qrRef.current, `${savedSlug || 'restoran'}-qr.png`)} disabled={!staffUrl}
                            className="font-semibold">
                            İndir
                        </Button>
                    </div>
                </div>
            </section>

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

// Site adresi: alan + sabit ".alanadi" eki tek kutuda. Field tek denetim beklediği için etiket/hata burada elle bağlı.
function SlugField({ value, error, onChange }: { value: string; error?: string; onChange: (value: string) => void }) {
    const id = "slug";
    return (
        <div className="flex flex-col gap-1.5">
            <label htmlFor={id} className="text-xs font-semibold tracking-widest uppercase text-muted-foreground">Adres</label>
            <div className={cn(
                "flex items-stretch overflow-hidden rounded-lg border border-input bg-field transition-[box-shadow,border-color] focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/30",
                error && "border-destructive ring-3 ring-destructive/20",
            )}>
                <input id={id} value={value} onChange={e => onChange(e.target.value)} placeholder="restoran-adiniz"
                    aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-hata` : undefined}
                    className="h-10 min-w-0 flex-1 bg-transparent px-3 text-base text-foreground outline-none placeholder:text-muted-foreground md:text-body" />
                <span className="flex items-center border-l border-border bg-muted px-3 text-body text-muted-foreground">.{ROOT_DOMAIN}</span>
            </div>
            {error && <p id={`${id}-hata`} role="alert" className="text-label text-rb-red">{error}</p>}
        </div>
    );
}

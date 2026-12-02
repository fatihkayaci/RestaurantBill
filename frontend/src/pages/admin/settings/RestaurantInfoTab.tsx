import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { QRCodeCanvas } from "qrcode.react";
import { toast } from "sonner";
import { AlertTriangle, ExternalLink, Lock } from "lucide-react";
import { getSession } from "@/lib/auth";
import { branchService } from "@/features/branches/api/branchService";
import { branchSiteInfoService, type BranchSiteInfo } from "@/features/branches/api/branchSiteInfoService";
import { companyService } from "@/features/companies/api/companyService";
import type { Branch } from "@/features/branches/types";
import { isSingleBranchOwner, useMyBranches } from "@/features/branches/useMyBranches";
import { downloadCanvasPng, staffLoginHost, staffLoginUrl } from "@/lib/loginAddress";
import { getApiErrorMessage } from "@/lib/apiError";
import { inputClass } from "@/lib/formStyles";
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

function Card({ title, description, children, className }: { title: string; description?: string; children: ReactNode; className?: string }) {
    return (
        <section className={cn("rounded-2xl border border-border bg-card p-4 sm:p-5", className)}>
            <h3 className="text-base font-semibold text-foreground">{title}</h3>
            {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
            <div className="mt-4 grid gap-4">{children}</div>
        </section>
    );
}

function Field({ id, label, hint, error, children }: { id: string; label: string; hint?: string; error?: string; children: ReactNode }) {
    return (
        <div className="flex min-w-0 flex-col gap-1.5">
            <label htmlFor={id} className="text-sm font-semibold text-foreground">{label}</label>
            {children}
            {error ? <span id={`${id}-hata`} className="text-xs text-destructive">{error}</span>
                : hint && <span className="text-xs text-muted-foreground">{hint}</span>}
        </div>
    );
}

export default function RestaurantInfoTab() {
    const isOwner = getSession()?.role === 'Owner';
    const singleBranch = isSingleBranchOwner(getSession()?.role, useMyBranches());
    const [loaded, setLoaded] = useState<Loaded | null>(null);
    const [draft, setDraft] = useState<Draft | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [errors, setErrors] = useState<Partial<Record<keyof Draft, string>>>({});
    const [saving, setSaving] = useState(false);
    const qrRef = useRef<HTMLCanvasElement>(null);

    const load = useCallback(async () => {
        try {
            const [branch, siteInfo, company] = await Promise.all([
                branchService.getMyBranch(),
                branchSiteInfoService.get(),
                isOwner ? companyService.getMyCompany() : Promise.resolve(null),
            ]);
            const next = toDraft(branch, siteInfo, company);
            setLoaded({ branch, siteInfo, companyId: company?.id ?? null, draft: next });
            setDraft(next);
            setErrors({});
            setLoadError(null);
        } catch (err) {
            setLoadError(getApiErrorMessage(err, 'Restoran bilgileri yüklenemedi.'));
        }
    }, [isOwner]);

    useEffect(() => { load(); }, [load]);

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
        if (failures.length === 0) await load();
    };

    if (loadError) {
        return (
            <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-rb-red/30 bg-rb-red-bg px-4 py-3">
                <p className="text-sm text-foreground">{loadError}</p>
                <button type="button" onClick={load} className="h-10 rounded-lg border border-border bg-card px-4 text-sm font-semibold">Tekrar dene</button>
            </div>
        );
    }
    if (!loaded || !draft) return <SettingsSkeleton />;

    const cleanSlug = slugify(draft.slug);
    const slugChanged = isOwner && cleanSlug !== loaded.draft.slug;
    const savedSlug = loaded.draft.slug;
    const staffUrl = savedSlug ? staffLoginUrl(savedSlug) : '';
    const lockBranch = !isOwner;
    const fieldInput = (key: keyof Draft, extra?: string) => cn(inputClass, errors[key] && 'border-destructive', lockBranch && BRANCH_KEYS.includes(key as typeof BRANCH_KEYS[number]) && 'opacity-70', extra);
    const describedBy = (key: keyof Draft) => (errors[key] ? `${key}-hata` : undefined);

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
            {lockBranch && (
                <div className="flex items-center gap-2 rounded-xl border border-rb-amber/20 bg-rb-amber-bg px-4 py-3 text-sm text-rb-amber">
                    <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Ad, adres ve telefonu restoran sahibi değiştirir. WhatsApp, tarif ve gün sonu saatini sen de değiştirebilirsin.</span>
                </div>
            )}

            <Card title="Temel bilgiler">
                <div className="grid gap-4 sm:grid-cols-2">
                    {isOwner && (
                        <Field id="brandName" label="Marka adı" hint={singleBranch ? 'Sitede ve müşteri ekranlarında görünen ad.' : 'Bütün şubeler için ortak.'} error={errors.brandName}>
                            <input id="brandName" value={draft.brandName} onChange={e => set({ brandName: e.target.value })}
                                aria-invalid={!!errors.brandName} aria-describedby={describedBy('brandName')} className={fieldInput('brandName')} />
                        </Field>
                    )}
                    <Field id="branchName" label="Şube adı" hint="Panelde ve şube seçicide görünen ad." error={errors.branchName}>
                        <input id="branchName" value={draft.branchName} disabled={lockBranch} onChange={e => set({ branchName: e.target.value })}
                            aria-invalid={!!errors.branchName} aria-describedby={describedBy('branchName')} className={fieldInput('branchName')} />
                    </Field>
                    <Field id="phone" label="Telefon" error={errors.phone}>
                        <input id="phone" type="tel" value={draft.phone} disabled={lockBranch} onChange={e => set({ phone: e.target.value })}
                            aria-invalid={!!errors.phone} aria-describedby={describedBy('phone')} className={fieldInput('phone')} />
                    </Field>
                    <Field id="whatsapp" label="WhatsApp" hint="Sitede WhatsApp düğmesi olur; IBAN ödemesinde dekont buraya gelir.">
                        <input id="whatsapp" type="tel" maxLength={LIMITS.whatsapp} value={draft.whatsapp} placeholder="0532 000 48 48"
                            onChange={e => set({ whatsapp: e.target.value })} className={fieldInput('whatsapp')} />
                    </Field>
                    <Field id="email" label="E-posta" error={errors.email}>
                        <input id="email" type="email" value={draft.email} disabled={lockBranch} onChange={e => set({ email: e.target.value })}
                            aria-invalid={!!errors.email} aria-describedby={describedBy('email')} className={fieldInput('email')} />
                    </Field>
                    <Field id="managerName" label="Yönetici">
                        <input id="managerName" value={draft.managerName} disabled={lockBranch} onChange={e => set({ managerName: e.target.value })}
                            className={fieldInput('managerName')} />
                    </Field>
                </div>
            </Card>

            <Card title="Adres" description="Sitede, haritada ve kurye yol tarifinde bu adres kullanılır.">
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field id="city" label="İl">
                        <input id="city" value={draft.city} disabled={lockBranch} onChange={e => set({ city: e.target.value })} className={fieldInput('city')} />
                    </Field>
                    <Field id="district" label="İlçe">
                        <input id="district" value={draft.district} disabled={lockBranch} onChange={e => set({ district: e.target.value })} className={fieldInput('district')} />
                    </Field>
                </div>
                <Field id="openAddress" label="Açık adres">
                    <input id="openAddress" value={draft.openAddress} disabled={lockBranch} onChange={e => set({ openAddress: e.target.value })}
                        placeholder="Mahalle, sokak, numara" className={fieldInput('openAddress')} />
                </Field>
                <Field id="directions" label="Nasıl gelinir (isteğe bağlı)" hint="Metro, otobüs, otopark: kısa bir tarif. Sitede adresin altında görünür.">
                    <textarea id="directions" rows={2} maxLength={LIMITS.directions} value={draft.directions} placeholder="Kağıthane metrosundan 5 dk yürüme."
                        onChange={e => set({ directions: e.target.value })} className={cn(inputClass, 'resize-y')} />
                </Field>
            </Card>

            <section className="grid gap-5 rounded-2xl border border-border bg-card p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_auto]">
                <div className="flex min-w-0 flex-col gap-3">
                    <div>
                        <h3 className="text-base font-semibold text-foreground">Site adresi</h3>
                        <p className="mt-0.5 text-sm text-muted-foreground">
                            Müşterilerin siteye, personelin girişe geldiği adres.{!singleBranch && ' Bütün şubeler için ortak.'}
                        </p>
                    </div>
                    {isOwner ? (
                        <Field id="slug" label="Adres" error={errors.slug}>
                            <div className={cn("flex items-stretch overflow-hidden rounded-lg border border-border bg-field focus-within:ring-1 focus-within:ring-ring", errors.slug && 'border-destructive')}>
                                <input id="slug" value={draft.slug} onChange={e => set({ slug: e.target.value })} placeholder="restoran-adiniz"
                                    aria-invalid={!!errors.slug} aria-describedby={describedBy('slug')}
                                    className="min-w-0 flex-1 bg-transparent px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none" />
                                <span className="flex items-center border-l border-border bg-muted px-3 text-sm text-muted-foreground">.{ROOT_DOMAIN}</span>
                            </div>
                        </Field>
                    ) : (
                        <p className="text-sm font-medium text-foreground">{savedSlug ? staffLoginHost(savedSlug) : '—'}</p>
                    )}
                    {slugChanged && cleanSlug && (
                        <div className="flex items-start gap-2 rounded-xl border border-rb-amber/30 bg-rb-amber-bg px-3 py-2.5 text-sm text-foreground">
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rb-amber" aria-hidden="true" />
                            <span>
                                Kaydedince adres <strong>{cleanSlug}.{ROOT_DOMAIN}</strong> olur. Eski adres
                                ({savedSlug}.{ROOT_DOMAIN}) çalışmaz; basılı QR'ları yeniden basman gerekir.
                            </span>
                        </div>
                    )}
                    {savedSlug && (
                        <a href={`https://${savedSlug}.${ROOT_DOMAIN}`} target="_blank" rel="noreferrer"
                            className="inline-flex w-fit items-center gap-1 text-sm font-semibold text-rb-amber hover:underline">
                            Siteyi aç <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                    )}
                </div>

                <div className="flex flex-col items-center gap-2 lg:w-56">
                    <span className="text-sm font-semibold text-foreground">Personel giriş QR'ı</span>
                    {staffUrl ? (
                        <div className="rounded-lg bg-white p-2.5">
                            <QRCodeCanvas ref={qrRef} value={staffUrl} size={136} />
                        </div>
                    ) : (
                        <div className="flex h-36 w-36 items-center justify-center rounded-lg border border-dashed border-border px-3 text-center text-xs text-muted-foreground">
                            Adres henüz belirlenmedi
                        </div>
                    )}
                    <p className="text-center text-xs text-muted-foreground">Çalışanlar bu QR'ı okutup giriş yapar.</p>
                    <div className="grid w-full grid-cols-2 gap-2">
                        <button type="button" onClick={copyLink} disabled={!staffUrl}
                            className="h-10 rounded-lg border border-border text-sm font-semibold text-foreground transition-colors hover:bg-muted disabled:opacity-50">
                            Kopyala
                        </button>
                        <button type="button" onClick={() => downloadCanvasPng(qrRef.current, `${savedSlug || 'restoran'}-qr.png`)} disabled={!staffUrl}
                            className="h-10 rounded-lg border border-border text-sm font-semibold text-foreground transition-colors hover:bg-muted disabled:opacity-50">
                            İndir
                        </button>
                    </div>
                </div>
            </section>

            <details className="group rounded-2xl border border-border bg-card p-4 sm:p-5">
                <summary className="cursor-pointer list-none text-base font-semibold text-foreground [&::-webkit-details-marker]:hidden">
                    <span className="mr-2 inline-block transition-transform group-open:rotate-90" aria-hidden="true">›</span>
                    Gelişmiş: KDV oranı, gün sonu saati, saat dilimi
                </summary>
                <div className="mt-4 grid gap-4 sm:grid-cols-3">
                    <Field id="taxRate" label="KDV oranı (%)" error={errors.taxRate}>
                        <input id="taxRate" type="number" inputMode="decimal" min={0} max={100} value={draft.taxRate} disabled={lockBranch}
                            onChange={e => set({ taxRate: e.target.value })} aria-invalid={!!errors.taxRate} aria-describedby={describedBy('taxRate')}
                            className={fieldInput('taxRate', 'tabular-nums')} />
                    </Field>
                    <Field id="dayEndTime" label="Gün sonu saati" hint="Açık kalan vardiyalar bu saatte kapanır.">
                        <select id="dayEndTime" value={draft.dayEndTime} onChange={e => set({ dayEndTime: e.target.value })} className={cn(inputClass, 'tabular-nums')}>
                            {timeOptions(30, draft.dayEndTime).map(t => <option key={t} value={t}>{t}</option>)}
                        </select>
                    </Field>
                    <Field id="timeZoneId" label="Saat dilimi">
                        <select id="timeZoneId" value={draft.timeZoneId} onChange={e => set({ timeZoneId: e.target.value })} className={inputClass}>
                            <option value="Europe/Istanbul">İstanbul (UTC+3)</option>
                            <option value="UTC">UTC</option>
                        </select>
                    </Field>
                </div>
            </details>

            <SettingsSaveBar dirty={dirty} saving={saving} onSave={save} onDiscard={() => { setDraft(loaded.draft); setErrors({}); }} />
        </div>
    );
}

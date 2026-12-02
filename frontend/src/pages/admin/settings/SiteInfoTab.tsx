import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { branchSiteInfoService, type BranchSiteInfo } from '@/features/branches/api/branchSiteInfoService';
import { getApiErrorMessage } from '@/lib/apiError';
import { inputClass } from '@/lib/formStyles';
import { Link } from 'react-router-dom';
import { WeeklyHoursEditor } from '../site/SiteSettingsEditors';
import { SettingsCard, SettingsSkeleton } from './SettingsFields';
import SettingsSaveBar from './SettingsSaveBar';
import { settingsPath, useSettingsDirty } from './settingsTabs';

// Ayarlar → Çalışma saatleri: restoran sitesinde ve QR menüde bu şubenin çalışma saatleri ve saat notu. WhatsApp ve
// "nasıl gelinir" aynı kayıttadır ama Restoranım bölümünde düzenlenir; burada yüklenen değerleriyle aynen geri gönderilir
// (bölümler aynı anda açık olmaz, her biri açılınca taze yükler). Kaydedince hemen yayında (taslak yok).

// Sınırlar backend (Branch / SiteContent) ile aynı.
const LIMITS = { hoursNote: 80 } as const;

function same(a: BranchSiteInfo, b: BranchSiteInfo): boolean {
    return JSON.stringify(a) === JSON.stringify(b);
}

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: ReactNode }) {
    return (
        <div className="flex flex-col gap-1.5">
            <label htmlFor={id} className="text-sm font-semibold text-foreground">{label}</label>
            {children}
            {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
        </div>
    );
}

export default function SiteInfoTab() {
    const [saved, setSaved] = useState<BranchSiteInfo | null>(null);
    const [draft, setDraft] = useState<BranchSiteInfo | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);

    const load = useCallback(() => {
        branchSiteInfoService.get()
            .then(info => { setSaved(info); setDraft(info); setLoadError(null); })
            .catch(err => setLoadError(getApiErrorMessage(err, 'Çalışma saatleri yüklenemedi.')));
    }, []);

    useEffect(() => { load(); }, [load]);

    const dirty = saved !== null && draft !== null && !same(saved, draft);
    useSettingsDirty('saatler', dirty);

    const set = (patch: Partial<BranchSiteInfo>) => setDraft(d => (d ? { ...d, ...patch } : d));

    const save = async () => {
        if (!draft) return;
        setSaving(true);
        try {
            const next = await branchSiteInfoService.update(draft);
            setSaved(next);
            setDraft(next);
            toast.success('Çalışma saatleri kaydedildi.');
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Kaydedilemedi.'));
        } finally {
            setSaving(false);
        }
    };

    if (loadError) {
        return (
            <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-rb-red/30 bg-rb-red-bg px-4 py-3">
                <p className="text-sm text-foreground">{loadError}</p>
                <button type="button" onClick={load} className="h-10 rounded-lg border border-border bg-card px-4 text-sm font-semibold">Tekrar dene</button>
            </div>
        );
    }
    if (!draft) return <SettingsSkeleton />;

    return (
        <div className="grid gap-4">
            <SettingsCard title="Restoran saatleri">
                <WeeklyHoursEditor opensAt={draft.opensAt} closesAt={draft.closesAt} week={draft.weeklyHours}
                    onSingle={(opensAt, closesAt) => set({ opensAt, closesAt })}
                    onWeek={weeklyHours => set({ weeklyHours })} />
                <Field id="saat-notu" label="Saat notu" hint="Sitede saatlerin altında küçük yazı.">
                    <input id="saat-notu" maxLength={LIMITS.hoursNote} value={draft.hoursNote} placeholder="Pazartesi kapalıyız."
                        onChange={e => set({ hoursNote: e.target.value })} className={inputClass} />
                </Field>
                <p className="text-xs text-muted-foreground">
                    Paket sipariş ve rezervasyon saatleri ayrıdır: <Link to={settingsPath('online', 'saatler')} className="font-semibold text-foreground underline underline-offset-2 hover:text-rb-gold">Paket sipariş</Link>
                    {' '}ve <Link to={settingsPath('rezervasyon')} className="font-semibold text-foreground underline underline-offset-2 hover:text-rb-gold">Rezervasyon</Link> bölümlerinde.
                </p>
            </SettingsCard>

            <SettingsSaveBar dirty={dirty} saving={saving} onSave={save} onDiscard={() => setDraft(saved)} />
        </div>
    );
}

import { useState } from 'react';
import { toast } from 'sonner';
import { branchSiteInfoService, type BranchSiteInfo } from '@/features/branches/api/branchSiteInfoService';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { QueryState } from '@/components/ui/query-state';
import { getApiErrorMessage } from '@/lib/apiError';
import { useLoader } from '@/lib/useLoader';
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

export default function SiteInfoTab() {
    const [saved, setSaved] = useState<BranchSiteInfo | null>(null);
    const [draft, setDraft] = useState<BranchSiteInfo | null>(null);
    const [saving, setSaving] = useState(false);

    const load = useLoader(async () => {
        const info = await branchSiteInfoService.get();
        setSaved(info);
        setDraft(info);
    });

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

    return (
        <QueryState state={load} errorTitle="Çalışma saatleri yüklenemedi" loading={<SettingsSkeleton />}>
            {() => draft && (
                <div className="grid gap-4">
                    <SettingsCard title="Restoran saatleri">
                        <WeeklyHoursEditor opensAt={draft.opensAt} closesAt={draft.closesAt} week={draft.weeklyHours}
                            onSingle={(opensAt, closesAt) => set({ opensAt, closesAt })}
                            onWeek={weeklyHours => set({ weeklyHours })} />
                        <Field label="Saat notu" hint="Sitede saatlerin altında küçük yazı.">
                            <Input maxLength={LIMITS.hoursNote} value={draft.hoursNote} placeholder="Pazartesi kapalıyız."
                                onChange={e => set({ hoursNote: e.target.value })} />
                        </Field>
                        <p className="text-label text-muted-foreground">
                            Paket sipariş ve rezervasyon saatleri ayrıdır: <Link to={settingsPath('online', 'saatler')} className="font-semibold text-foreground underline underline-offset-2 hover:text-rb-gold">Paket sipariş</Link>
                            {' '}ve <Link to={settingsPath('rezervasyon')} className="font-semibold text-foreground underline underline-offset-2 hover:text-rb-gold">Rezervasyon</Link> bölümlerinde.
                        </p>
                    </SettingsCard>

                    <SettingsSaveBar dirty={dirty} saving={saving} onSave={save} onDiscard={() => setDraft(saved)} />
                </div>
            )}
        </QueryState>
    );
}

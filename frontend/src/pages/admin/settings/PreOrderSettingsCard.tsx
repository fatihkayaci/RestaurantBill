import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { QueryState } from '@/components/ui/query-state';
import { Switch } from '@/components/ui/switch';
import { onlineOrderingSettingsService } from '@/features/delivery/api/deliveryService';
import { getApiErrorMessage } from '@/lib/apiError';
import { useLoader } from '@/lib/useLoader';
import { NumberField, SettingsCard, SettingsRow, SettingsSkeleton } from './SettingsFields';
import { useSettingsDirty } from './settingsTabs';

interface PreOrder { enabled: boolean; leadMinutes: number; }

// Ayarlar → Rezervasyon: ön sipariş. Değerler online sipariş ayar kaydında durur (sunucuda ayrı uç yok). Bu yüzden
// kaydederken kaydın sunucudaki son hâli alınır ve yalnızca ön sipariş alanları değiştirilir; Online sipariş sekmesi de
// kaydederken ön sipariş alanlarını sunucudan alır. İki form birbirinin değişikliğini ezmez.
export default function PreOrderSettingsCard() {
    const [saved, setSaved] = useState<PreOrder | null>(null);
    const [draft, setDraft] = useState<PreOrder | null>(null);
    const [leadError, setLeadError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);

    const load = useLoader(async () => {
        const s = await onlineOrderingSettingsService.getSettings();
        const value = { enabled: s.preOrderEnabled, leadMinutes: s.preOrderLeadMinutes };
        setSaved(value);
        setDraft(value);
    });

    const dirty = !!saved && !!draft && (saved.enabled !== draft.enabled || saved.leadMinutes !== draft.leadMinutes);
    useSettingsDirty('onsiparis', dirty);

    const save = async () => {
        if (!draft) return;
        const lead = draft.leadMinutes;
        if (!Number.isInteger(lead) || lead < 15 || lead > 1440) {
            setLeadError('Ön sipariş süresi 15–1440 dakika arasında olmalı.');
            return;
        }
        setLeadError(null);
        setSaving(true);
        try {
            const latest = await onlineOrderingSettingsService.getSettings();
            const result = await onlineOrderingSettingsService.saveSettings({
                enabled: latest.enabled,
                days: latest.days,
                lastOrderMinutesBeforeClose: latest.lastOrderMinutesBeforeClose,
                defaultEtaMinutes: latest.defaultEtaMinutes,
                autoRejectAfterMinutes: latest.autoRejectAfterMinutes,
                maxOpenOrdersPerPhone: latest.maxOpenOrdersPerPhone,
                maxOrdersPerPhonePerDay: latest.maxOrdersPerPhonePerDay,
                acceptCash: latest.acceptCash,
                acceptCard: latest.acceptCard,
                // IBAN sonradan kaldırıldıysa eski açık ayar kaydı engellemesin.
                acceptIban: latest.acceptIban && latest.hasIban,
                requirePhoneVerification: latest.requirePhoneVerification,
                pickupEnabled: latest.pickupEnabled,
                pickupEtaMinutes: latest.pickupEtaMinutes,
                preOrderEnabled: draft.enabled,
                preOrderLeadMinutes: lead,
            });
            const value = { enabled: result.preOrderEnabled, leadMinutes: result.preOrderLeadMinutes };
            setSaved(value);
            setDraft(value);
            toast.success('Ön sipariş ayarı kaydedildi.');
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Ön sipariş ayarı kaydedilemedi.'));
        } finally {
            setSaving(false);
        }
    };

    return (
        <QueryState state={load} errorTitle="Ön sipariş ayarı yüklenemedi" loading={<SettingsSkeleton />}>
            {() => draft && (
                <SettingsCard title="Rezervasyon ön siparişi">
                    <SettingsRow label="Ön sipariş" hint='Onaylı rezervasyonu olan müşteri, rezervasyon bağlantısından önceden sipariş verebilir. Sipariş misafir gelince ("Geldi") mutfağa gider.'>
                        <Switch checked={draft.enabled} onCheckedChange={enabled => setDraft({ ...draft, enabled })} aria-label="Ön sipariş"
                            label={<span className="w-12 text-label text-muted-foreground">{draft.enabled ? 'Açık' : 'Kapalı'}</span>} />
                    </SettingsRow>
                    <NumberField label="Rezervasyondan kaç dakika önce açılsın" hint="15–1440."
                        value={draft.leadMinutes} min={15} max={1440} disabled={!draft.enabled} error={leadError ?? undefined}
                        onChange={leadMinutes => { setDraft({ ...draft, leadMinutes }); setLeadError(null); }} />
                    <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-3">
                        {dirty && <span className="text-label text-muted-foreground">Kaydedilmemiş değişiklik var</span>}
                        <Button variant="secondary" onClick={() => { setDraft(saved); setLeadError(null); }} disabled={!dirty || saving}>Geri al</Button>
                        <Button variant="primary" onClick={save} disabled={!dirty} loading={saving}>
                            {saving ? 'Kaydediliyor…' : 'Kaydet'}
                        </Button>
                    </div>
                </SettingsCard>
            )}
        </QueryState>
    );
}

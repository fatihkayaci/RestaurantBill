import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { QueryState } from '@/components/ui/query-state';
import { reservationSettingsService } from '@/features/customerSite/api/reservationSettingsService';
import type { ReservationRules } from '@/features/customerSite/types';
import { useLoader } from '@/lib/useLoader';
import { SettingsSkeleton } from './SettingsFields';
import ReservationRulesForm from './ReservationRulesForm';
import PreOrderSettingsCard from './PreOrderSettingsCard';

// Ayarlar → Rezervasyon: rezervasyon kuralları ve ön sipariş. İkisi ayrı kayıtlardır, her biri kendi Kaydet'iyle.
export default function ReservationSettingsTab() {
    const [rules, setRules] = useState<ReservationRules | null>(null);
    // Kaydedince form yeni kuralla baştan kurulsun (taslak durumu sıfırlanır).
    const [formKey, setFormKey] = useState(0);

    const load = useLoader(async () => { setRules(await reservationSettingsService.get()); });

    return (
        <div className="grid gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-label text-muted-foreground">Sitedeki rezervasyon saatleri, kuralları ve ön sipariş.</p>
                <Button asChild variant="secondary" size="lg" className="px-3.5 font-semibold">
                    <Link to="/admin/reservations">Rezervasyonlar</Link>
                </Button>
            </div>

            <QueryState state={load} errorTitle="Rezervasyon ayarları yüklenemedi" loading={<SettingsSkeleton />}>
                {() => rules && (
                    <ReservationRulesForm
                        key={formKey}
                        rules={rules}
                        onSaved={saved => { setRules(saved); setFormKey(k => k + 1); }}
                    />
                )}
            </QueryState>

            <PreOrderSettingsCard />
        </div>
    );
}

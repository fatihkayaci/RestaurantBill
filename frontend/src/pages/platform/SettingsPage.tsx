import { PageHeader, Segmented } from '@/features/platform/components/PlatformUi';
import { useUrlParams } from '@/features/platform/lib/hooks';
import AccountTab from './settings/AccountTab';
import SessionsTab from './settings/SessionsTab';
import AdminsTab from './settings/AdminsTab';
import AuditTab from './settings/AuditTab';

type Tab = 'account' | 'sessions' | 'admins' | 'audit';
const TABS: { value: Tab; label: string }[] = [
    { value: 'account', label: 'Hesabım' },
    { value: 'sessions', label: 'Oturumlar' },
    { value: 'admins', label: 'Yöneticiler' },
    { value: 'audit', label: 'İşlem kaydı' },
];

export default function PlatformSettingsPage() {
    const { get, set } = useUrlParams();
    const tab = (TABS.some(t => t.value === get('tab')) ? get('tab') : 'account') as Tab;

    return (
        <div className="space-y-5">
            <PageHeader title="Ayarlar" />
            <div className="overflow-x-auto">
                {/* Sekme değişince sekmeye ait sayfa parametreleri sıfırlanır. */}
                <Segmented label="Ayar bölümleri" value={tab} options={TABS} onChange={v => set({ tab: v === 'account' ? null : v, page: null, size: null })} />
            </div>
            {tab === 'account' && <AccountTab />}
            {tab === 'sessions' && <SessionsTab />}
            {tab === 'admins' && <AdminsTab />}
            {tab === 'audit' && <AuditTab />}
        </div>
    );
}

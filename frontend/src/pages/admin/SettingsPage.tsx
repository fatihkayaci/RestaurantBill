import { useCallback, useEffect, useRef } from 'react';
import { Link, Navigate, useBlocker, useSearchParams, type BlockerFunction } from 'react-router-dom';
import { toast } from 'sonner';
import {
    AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { authService } from '@/features/auth/api/authService';
import { getSession, startSession } from '@/lib/auth';
import { isSingleBranchOwner, useMyBranches } from '@/features/branches/useMyBranches';
import { getApiErrorMessage } from '@/lib/apiError';
import { cn } from '@/lib/utils';
import IbanSettingsCard from './components/IbanSettingsCard';
import QrFeaturesCard from './components/QrFeaturesCard';
import RestaurantInfoTab from './settings/RestaurantInfoTab';
import OnlineOrderingSettingsTab from './settings/OnlineOrderingSettingsTab';
import ReservationSettingsTab from './settings/ReservationSettingsTab';
import SiteInfoTab from './settings/SiteInfoTab';
import { isSettingsTab, SETTINGS_TABS, SettingsDirtyContext, settingsPath, type SettingsTabKey } from './settings/settingsTabs';

// Şubenin tüm ayarları tek sayfada: solda ikonlu bölüm listesi (telefonda üstte yana kayan şerit), sağda seçili bölüm.
// Bölüm adreste (?sekme=…) tutulur; bağlantıyla doğrudan açılabilir. Her bölüm kendi Kaydet'iyle ayrı kaydeder. Sekmeden çıkınca içerik kapanır, bu yüzden kaydedilmemiş değişiklik
// varken sekme değiştirmek, uygulama içinde başka sayfaya gitmek (menü, bağlantı, geri tuşu) onay ister (useBlocker);
// sayfayı yenilemek/kapatmak tarayıcının kendi uyarısını açar. Aynı sekmenin alt bölümleri (?bolum=) engellenmez:
// form aynı kalır, Teslimat bölgeleri kendi onayını sorar.
export default function SettingsPage() {
    const [params, setParams] = useSearchParams();
    const sekmeParam = params.get('sekme');
    const tab: SettingsTabKey = isSettingsTab(sekmeParam) ? sekmeParam : 'restoran';

    const dirtyForms = useRef(new Set<string>());
    const reportDirty = useCallback((key: string, dirty: boolean) => {
        if (dirty) dirtyForms.current.add(key);
        else dirtyForms.current.delete(key);
    }, []);

    useEffect(() => {
        const onBeforeUnload = (e: BeforeUnloadEvent) => {
            if (dirtyForms.current.size > 0) e.preventDefault();
        };
        window.addEventListener('beforeunload', onBeforeUnload);
        return () => window.removeEventListener('beforeunload', onBeforeUnload);
    }, []);

    // Kirli form varken sayfa ya da ayar sekmesi değişiyorsa durdur; karar gidiş anında ref'ten okunur.
    const shouldBlock = useCallback<BlockerFunction>(({ currentLocation, nextLocation }) => {
        if (dirtyForms.current.size === 0) return false;
        if (currentLocation.pathname !== nextLocation.pathname) return true;
        const tabOf = (search: string) => {
            const value = new URLSearchParams(search).get('sekme');
            return isSettingsTab(value) ? value : 'restoran';
        };
        return tabOf(currentLocation.search) !== tabOf(nextLocation.search);
    }, []);
    const blocker = useBlocker(shouldBlock);

    const current = SETTINGS_TABS.find(t => t.key === tab) ?? SETTINGS_TABS[0];

    const changeTab = (value: string) => {
        if (value === tab || !isSettingsTab(value)) return;
        setParams({ sekme: value });
    };

    return (
        <SettingsDirtyContext.Provider value={reportDirty}>
            <div className="flex flex-col gap-5">
                <div>
                    <h1 className="text-2xl font-serif font-bold text-foreground">Ayarlar</h1>
                    <p className="mt-0.5 text-sm text-muted-foreground">Restoranınla ilgili her şey burada.</p>
                </div>

                <div className="grid items-start gap-5 lg:grid-cols-[17rem_minmax(0,1fr)]">
                    <div className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-4">
                        {/* Telefonda bölümler yana kayar; geniş ekranda alt alta, açıklamalarıyla. */}
                        <nav aria-label="Ayar bölümleri" className="-mx-6 overflow-x-auto px-6 [scrollbar-width:none] lg:mx-0 lg:overflow-visible lg:px-0 [&::-webkit-scrollbar]:hidden">
                            <ul className="flex gap-2 lg:flex-col lg:gap-1">
                                {SETTINGS_TABS.map(t => {
                                    const active = t.key === tab;
                                    const Icon = t.icon;
                                    return (
                                        <li key={t.key} className="flex-none">
                                            <button
                                                type="button"
                                                onClick={() => changeTab(t.key)}
                                                aria-current={active ? 'page' : undefined}
                                                className={cn(
                                                    'flex w-full items-center gap-3 rounded-xl border px-2.5 py-2 text-left transition-colors lg:py-2.5',
                                                    active ? 'border-rb-gold/40 bg-card shadow-sm' : 'border-border bg-card/60 hover:bg-card lg:border-transparent lg:bg-transparent',
                                                )}
                                            >
                                                <span className={cn(
                                                    'flex h-9 w-9 flex-none items-center justify-center rounded-lg transition-colors',
                                                    active ? 'bg-sidebar text-rb-gold' : 'bg-muted text-muted-foreground',
                                                )}>
                                                    <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                                                </span>
                                                <span className="flex min-w-0 flex-col pr-1">
                                                    <span className="whitespace-nowrap text-sm font-semibold text-foreground">{t.label}</span>
                                                    <span className="hidden text-xs leading-snug text-muted-foreground lg:block">{t.hint}</span>
                                                </span>
                                            </button>
                                        </li>
                                    );
                                })}
                            </ul>
                        </nav>
                        {getSession()?.role === 'Owner' && <div className="hidden px-2.5 lg:block"><DataDeletionHint /></div>}
                    </div>

                    <section aria-labelledby="ayar-baslik" className="flex min-w-0 flex-col gap-4">
                        <div className="flex items-center gap-3">
                            <span className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-sidebar text-rb-gold">
                                <current.icon className="h-5 w-5" aria-hidden="true" />
                            </span>
                            <div className="min-w-0">
                                <h2 id="ayar-baslik" className="text-lg font-semibold text-foreground">{current.label}</h2>
                                <p className="text-sm text-muted-foreground">{current.intro}</p>
                            </div>
                        </div>

                        {/* Yalnız seçili bölüm kurulur: her bölüm açılınca verisini taze yükler. */}
                        {tab === 'restoran' && <RestaurantInfoTab />}
                        {tab === 'saatler' && <SiteInfoTab />}
                        {tab === 'odeme' && <IbanSettingsCard />}
                        {tab === 'qr' && <QrFeaturesCard />}
                        {tab === 'online' && <OnlineOrderingSettingsTab />}
                        {tab === 'rezervasyon' && <ReservationSettingsTab />}

                        {getSession()?.role === 'Owner' && <div className="lg:hidden"><DataDeletionHint /></div>}
                    </section>
                </div>

                <AlertDialog open={blocker.state === 'blocked'} onOpenChange={open => { if (!open && blocker.state === 'blocked') blocker.reset(); }}>
                    <AlertDialogContent>
                        <AlertDialogHeader>
                            <AlertDialogTitle>Kaydedilmemiş değişiklikler</AlertDialogTitle>
                            <AlertDialogDescription>
                                Bu bölümde kaydedilmemiş değişiklikler var. Buradan çıkarsanız kaybolacak.
                            </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                            <AlertDialogCancel>Bölümde kal</AlertDialogCancel>
                            <Button variant="destructive" onClick={() => { if (blocker.state === 'blocked') blocker.proceed(); }}>
                                Değişiklikleri at
                            </Button>
                        </AlertDialogFooter>
                    </AlertDialogContent>
                </AlertDialog>
            </div>
        </SettingsDirtyContext.Provider>
    );
}

// Eski ayar adresleri (/admin/online-ordering?tab=…, /admin/restaurant) Ayarlar'daki sekmeye yönlenir.
export function LegacySettingsRedirect({ sekme }: { sekme: SettingsTabKey }) {
    const [params] = useSearchParams();
    return <Navigate to={settingsPath(sekme, params.get('tab') ?? undefined)} replace />;
}

// "Verileri sil" şirket geneli bir sayfadır (Tümü modu); şube ayarlarında yalnızca oraya giden kısa bir yol var.
// Tek şubeli sahipte "Tümü" yok: sayfa şube kapsamında doğrudan açılır.
function DataDeletionHint() {
    const singleBranch = isSingleBranchOwner(getSession()?.role, useMyBranches());
    const goToCompanyData = async () => {
        try {
            const token = await authService.switchBranch(null);
            startSession(token);
            window.location.assign('/owner/data');
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Tümü görünümüne geçilemedi.'));
        }
    };

    return (
        <p className="text-xs text-muted-foreground">
            Verileri silmek veya hesabı kapatmak için:{' '}
            {singleBranch ? (
                <Link to="/owner/data" className="font-medium text-foreground underline underline-offset-2 hover:text-rb-gold">
                    Şirket → Verileri sil
                </Link>
            ) : (
                <button type="button" onClick={goToCompanyData} className="font-medium text-foreground underline underline-offset-2 hover:text-rb-gold">
                    Tümü → Verileri sil
                </button>
            )}
        </p>
    );
}

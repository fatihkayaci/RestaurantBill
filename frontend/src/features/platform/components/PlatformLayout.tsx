import { useCallback, useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import { Activity, Bug, Gauge, House, Menu, PanelLeftClose, PanelLeftOpen, Settings, Store, X } from 'lucide-react';
import sophramLogo from '@/assets/sophram-logo-yazisiz.svg';
import HeaderThemeToggle from '@/components/layout/HeaderThemeToggle';
import HeaderLogoutButton from '@/components/layout/HeaderLogoutButton';
import { cn } from '@/lib/utils';
import { usePlatformAuth } from '../auth/platformAuthContext';
import { platformService } from '../api/platformService';
import { PLATFORM_LOGIN_PATH } from '../api/platformClient';
import { ERRORS_CHANGED_EVENT } from '../lib/hooks';

interface NavItem { to: string; icon: LucideIcon; label: string; end?: boolean; badge?: 'openErrors' }

const NAV: NavItem[] = [
    { to: '/platform', icon: House, label: 'Genel bakış', end: true },
    { to: '/platform/customers', icon: Store, label: 'Müşteriler' },
    { to: '/platform/errors', icon: Bug, label: 'Hatalar', badge: 'openErrors' },
    { to: '/platform/slow-requests', icon: Gauge, label: 'Yavaş istekler' },
    { to: '/platform/activity', icon: Activity, label: 'Hareketler' },
    { to: '/platform/settings', icon: Settings, label: 'Ayarlar' },
];

const focusRing = 'outline-none focus-visible:ring-2 focus-visible:ring-ring';

// Açık hata grubu sayısı: kenar menüsü rozeti. Dakikada bir ve hata çözülünce/yeniden açılınca yenilenir.
function useOpenErrorCount() {
    const [count, setCount] = useState(0);
    const load = useCallback(() => {
        platformService.getErrors({ status: 'open', page: 1, pageSize: 1 })
            .then(r => setCount(r.total))
            .catch(() => {});
    }, []);
    useEffect(() => {
        load();
        const id = setInterval(load, 60000);
        window.addEventListener(ERRORS_CHANGED_EVENT, load);
        return () => {
            clearInterval(id);
            window.removeEventListener(ERRORS_CHANGED_EVENT, load);
        };
    }, [load]);
    return count;
}

export default function PlatformLayout() {
    const { admin, signOut } = usePlatformAuth();
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const [collapsed, setCollapsed] = useState(false);
    const [mobileOpen, setMobileOpen] = useState(false);
    const openErrors = useOpenErrorCount();

    // Sayfa değişince mobil çekmece kapanır.
    const [seenPath, setSeenPath] = useState(pathname);
    if (seenPath !== pathname) {
        setSeenPath(pathname);
        setMobileOpen(false);
    }

    const handleLogout = async () => {
        await signOut();
        navigate(PLATFORM_LOGIN_PATH, { replace: true });
    };

    const initials = admin?.name.split(' ').map(n => n[0]).slice(0, 2).join('').toLocaleUpperCase('tr-TR') || 'Y';

    return (
        <div className="flex h-screen bg-background">
            {mobileOpen && (
                <div className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={() => setMobileOpen(false)} aria-hidden="true" />
            )}

            <aside
                className={cn(
                    'fixed inset-y-0 left-0 z-50 flex w-64 max-w-[85vw] flex-col bg-sidebar transition-all duration-300 ease-in-out motion-reduce:transition-none lg:relative',
                    collapsed ? 'lg:w-[72px]' : 'lg:w-64',
                    mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0',
                )}
            >
                <div className="relative flex h-16 shrink-0 items-center gap-2.5 px-4">
                    <img src={sophramLogo} alt="" className="h-9 w-auto shrink-0" />
                    <div className={cn('min-w-0 leading-tight', collapsed && 'lg:hidden')}>
                        <p className="font-serif text-lg font-bold text-sidebar-foreground">Sophram</p>
                        <p className="text-xs font-semibold uppercase tracking-wider text-rb-gold">Platform</p>
                    </div>
                    <button
                        type="button"
                        onClick={() => setMobileOpen(false)}
                        aria-label="Menüyü kapat"
                        className={cn('absolute right-2 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-md text-sidebar-foreground/60 hover:text-sidebar-foreground lg:hidden', focusRing)}
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                <nav aria-label="Platform menüsü" className="flex-1 space-y-0.5 overflow-y-auto px-3 py-2">
                    {NAV.map(({ to, icon: Icon, label, end, badge }) => {
                        const count = badge === 'openErrors' ? openErrors : 0;
                        return (
                            <NavLink
                                key={to}
                                to={to}
                                end={end}
                                title={collapsed ? label : undefined}
                                aria-label={count > 0 ? `${label}, ${count} açık` : undefined}
                                className={({ isActive }) => cn(
                                    'relative flex h-[42px] items-center gap-3 rounded-[10px] px-3 text-sm font-medium transition-colors',
                                    focusRing,
                                    collapsed && 'lg:justify-center lg:px-0',
                                    isActive ? 'bg-rb-gold font-semibold text-rb-gold-foreground' : 'text-[#E8E1D6] hover:bg-white/5 hover:text-white',
                                )}
                            >
                                {({ isActive }) => (
                                    <>
                                        <Icon aria-hidden="true" className="h-[18px] w-[18px] shrink-0" />
                                        <span className={cn('truncate', collapsed && 'lg:hidden')}>{label}</span>
                                        {count > 0 && (
                                            <span
                                                aria-hidden="true"
                                                className={cn(
                                                    'ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-bold tabular-nums',
                                                    isActive ? 'bg-rb-gold-foreground text-rb-gold' : 'bg-rb-red text-rb-red-foreground',
                                                    collapsed && 'lg:absolute lg:right-1 lg:top-0.5 lg:ml-0',
                                                )}
                                            >
                                                {count > 99 ? '99+' : count}
                                            </span>
                                        )}
                                    </>
                                )}
                            </NavLink>
                        );
                    })}
                </nav>

                <div className="hidden border-t border-[#3A322B] px-3 py-2.5 lg:block">
                    <button
                        type="button"
                        onClick={() => setCollapsed(v => !v)}
                        aria-label={collapsed ? 'Menüyü genişlet' : 'Menüyü daralt'}
                        title={collapsed ? 'Menüyü genişlet' : undefined}
                        className={cn(
                            'flex h-10 w-full items-center gap-3 rounded-[10px] px-3 text-[13px] text-[#9A8F80] transition-colors hover:bg-white/5 hover:text-sidebar-foreground',
                            focusRing,
                            collapsed && 'justify-center px-0',
                        )}
                    >
                        {collapsed ? <PanelLeftOpen className="h-4 w-4" aria-hidden="true" /> : <PanelLeftClose className="h-4 w-4" aria-hidden="true" />}
                        {!collapsed && <span>Menüyü daralt</span>}
                    </button>
                </div>
            </aside>

            <div className="flex min-w-0 flex-1 flex-col">
                <header className="flex h-14 shrink-0 items-center gap-2 border-b border-white/10 bg-sidebar px-3 sm:px-5 md:h-16">
                    <button
                        type="button"
                        onClick={() => setMobileOpen(true)}
                        aria-label="Menüyü aç"
                        aria-expanded={mobileOpen}
                        className={cn('-ml-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-sidebar-foreground/70 hover:text-sidebar-foreground lg:hidden', focusRing)}
                    >
                        <Menu className="h-5 w-5" />
                    </button>
                    <p className="truncate text-sm font-semibold text-sidebar-foreground/80 lg:hidden">Sophram Platform</p>

                    <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
                        <HeaderThemeToggle />
                        <div className="hidden h-6 w-px bg-white/10 sm:block" />
                        <div className="flex items-center gap-2.5" title={admin?.email}>
                            <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-rb-gold text-sm font-bold text-rb-gold-foreground">
                                {initials}
                            </span>
                            <div className="hidden min-w-0 max-w-48 leading-tight md:block">
                                <p className="truncate text-sm font-medium text-sidebar-foreground">{admin?.name}</p>
                                <p className="truncate text-xs text-sidebar-foreground/60">Platform yöneticisi</p>
                            </div>
                        </div>
                        <HeaderLogoutButton onClick={handleLogout} />
                    </div>
                </header>

                <main className="flex-1 overflow-auto px-4 pb-16 pt-4 sm:px-6 sm:pt-6 lg:pb-8">
                    <div className="mx-auto max-w-[1400px]">
                        <Outlet />
                    </div>
                </main>
            </div>
        </div>
    );
}

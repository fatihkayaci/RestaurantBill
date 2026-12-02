import { useCallback, useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { LogOut, Menu, Moon, PanelLeftClose, PanelLeftOpen, Sun, X } from 'lucide-react';
import { useTheme } from 'next-themes';
import sophramLogo from '@/assets/sophram-logo-yazisiz.svg';
import LogoutConfirmDialog from '@/components/layout/LogoutConfirmDialog';
import { cn } from '@/lib/utils';
import { usePlatformAuth } from '../auth/platformAuthContext';
import { platformService } from '../api/platformService';
import { PLATFORM_LOGIN_PATH } from '../api/platformClient';
import { ERRORS_CHANGED_EVENT } from '../lib/hooks';
import { SECTIONS, sectionFor } from '../lib/sections';

const focusRing = 'outline-none focus-visible:ring-2 focus-visible:ring-ring';
// Koyu kenar menüsünde odak halkası açık renkte görünsün.
const railFocus = 'outline-none focus-visible:ring-2 focus-visible:ring-[var(--pf-indigo-rail)]';
// Üst çubuktaki küçük düğmeler (tema, çıkış): aynı yükseklik ve çerçeve.
const barButton = cn(
    'inline-flex h-9 items-center gap-2 rounded-md border border-border bg-card px-2.5 text-[13px] font-medium text-foreground shadow-[var(--pf-shadow)] transition-colors hover:bg-muted',
    focusRing,
);

// Restoran ekranlarındaki tema anahtarı koyu üst çubuğa göre çizilmiş; panelin açık üst çubuğu için kendi düğmesi.
function ThemeToggle() {
    const { resolvedTheme, setTheme } = useTheme();
    const isDark = resolvedTheme === 'dark';
    return (
        <button
            type="button"
            role="switch"
            aria-checked={isDark}
            aria-label="Koyu tema"
            onClick={() => setTheme(isDark ? 'light' : 'dark')}
            className={cn(barButton, 'w-9 justify-center px-0 sm:w-auto sm:px-2.5')}
        >
            {isDark ? <Moon className="h-4 w-4 text-muted-foreground" aria-hidden="true" /> : <Sun className="h-4 w-4 text-muted-foreground" aria-hidden="true" />}
            <span className="hidden sm:inline">{isDark ? 'Koyu Tema' : 'Açık Tema'}</span>
        </button>
    );
}

function LogoutButton({ onConfirm }: { onConfirm: () => void }) {
    const [open, setOpen] = useState(false);
    return (
        <>
            <button type="button" onClick={() => setOpen(true)} title="Çıkış Yap" className={cn(barButton, 'w-9 justify-center px-0 sm:w-auto sm:px-2.5')}>
                <LogOut className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                <span className="hidden sm:inline">Çıkış</span>
                <span className="sr-only sm:hidden">Çıkış</span>
            </button>
            <LogoutConfirmDialog open={open} onOpenChange={setOpen} onConfirm={onConfirm} />
        </>
    );
}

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

    const section = sectionFor(pathname);
    const initials = admin?.name.split(' ').map(n => n[0]).slice(0, 2).join('').toLocaleUpperCase('tr-TR') || 'Y';

    return (
        <div data-pf-section={section.key} className="flex h-screen bg-background text-foreground">
            {mobileOpen && (
                <div className="fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={() => setMobileOpen(false)} aria-hidden="true" />
            )}

            <aside
                className={cn(
                    'pf-rail fixed inset-y-0 left-0 z-50 flex w-64 max-w-[85vw] flex-col bg-[var(--pf-rail)] text-[var(--pf-rail-fg)] transition-[width,transform] duration-200 ease-out motion-reduce:transition-none lg:relative',
                    collapsed ? 'lg:w-[64px]' : 'lg:w-60',
                    mobileOpen ? 'translate-x-0 shadow-xl' : '-translate-x-full lg:translate-x-0',
                )}
            >
                <div className={cn('relative flex h-16 shrink-0 items-center gap-2.5 border-b border-[var(--pf-rail-border)] px-4', collapsed && 'lg:justify-center lg:px-0')}>
                    <img src={sophramLogo} alt="" className="h-8 w-auto shrink-0" />
                    <div className={cn('min-w-0 leading-none', collapsed && 'lg:hidden')}>
                        <p className="font-serif text-lg font-bold text-white">Sophram</p>
                        <p className="mt-1 inline-flex rounded bg-[var(--pf-rail-hover)] px-1.5 py-0.5 text-xs font-semibold text-[var(--pf-indigo-rail)]">Platform</p>
                    </div>
                    <button
                        type="button"
                        onClick={() => setMobileOpen(false)}
                        aria-label="Menüyü kapat"
                        className={cn('absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-md text-[var(--pf-rail-muted)] hover:bg-[var(--pf-rail-hover)] hover:text-white lg:hidden', railFocus)}
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                <nav aria-label="Platform menüsü" className="flex-1 space-y-1 overflow-y-auto px-2.5 pb-3 pt-3">
                    {SECTIONS.map(({ key, to, icon: Icon, label, end, badge }) => {
                        const count = badge === 'openErrors' ? openErrors : 0;
                        return (
                            <NavLink
                                key={to}
                                to={to}
                                data-pf-section={key}
                                end={end}
                                title={collapsed ? label : undefined}
                                aria-label={count > 0 ? `${label}, ${count} açık` : undefined}
                                className={({ isActive }) => cn(
                                    'relative flex h-10 items-center gap-3 rounded-md px-2.5 text-sm transition-colors',
                                    railFocus,
                                    collapsed && 'lg:justify-center lg:px-0',
                                    isActive
                                        ? 'bg-[color-mix(in_srgb,var(--pf-tone-rail)_16%,transparent)] font-semibold text-white'
                                        : 'font-medium text-[var(--pf-rail-muted)] hover:bg-[var(--pf-rail-hover)] hover:text-white',
                                )}
                            >
                                {({ isActive }) => (
                                    <>
                                        {isActive && <span aria-hidden="true" className="absolute inset-y-2 -left-2.5 w-1 rounded-r-full bg-[var(--pf-tone-rail)]" />}
                                        <Icon aria-hidden="true" className={cn('h-[18px] w-[18px] shrink-0 text-[var(--pf-tone-rail)] transition-opacity', !isActive && 'opacity-80')} />
                                        <span className={cn('truncate', collapsed && 'lg:hidden')}>{label}</span>
                                        {count > 0 && (
                                            <span
                                                aria-hidden="true"
                                                className={cn(
                                                    'ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#E11D48] px-1.5 text-xs font-semibold tabular-nums text-white',
                                                    collapsed && 'lg:absolute lg:right-1 lg:top-0 lg:ml-0',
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

                <div className="hidden border-t border-[var(--pf-rail-border)] px-2.5 py-2 lg:block">
                    <button
                        type="button"
                        onClick={() => setCollapsed(v => !v)}
                        aria-label={collapsed ? 'Menüyü genişlet' : 'Menüyü daralt'}
                        title={collapsed ? 'Menüyü genişlet' : undefined}
                        className={cn(
                            'flex h-9 w-full items-center gap-3 rounded-md px-2.5 text-[13px] font-medium text-[var(--pf-rail-muted)] transition-colors hover:bg-[var(--pf-rail-hover)] hover:text-white',
                            railFocus,
                            collapsed && 'justify-center px-0',
                        )}
                    >
                        {collapsed ? <PanelLeftOpen className="h-4 w-4" aria-hidden="true" /> : <PanelLeftClose className="h-4 w-4" aria-hidden="true" />}
                        {!collapsed && <span>Menüyü daralt</span>}
                    </button>
                </div>
            </aside>

            <div className="flex min-w-0 flex-1 flex-col">
                <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border bg-card px-3 sm:px-6">
                    <button
                        type="button"
                        onClick={() => setMobileOpen(true)}
                        aria-label="Menüyü aç"
                        aria-expanded={mobileOpen}
                        className={cn('-ml-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-foreground hover:bg-muted lg:hidden', focusRing)}
                    >
                        <Menu className="h-5 w-5" />
                    </button>
                    <div className="flex min-w-0 items-center gap-2 lg:hidden">
                        <img src={sophramLogo} alt="" className="h-6 w-auto shrink-0" />
                        <p className="truncate font-serif text-base font-bold text-foreground">Sophram</p>
                    </div>

                    <div className="ml-auto flex shrink-0 items-center gap-2">
                        <ThemeToggle />
                        <div className="mx-1 hidden h-6 w-px bg-border sm:block" />
                        <div className="flex items-center gap-2.5" title={admin?.email}>
                            <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#4F46E5] to-[#7C3AED] text-xs font-semibold text-white">
                                {initials}
                            </span>
                            <div className="hidden min-w-0 max-w-48 leading-tight md:block">
                                <p className="truncate text-[13px] font-semibold text-foreground">{admin?.name}</p>
                                <p className="truncate text-xs text-muted-foreground">Platform yöneticisi</p>
                            </div>
                        </div>
                        <LogoutButton onConfirm={handleLogout} />
                    </div>
                </header>

                <main className="flex-1 overflow-auto px-4 pb-16 pt-5 sm:px-6 sm:pt-7 lg:px-8 lg:pb-10">
                    <div className="mx-auto max-w-[1320px]">
                        <Outlet />
                    </div>
                </main>
            </div>
        </div>
    );
}

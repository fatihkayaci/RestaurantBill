import { Outlet, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useEffect, useRef, useState, type FocusEvent, type MouseEvent } from 'react';
import type { LucideIcon } from 'lucide-react';
import { LayoutGrid, Menu, X, PanelLeftClose, PanelLeftOpen, ChevronDown } from 'lucide-react';
import { RbBank, RbBarChart, RbBriefcase, RbCalendarCheck, RbCashRegister, RbClock, RbCourier, RbGlobe, RbHistory, RbHome, RbMessage, RbPalette, RbReceipt, RbSettings, RbTable, RbTrash, RbUserCog, RbUsers, RbUtensils } from '@/components/icons';
import { authService } from '@/features/auth/api/authService';
import { userService } from '@/features/users/api/userService';
import { isSingleBranchOwner, useMyBranches } from '@/features/branches/useMyBranches';
import type { User } from '@/features/users/types';
import { getSession, startSession } from '@/lib/auth';
import { cn } from '@/lib/utils';
import sophramLogo from '@/assets/sophram-logo-yazisiz.svg';
import BranchSwitcher from './BranchSwitcher';
import QuickAccessPanel from './QuickAccessPanel';
import OverdueAlerts from './OverdueAlerts';
import BillRequestAlerts from './BillRequestAlerts';
import WaiterCallAlerts from './WaiterCallAlerts';
import OrderRequestAlerts from './OrderRequestAlerts';
import CustomerActivityAlerts from './CustomerActivityAlerts';
import HeaderSoundMenu from './HeaderSoundMenu';
import OnlineOrderAlerts from './OnlineOrderAlerts';
import { useNewOnlineOrderCounts } from '@/features/delivery/onlineOrdersHub';
import HeaderThemeToggle from './HeaderThemeToggle';
import HeaderLogoutButton from './HeaderLogoutButton';
import HeaderUserMenu from './HeaderUserMenu';
import { useUnreadContactMessages } from './useUnreadContactMessages';
import { useSiteHasDraft } from '@/features/customerSite/siteDraftStatus';
import { useIsDesktop, useSidebarGroups } from './useSidebarGroups';
import { Button } from '@/components/ui/button';
import { onDarkFocus } from './darkBar';

// badge: menü öğesinin yanında sayaç gösterilecekse hangi sayaç (okunmamış mesaj ya da onay bekleyen paket sipariş); dot: uyarı (amber) noktası (sitede yayınlanmamış taslak).
interface NavItem { to: string; icon: LucideIcon; label: string; badge?: 'unreadContactMessages' | 'newOnlineOrders'; dot?: 'siteDraft'; }
// Başlığı açılır/kapanır bir düğme olan bölüm (akordeon).
interface NavSection { key: string; label: string; icon: LucideIcon; items: NavItem[]; }

// Şube modu: Admin ve (bir şube seçmiş) Owner aynı menüyü görür.
// Profil listede yok: kenar çubuğunun altındaki kullanıcı satırında ve üst bardaki kullanıcı düğmesinde duruyor.
// En sık açılan iki ekran (Masalar, Online siparişler) grupsuz, Genel Bakış'ın hemen altında. Set menüler
// "Yemeklerimiz"in sekmesi olduğu için Menü grubu tek öğeye indi; o da üst düzey bağlantı.
const branchTop: NavItem[] = [
    { to: '/admin/overview', icon: RbHome, label: 'Genel Bakış' },
    { to: '/admin/tables', icon: RbTable, label: 'Masalar' },
    { to: '/admin/online-orders', icon: RbCourier, label: 'Paket siparişler', badge: 'newOnlineOrders' },
    { to: '/admin/menu', icon: RbUtensils, label: 'Yemeklerimiz' },
];

const branchSections: NavSection[] = [
    { key: 'operasyon', label: 'Operasyon', icon: LayoutGrid, items: [
        { to: '/admin/reservations', icon: RbCalendarCheck, label: 'Rezervasyonlar' },
        { to: '/admin/cash-registers', icon: RbCashRegister, label: 'Kasalar' },
        { to: '/admin/shifts', icon: RbClock, label: 'Vardiyalar' },
        // Şube modunda yalnız bu şubenin mesajları; bütün şubeler sahibin "Tümü" menüsünde.
        { to: '/admin/contact-messages', icon: RbMessage, label: 'Şikayet ve Öneriler', badge: 'unreadContactMessages' },
    ] },
    { key: 'yonetim', label: 'Yönetim', icon: RbBriefcase, items: [
        { to: '/admin/staff', icon: RbUsers, label: 'Çalışanlar' },
        { to: '/admin/reports', icon: RbBarChart, label: 'Raporlar' },
        // Kira, maaş, fatura gibi giderler ve satış dışı gelirler; satış geliri ödemelerden.
        { to: '/admin/finance', icon: RbReceipt, label: 'Gelir & Gider' },
        { to: '/admin/settings', icon: RbSettings, label: 'Ayarlar' },
    ] },
];

// Tek şubeli sahip: "Tümü" ayrımı yok; şube menüsüne şirket sayfaları eklenir (tek birleşik menü, şube kapsamında).
// Şirket Genel Bakış yerine şubenin Genel Bakış'ı, Finansal Rapor yerine Raporlar (tek şubede aynı veri),
// Şikayet ve Öneriler bir kez (şubenin mesajları = bütün mesajlar). Şube eklemek için şube seçicideki "Şubeleri yönet".
const singleBranchSections: NavSection[] = [
    ...branchSections.map(section => (section.key === 'yonetim'
        ? { ...section, items: [
            { to: '/admin/staff', icon: RbUsers, label: 'Çalışanlar' },
            { to: '/admin/admins', icon: RbUserCog, label: 'Yöneticiler' },
            { to: '/admin/reports', icon: RbBarChart, label: 'Raporlar' },
            { to: '/admin/finance', icon: RbReceipt, label: 'Gelir & Gider' },
            { to: '/admin/settings', icon: RbSettings, label: 'Ayarlar' },
        ] }
        : section)),
    { key: 'sirket', label: 'Şirket', icon: RbBank, items: [
        { to: '/owner/site', icon: RbGlobe, label: 'Restoran sitesi', dot: 'siteDraft' },
        { to: '/admin/branding', icon: RbPalette, label: 'Marka Ayarları' },
        { to: '/admin/audit-log', icon: RbHistory, label: 'Denetim Kaydı' },
        { to: '/owner/data', icon: RbTrash, label: 'Verileri sil' },
    ] },
];

// "Tümü" modu: yalnızca şirket geneli sayfalar, bölümsüz düz liste; şubeye ait ekranlar saklanır.
const companyTop: NavItem[] = [
    { to: '/owner/overview', icon: RbHome, label: 'Şirket Genel Bakış' },
    { to: '/owner/admins', icon: RbUserCog, label: 'Yöneticiler' },
    { to: '/owner/branding', icon: RbPalette, label: 'Marka Ayarları' },
    { to: '/owner/reports', icon: RbBarChart, label: 'Finansal Rapor' },
    { to: '/owner/audit-log', icon: RbHistory, label: 'Denetim Kaydı' },
    // Restoran sitesi şirket genelidir (tek site); mesajlar bütün şubelerden.
    { to: '/owner/site', icon: RbGlobe, label: 'Restoran sitesi', dot: 'siteDraft' },
    { to: '/owner/contact-messages', icon: RbMessage, label: 'Şikayet ve Öneriler', badge: 'unreadContactMessages' },
    { to: '/owner/data', icon: RbTrash, label: 'Verileri sil' },
];

// Koyu kenar çubuğunda odak halkası altın (ortak ring-ring açık zemine göre; burada okunmuyor).
const focusRing = onDarkFocus;
// Kenar çubuğunda etkin sayfa: hafif açık zemin + altın ikon/çizgi. Altın dolgu ana eylem rengidir (DESIGN.md §1);
// her sayfada menüde altın dolu bir satır, sayfanın kendi ana düğmesiyle yarışıyordu.
const activeNav = 'bg-white/10 font-semibold text-sidebar-foreground';
const idleNav = 'text-sidebar-foreground/85 hover:bg-white/5 hover:text-sidebar-foreground';

export default function AppShell() {
    const navigate = useNavigate();
    const { pathname } = useLocation();

    const session = getSession();
    const isOwner = session?.role === 'Owner';
    const companyMode = session?.isCompanyScope ?? false;

    const [currentUser, setCurrentUser] = useState<User | null>(null);
    const branchList = useMyBranches();
    const branches = branchList ?? [];
    // Tek şubeli sahip: "Tümü" yok, birleşik menü (singleBranchSections).
    const singleBranch = isSingleBranchOwner(session?.role, branchList);
    const [collapsed, setCollapsed] = useState(false);
    const [mobileOpen, setMobileOpen] = useState(false);
    const [hoverTip, setHoverTip] = useState<{ label: string; top: number } | null>(null);
    const asideRef = useRef<HTMLElement>(null);
    // Sayaç her iki modda da: şube modunda o şubenin, "Tümü" modunda bütün şubelerin okunmamış mesajları.
    const unreadContactMessages = useUnreadContactMessages(true);
    // Onay bekleyen paket siparişler: üst çubuktaki "Paket" rozetiyle aynı sayaç (OnlineOrderAlerts doldurur).
    const { newCount: newOnlineOrders } = useNewOnlineOrderCounts();
    const badgeCount = (badge: NavItem['badge']) =>
        badge === 'unreadContactMessages' ? unreadContactMessages : badge === 'newOnlineOrders' && !companyMode ? newOnlineOrders : 0;
    const siteHasDraft = useSiteHasDraft(isOwner && (companyMode || singleBranch));
    const hasDot = (dot: NavItem['dot']) => dot === 'siteDraft' && siteHasDraft;
    const draftDot = <span role="img" aria-label="Yayınlanmamış değişiklik var" title="Yayınlanmamış değişiklik var" className="ml-auto h-2 w-2 shrink-0 rounded-full bg-rb-amber" />;

    useEffect(() => {
        userService.getCurrentUser().then(setCurrentUser).catch(() => {});
    }, []);

    // Tek şubeli sahip "Tümü" modunda kalmaz (ör. ikinci şubeyi sildi): o şubeye geçilir. Aynı adres yeniden açılır;
    // /owner sayfaları gerekirse şube panelindeki karşılığına yönlenir (OwnerCompanyRoute).
    const autoSwitching = useRef(false);
    const singleBranchId = singleBranch ? branches[0].id : null;
    useEffect(() => {
        if (!companyMode || !singleBranchId || autoSwitching.current) return;
        autoSwitching.current = true;
        authService.switchBranch(singleBranchId)
            .then(token => {
                startSession(token);
                // Token kapsamı değişti: SignalR bağlantıları ve sayfa cache'leri yeni şube için sıfırdan kurulsun.
                window.location.assign(`${window.location.pathname}${window.location.search}`);
            })
            .catch(() => { autoSwitching.current = false; });
    }, [companyMode, singleBranchId]);

    const handleLogout = () => {
        authService.logout();
        navigate('/login');
    };

    const topItems = companyMode ? companyTop : branchTop;
    // Çok şubede şirket sayfaları (Yöneticiler, Marka Ayarları, Denetim Kaydı) yalnız "Tümü" modunda: şubeye ait değiller.
    // Tek şubede şube menüsüyle birleşir.
    const sections: NavSection[] = companyMode ? [] : (singleBranch ? singleBranchSections : branchSections);

    // Aktif rotayı içeren bölüm: kullanıcı kapalı bir bölüme girince açılır.
    const isActivePath = (to: string) => pathname === to || pathname.startsWith(`${to}/`);
    const activeSectionKey = sections.find(s => s.items.some(i => isActivePath(i.to)))?.key;
    const { isOpen: isSectionOpen, toggle: toggleSection } = useSidebarGroups(session?.userId ?? null, activeSectionKey);
    const isDesktop = useIsDesktop();
    // Daraltılmış ikon modu yalnızca masaüstünde; mobil çekmece her zaman tam düzen.
    const iconOnly = collapsed && isDesktop;

    // Mobil çekmece: açılınca odak kapat düğmesine, Escape kapatır ve odağı menü düğmesine geri verir.
    const menuButtonRef = useRef<HTMLButtonElement>(null);
    const drawerCloseRef = useRef<HTMLButtonElement>(null);
    const drawerHidden = !isDesktop && !mobileOpen;
    const closeMobileMenu = () => {
        setMobileOpen(false);
        menuButtonRef.current?.focus();
    };
    useEffect(() => {
        if (!mobileOpen || isDesktop) return;
        drawerCloseRef.current?.focus();
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key !== 'Escape' || e.defaultPrevented) return;
            setMobileOpen(false);
            menuButtonRef.current?.focus();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [mobileOpen, isDesktop]);

    const showTip = (label: string) => (e: MouseEvent<HTMLElement> | FocusEvent<HTMLElement>) => {
        if (!iconOnly || !asideRef.current) return;
        const asideTop = asideRef.current.getBoundingClientRect().top;
        const rect = e.currentTarget.getBoundingClientRect();
        setHoverTip({ label, top: rect.top - asideTop + rect.height / 2 });
    };
    const tipHandlers = (label: string) => ({
        onMouseEnter: showTip(label),
        onMouseLeave: () => setHoverTip(null),
        onFocus: showTip(label),
        onBlur: () => setHoverTip(null),
    });

    const roleLabel = isOwner ? 'Sahip' : 'Yönetici';
    const initials = currentUser?.fullName
        ?.split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase() ?? (isOwner ? 'O' : 'A');
    const displayName = currentUser?.fullName ?? roleLabel;
    const avatarColors = isOwner ? 'bg-rb-gold text-rb-gold-foreground' : 'bg-rb-amber text-rb-amber-foreground';

    const countBadge = (count: number) => (
        <span
            aria-label={`${count} yeni`}
            className="ml-auto inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-rb-gold px-1.5 text-xs font-bold tabular-nums text-rb-gold-foreground"
        >
            {count > 99 ? '99+' : count}
        </span>
    );
    const unreadDot = <span aria-hidden="true" className="absolute right-2 top-1.5 h-2 w-2 rounded-full bg-rb-gold" />;

    // Daraltılmış modda tek öğe: ortalı ikon, tooltip, okunmamışsa nokta.
    const renderIconItem = ({ to, icon: Icon, label, badge, dot }: NavItem) => {
        const count = badgeCount(badge);
        return (
            <NavLink
                key={to}
                to={to}
                aria-label={count > 0 ? `${label}, ${count} yeni` : label}
                {...tipHandlers(label)}
                className={({ isActive }) => cn(
                    'group relative flex h-10 items-center justify-center rounded-lg transition-colors',
                    focusRing,
                    isActive ? 'bg-white/10 text-rb-gold' : 'text-sidebar-foreground/60 hover:bg-white/5 hover:text-sidebar-foreground'
                )}
            >
                <Icon aria-hidden="true" className="size-4.5 transition-transform duration-200 group-hover:scale-110 motion-reduce:transition-none" />
                {count > 0 && unreadDot}
                {hasDot(dot) && <span aria-hidden="true" className="absolute right-2 top-1.5 h-2 w-2 rounded-full bg-rb-amber" />}
            </NavLink>
        );
    };

    // Üst düzey bağlantı (Genel Bakış, şirket modundaki sayfalar): ikon + etiket.
    const renderTopItem = (item: NavItem) => {
        if (iconOnly) return renderIconItem(item);
        const { to, icon: Icon, label, badge, dot } = item;
        const count = badgeCount(badge);
        return (
            <NavLink
                key={to}
                to={to}
                onClick={() => setMobileOpen(false)}
                aria-label={count > 0 ? `${label}, ${count} yeni` : undefined}
                className={({ isActive }) => cn(
                    'flex h-10 items-center gap-3 rounded-lg px-3 text-body font-medium transition-colors',
                    focusRing,
                    isActive ? activeNav : idleNav
                )}
            >
                {({ isActive }) => (
                    <>
                        <Icon aria-hidden="true" className={cn('size-4.5 shrink-0', isActive && 'text-rb-gold')} />
                        <span className="truncate">{label}</span>
                        {count > 0 && countBadge(count)}
                        {hasDot(dot) && draftDot}
                    </>
                )}
            </NavLink>
        );
    };

    return (
        <div className="flex h-screen bg-background">
            {/* Telefon/tablet (lg altı): kenar çubuğu çekmece; arkaplan */}
            {mobileOpen && (
                <div
                    aria-hidden="true"
                    className="lg:hidden fixed inset-0 z-40 bg-black/50 animate-in fade-in duration-200 motion-reduce:animate-none"
                    onClick={closeMobileMenu}
                />
            )}

            {/* Telefonda kapalı çekmece ekran dışında: inert ile Tab ve ekran okuyucu ona girmez. */}
            <aside
                ref={asideRef}
                inert={drawerHidden}
                className={cn(
                    'fixed lg:relative inset-y-0 left-0 z-50 flex max-w-[85vw] flex-col bg-sidebar transition-all duration-300 ease-in-out motion-reduce:transition-none',
                    'w-68',
                    collapsed ? 'lg:w-20' : 'lg:w-68',
                    mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
                )}
            >
                {/* Logo */}
                <div className="relative flex h-20 shrink-0 items-center justify-center px-5">
                    <img src={sophramLogo} alt="Sophram" className={cn('h-14 w-auto shrink-0 transition-all duration-300', collapsed && 'lg:h-10')} />
                    <Button
                        ref={drawerCloseRef}
                        variant="ghost"
                        size="icon-touch"
                        onClick={closeMobileMenu}
                        aria-label="Menüyü kapat"
                        className={cn('lg:hidden absolute right-2 top-1/2 -translate-y-1/2 text-sidebar-foreground/60 hover:bg-white/10 hover:text-sidebar-foreground', focusRing)}
                    >
                        <X aria-hidden="true" />
                    </Button>
                </div>

                <nav aria-label="Yönetim menüsü" className="sidebar-nav-scroll flex-1 overflow-y-auto overflow-x-hidden px-3 pb-2">
                    <div className="space-y-0.5">{topItems.map(renderTopItem)}</div>

                    {sections.length > 0 && (
                        <div className={cn('mt-2.5 flex flex-col', iconOnly ? 'gap-0.5' : 'gap-1')}>
                            {sections.map(section => {
                                // Daraltılmış ikon modu: akordeon yok; bölümler arasında ince ayraç ve tüm sayfa ikonları.
                                if (iconOnly) {
                                    return (
                                        <div key={section.key} role="group" aria-label={section.label} className="space-y-0.5">
                                            <div aria-hidden="true" className="mx-3 my-2 h-px bg-white/10" />
                                            {section.items.map(renderIconItem)}
                                        </div>
                                    );
                                }

                                const open = isSectionOpen(section.key);
                                const active = section.key === activeSectionKey;
                                const sectionBadge = section.items.reduce((sum, item) => sum + badgeCount(item.badge), 0);
                                const panelId = `sidebar-section-${section.key}`;
                                const SectionIcon = section.icon;
                                return (
                                    <div key={section.key} className="flex flex-col">
                                        <button
                                            type="button"
                                            onClick={() => toggleSection(section.key)}
                                            aria-expanded={open}
                                            aria-controls={panelId}
                                            className={cn(
                                                'flex h-11 w-full items-center gap-3 rounded-lg px-2.5 text-left text-body font-semibold transition-colors',
                                                focusRing,
                                                active ? 'bg-white/5 text-sidebar-foreground' : 'text-sidebar-foreground/85 hover:bg-white/5 hover:text-sidebar-foreground'
                                            )}
                                        >
                                            <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/5 text-rb-gold">
                                                <SectionIcon className="h-4 w-4" />
                                            </span>
                                            <span className="flex-1 truncate">{section.label}</span>
                                            {!open && sectionBadge > 0 && countBadge(sectionBadge)}
                                            <ChevronDown aria-hidden="true" className={cn(
                                                'h-4 w-4 shrink-0 text-sidebar-foreground/60 transition-transform duration-200 motion-reduce:transition-none',
                                                open && 'rotate-180'
                                            )} />
                                        </button>
                                        {/* Kapalı bölümün öğeleri inert: Tab ile odaklanmaz. */}
                                        <div
                                            id={panelId}
                                            inert={!open}
                                            className={cn(
                                                'grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none',
                                                open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                                            )}
                                        >
                                            <div className="min-h-0 overflow-hidden">
                                                <div className="mb-2 ml-6 mt-0.5 flex flex-col border-l border-white/10 pl-3">
                                                    {section.items.map(({ to, label, badge, dot }) => {
                                                        const count = badgeCount(badge);
                                                        return (
                                                            <NavLink
                                                                key={to}
                                                                to={to}
                                                                onClick={() => setMobileOpen(false)}
                                                                className={({ isActive }) => cn(
                                                                    'relative flex h-9 shrink-0 items-center gap-2 rounded-lg px-2.5 text-label transition-colors',
                                                                    focusRing,
                                                                    isActive
                                                                        ? cn(activeNav, 'before:absolute before:-left-3.25 before:inset-y-1.5 before:w-0.5 before:rounded-full before:bg-rb-gold')
                                                                        : 'text-sidebar-foreground/75 hover:bg-white/5 hover:text-sidebar-foreground'
                                                                )}
                                                            >
                                                                <span className="flex-1 truncate">{label}</span>
                                                                {count > 0 && countBadge(count)}
                                                                {hasDot(dot) && draftDot}
                                                            </NavLink>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    {companyMode && (
                        <p className={cn('mx-3 mt-4 rounded-lg bg-white/5 px-2.5 py-2 text-xs leading-relaxed text-sidebar-foreground/60', collapsed && 'lg:hidden')}>
                            Menü, masa, kasa ve personel için bir şube seçin.
                        </p>
                    )}
                </nav>

                {/* Daraltılmışken tooltip — nav'ın scroll clip'inden kaçması için aside seviyesinde, JS ile konumlanıyor */}
                {iconOnly && hoverTip && (
                    <div
                        role="tooltip"
                        className="pointer-events-none absolute z-50 -translate-y-1/2 whitespace-nowrap rounded-md border border-white/10 bg-sidebar px-2.5 py-1.5 text-xs font-medium text-sidebar-foreground shadow-md"
                        style={{ top: hoverTip.top, left: 84 }}
                    >
                        {hoverTip.label}
                    </div>
                )}

                {/* Alt: kullanıcı satırı (profil) ve daraltma. Şube, tema ve çıkış üst barda. */}
                <div className={cn('flex flex-col gap-0.5 border-t border-white/10 px-3 py-2.5', companyMode && 'hidden lg:flex')}>
                    {!companyMode && (
                        <NavLink
                            to="/admin/profile"
                            onClick={() => setMobileOpen(false)}
                            aria-label={iconOnly ? 'Profil' : undefined}
                            {...tipHandlers('Profil')}
                            className={({ isActive }) => cn(
                                'flex h-10 items-center gap-3 rounded-lg px-3 text-body transition-colors',
                                focusRing,
                                iconOnly && 'justify-center px-0',
                                isActive ? 'bg-white/10' : 'hover:bg-white/5'
                            )}
                        >
                            <span aria-hidden="true" className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold', avatarColors)}>
                                {initials}
                            </span>
                            {!iconOnly && (
                                <span className="flex min-w-0 flex-col leading-tight">
                                    <span className="truncate font-semibold text-sidebar-foreground/90">{displayName}</span>
                                    <span className="text-xs text-sidebar-foreground/60">Profil</span>
                                </span>
                            )}
                        </NavLink>
                    )}
                    <button
                        type="button"
                        onClick={() => { setCollapsed(v => !v); setHoverTip(null); }}
                        aria-label={collapsed ? 'Menüyü genişlet' : 'Menüyü daralt'}
                        {...tipHandlers('Menüyü genişlet')}
                        className={cn(
                            'hidden lg:flex h-10 w-full items-center gap-3 rounded-lg px-3 text-label text-sidebar-foreground/60 transition-colors hover:bg-white/5 hover:text-sidebar-foreground',
                            focusRing,
                            iconOnly && 'justify-center px-0'
                        )}
                    >
                        {collapsed ? <PanelLeftOpen aria-hidden="true" className="h-4 w-4 shrink-0" /> : <PanelLeftClose aria-hidden="true" className="h-4 w-4 shrink-0" />}
                        {!iconOnly && <span>Menüyü daralt</span>}
                    </button>
                </div>
            </aside>

            <div className="flex flex-1 min-w-0 flex-col">
                {/* Üst bar. Kırılımlar ekran değil barın kendi genişliğine göre (@container): sağ panel açıkken ya da
                    kenar çubuğu daraltılmışken de doğru davranır. Bar genişliği (iç):
                    < @xl (576 px): menü, şube, Paket ve hesap menüsü; sesler, tema, profil, çıkış hesap menüsünde.
                    @xl – @4xl (896 px): ses düğmeleri de açıkta. @4xl+: tema, profil adı ve Çıkış da açıkta, menü yok.
                    @[72rem]+: ses ve tema düğmelerinin yazıları da görünür. */}
                <header className="@container flex h-14 md:h-16 shrink-0 items-center border-b border-white/10 bg-sidebar px-3 sm:px-5">
                    <div className="flex w-full min-w-0 items-center gap-2 @xl:gap-3">
                        <Button
                            ref={menuButtonRef}
                            variant="ghost"
                            size="icon-touch"
                            onClick={() => setMobileOpen(true)}
                            aria-label="Menüyü aç"
                            aria-expanded={mobileOpen}
                            className={cn('lg:hidden -ml-2 text-sidebar-foreground/70 hover:bg-white/10 hover:text-sidebar-foreground', focusRing)}
                        >
                            <Menu aria-hidden="true" />
                        </Button>

                        <div className="min-w-0 flex-1 max-w-60">
                            <BranchSwitcher
                                branches={branches}
                                isOwner={isOwner}
                                companyMode={companyMode}
                                singleBranch={singleBranch}
                                activeBranchId={companyMode ? null : (session?.restaurantId ?? null)}
                                activeBranchName={currentUser?.branchName ?? currentUser?.restaurantName}
                                collapsed={false}
                                iconClassName="hidden @[22rem]:flex"
                            />
                        </div>

                        <div className="ml-auto flex shrink-0 items-center gap-2 @xl:gap-3">
                            {/* Paket düğmesi hep açıkta (yeni sipariş rozeti). Tek ses düğmesi iki sesi (masa bildirimleri,
                                paket) ayrı anahtarlarla yönetir; dar barda aynı anahtarlar hesap menüsünde. */}
                            {!companyMode && <OnlineOrderAlerts boardPath="/admin/online-orders" />}
                            {!companyMode && (
                                <div className="hidden @xl:flex">
                                    <HeaderSoundMenu labelClassName="hidden @[72rem]:inline" />
                                </div>
                            )}

                            <div className="hidden @4xl:flex items-center gap-3">
                                <HeaderThemeToggle labelClassName="hidden @[72rem]:inline" />

                                <div className="w-px h-6.5 bg-white/10 shrink-0" />

                                <button
                                    type="button"
                                    onClick={() => { if (!companyMode) navigate('/admin/profile'); }}
                                    disabled={companyMode}
                                    className={cn(
                                        "flex items-center gap-2.5 rounded-xl px-1.5 py-1 pr-3 transition-colors",
                                        focusRing,
                                        !companyMode && "hover:bg-white/10"
                                    )}
                                    title={companyMode ? displayName : "Profil"}
                                    aria-label={companyMode ? displayName : "Profil"}
                                >
                                    <div aria-hidden="true" className={cn("w-8 h-8 rounded-full flex items-center justify-center shrink-0", avatarColors)}>
                                        <span className="text-label font-bold">{initials}</span>
                                    </div>
                                    <div className="min-w-0 max-w-44 text-left">
                                        <p className="text-sidebar-foreground text-body font-medium leading-tight truncate">{displayName}</p>
                                        <p className="text-sidebar-foreground/60 text-xs leading-tight truncate">{roleLabel}</p>
                                    </div>
                                </button>

                                <HeaderLogoutButton onClick={handleLogout} />
                            </div>

                            <HeaderUserMenu
                                className="@4xl:hidden"
                                initials={initials}
                                displayName={displayName}
                                roleLabel={roleLabel}
                                avatarClassName={avatarColors}
                                companyMode={companyMode}
                                onProfile={() => navigate('/admin/profile')}
                                onLogout={handleLogout}
                            />
                        </div>
                    </div>
                </header>

                {/* Yeni paket siparişi uyarı şeridinin yeri (OnlineOrderAlerts portal ile yerleştirir). */}
                <div id="online-order-strip-slot" />

                {/* Restoran sitesi düzenleyicisi ekranın tamamını kullanır (kendi kaydırması var). */}
                <main className={cn('flex-1', pathname === '/owner/site' ? 'min-h-0 overflow-hidden' : 'overflow-auto px-4 pt-4 pb-24 sm:px-6 sm:pt-6 lg:pb-6')}>
                    <Outlet />
                </main>
            </div>

            {!companyMode && <QuickAccessPanel />}
            {!companyMode && <OverdueAlerts />}
            {!companyMode && <BillRequestAlerts actionPath="/admin/tables" />}
            {!companyMode && <WaiterCallAlerts variant="manager" />}
            {!companyMode && <OrderRequestAlerts variant="manager" />}
            {!companyMode && <CustomerActivityAlerts variant="manager" />}
        </div>
    );
}

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, ChevronsUpDown } from 'lucide-react';
import { RbBank, RbSliders, RbStore } from '@/components/icons';
import axios from 'axios';
import { toast } from 'sonner';
import {
    DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
    DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { authService } from '@/features/auth/api/authService';
import type { Branch } from '@/features/branches/types';
import { getHomePathFromToken, startSession } from '@/lib/auth';
import { cn } from '@/lib/utils';
import { darkMenuContent, darkMenuItem, darkMenuLabel, onDarkFocus } from './darkBar';

interface Props {
    branches: Branch[];
    isOwner: boolean;
    // Owner "Tümü" modunda: şirket geneli görünüm, aktif şube yok.
    companyMode: boolean;
    // Tek şubeli sahip: "Tümü" seçeneği ve şube listesi yok; yalnız "Şubeleri yönet" (yeni şube eklemek için).
    singleBranch?: boolean;
    activeBranchId: string | null;
    activeBranchName?: string | null;
    collapsed: boolean;
    /** Şube simgesinin görünürlüğü (ör. dar üst barda gizlemek için "hidden @[22rem]:flex"). */
    iconClassName?: string;
}

export default function BranchSwitcher({ branches, isOwner, companyMode, singleBranch = false, activeBranchId, activeBranchName, collapsed, iconClassName }: Props) {
    const navigate = useNavigate();
    const [switching, setSwitching] = useState(false);

    const activeBranch = branches.find(b => b.id === activeBranchId);
    const title = companyMode
        ? `Tümü · ${branches.length} şube`
        : (activeBranch?.branchName ?? activeBranchName ?? 'Şube');
    const caption = companyMode ? 'Görünüm' : 'Şube';
    const Icon = companyMode ? RbBank : RbStore;

    // Tek şubeli admin için seçecek bir şey yok; kutu yalnızca bilgi verir.
    const canSwitch = isOwner || branches.length > 1;

    const switchTo = async (branchId: string | null) => {
        const unchanged = companyMode ? branchId === null : branchId === activeBranchId;
        if (unchanged || switching) return;

        try {
            setSwitching(true);
            const token = await authService.switchBranch(branchId);
            startSession(token);
            // Token kapsamı değişti: SignalR bağlantıları ve sayfa cache'leri yeni şube için sıfırdan kurulsun.
            window.location.assign(getHomePathFromToken(token));
        } catch (error) {
            setSwitching(false);
            if (axios.isAxiosError(error)) {
                toast.error(error.response?.data?.error ?? 'Şube değiştirilemedi.');
            } else {
                toast.error('Şube değiştirilemedi.');
            }
        }
    };

    const trigger = (
        <button
            type="button"
            disabled={!canSwitch || switching}
            aria-label={canSwitch ? 'Şube değiştir' : undefined}
            className={cn(
                'flex items-center gap-2.5 w-full rounded-xl border px-2.5 py-2 text-left transition-colors',
                'border-rb-gold/35 bg-rb-gold/10 text-sidebar-foreground',
                onDarkFocus,
                canSwitch && 'hover:bg-rb-gold/20 data-[state=open]:border-rb-gold/70 data-[state=open]:bg-rb-gold/20',
                !canSwitch && 'cursor-default',
                switching && 'opacity-60',
                collapsed && 'md:justify-center md:px-0'
            )}
        >
            <span className={cn('w-7 h-7 rounded-lg bg-rb-gold/20 flex items-center justify-center shrink-0', iconClassName)}>
                <Icon aria-hidden="true" className="w-4 h-4 text-rb-gold" />
            </span>
            <span className={cn('flex-1 min-w-0 flex flex-col gap-0.5', collapsed && 'md:hidden')}>
                <span className="text-xs font-semibold text-rb-gold leading-none">{caption}</span>
                <span className="font-serif font-bold text-body leading-tight truncate" title={title}>{title}</span>
            </span>
            {canSwitch && (
                <ChevronsUpDown aria-hidden="true" className={cn('w-3.5 h-3.5 text-sidebar-foreground/60 shrink-0', collapsed && 'md:hidden')} />
            )}
        </button>
    );

    if (!canSwitch) return trigger;

    // Seçili şube: hafif zemin + ✓ (koyu menüde "seçili" görünümü; altın dolgu ana eylem rengidir).
    const itemClass = cn(darkMenuItem, 'py-2');
    const selectedItem = 'bg-white/10 font-semibold text-sidebar-foreground';

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
            <DropdownMenuContent
                side="bottom"
                align="start"
                sideOffset={8}
                className={cn(darkMenuContent, 'w-56')}
            >
                {isOwner && !singleBranch && (
                    <>
                        <DropdownMenuLabel className={darkMenuLabel}>Görünüm</DropdownMenuLabel>
                        <DropdownMenuItem
                            onSelect={() => switchTo(null)}
                            className={cn(itemClass, companyMode && selectedItem)}
                        >
                            <RbBank aria-hidden="true" className="w-4 h-4 text-rb-gold" />
                            <span className="flex-1 flex flex-col">
                                <span>Tümü</span>
                                <span className="text-xs text-sidebar-foreground/60">Şirket geneli · {branches.length} şube</span>
                            </span>
                            {companyMode && <Check aria-label="Seçili" className="w-4 h-4 text-rb-gold" />}
                        </DropdownMenuItem>
                        <DropdownMenuSeparator className="my-1 bg-white/10" />
                    </>
                )}

                {!singleBranch && (
                    <DropdownMenuLabel className={darkMenuLabel}>Şubeler</DropdownMenuLabel>
                )}
                {!singleBranch && branches.map(branch => {
                    const active = !companyMode && branch.id === activeBranchId;
                    return (
                        <DropdownMenuItem
                            key={branch.id}
                            onSelect={() => switchTo(branch.id)}
                            className={cn(itemClass, active && selectedItem)}
                        >
                            <span aria-hidden="true" className="w-2 h-2 rounded-full bg-rb-green shrink-0" />
                            <span className="flex-1 truncate">{branch.branchName}</span>
                            {active && <Check aria-label="Seçili" className="w-4 h-4 text-rb-gold" />}
                        </DropdownMenuItem>
                    );
                })}

                {isOwner && (
                    <>
                        {!singleBranch && <DropdownMenuSeparator className="my-1 bg-white/10" />}
                        <DropdownMenuItem
                            onSelect={() => navigate(companyMode ? '/owner/branches' : '/admin/branches')}
                            className={cn(itemClass, 'text-rb-gold focus:text-rb-gold')}
                        >
                            <RbSliders aria-hidden="true" className="w-4 h-4" />
                            <span className="flex-1 flex flex-col">
                                <span>Şubeleri yönet</span>
                                <span className="text-xs text-sidebar-foreground/60">{singleBranch ? 'Yeni şube ekle veya düzenle' : 'Düzenle veya yeni şube ekle'}</span>
                            </span>
                        </DropdownMenuItem>
                    </>
                )}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

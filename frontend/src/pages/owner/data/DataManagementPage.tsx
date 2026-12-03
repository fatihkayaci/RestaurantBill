import { useEffect, useRef, useState } from 'react';
import { RotateCcw, type LucideIcon } from 'lucide-react';
import { RbDoor, RbTrash } from '@/components/icons';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardDescription } from '@/components/ui/card';
import { QueryState } from '@/components/ui/query-state';
import { SkeletonCards } from '@/components/ui/skeleton';
import { useLoader } from '@/lib/useLoader';
import { cn } from '@/lib/utils';
import { dataManagementService } from '@/features/dataManagement/api/dataManagementService';
import type { DataOverview } from '@/features/dataManagement/types';
import { clearDeleteDraft, readDeleteDraft } from '@/features/dataManagement/deleteDraft';
import SelectiveDeleteFlow from './SelectiveDeleteFlow';
import ResetFlow from './ResetFlow';
import CloseAccountFlow from './CloseAccountFlow';

type Flow = 'delete' | 'reset' | 'close';

interface FlowMeta {
    key: Flow;
    icon: LucideIcon;
    title: string;
    text: string;
    danger?: boolean;
}

// Şirket modu (Tümü) → Verileri sil. Üç seçenek geniş ekranda yan yana kart; biri seçilince adımları kartların
// altında tam genişlikte açılır. Her akış: seç → önizle → onayla (ad + şifre) → sonuç.
export default function DataManagementPage() {
    const [overview, setOverview] = useState<DataOverview | null>(null);
    // Yarım kalmış "Seçerek sil" seçimi varsa (engeldeki bağlantıdan dönüş) o akış açık gelir.
    const [open, setOpen] = useState<Flow | null>(() => (readDeleteDraft() ? 'delete' : null));
    const panelRef = useRef<HTMLDivElement>(null);

    const load = useLoader(async () => { setOverview(await dataManagementService.overview()); });

    const close = () => setOpen(null);

    // Seçilen akışın paneli kartların altında açılır; ekran dışında kalmasın diye oraya kaydır ve odağı taşı.
    useEffect(() => {
        if (!open || !panelRef.current) return;
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        panelRef.current.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
        panelRef.current.focus({ preventScroll: true });
    }, [open]);

    return (
        <div className="space-y-5">
            <PageHeader title="Verileri sil" description="Silmeden önce ne silineceğini sayılarıyla görürsünüz." />

            <QueryState
                state={load}
                errorTitle="Veri özeti yüklenemedi"
                loading={<SkeletonCards count={3} className="grid gap-4 lg:grid-cols-3" cardClassName="h-36" />}
            >
                {() => {
                    if (!overview) return null;
                    const flows: FlowMeta[] = [
                        { key: 'delete', icon: RbTrash, title: 'Seçerek sil', text: 'Satış geçmişi, menü, masalar gibi seçtiğiniz verileri siler.' },
                        { key: 'reset', icon: RotateCcw, title: 'Sıfırla', text: 'Ayarları ilk günkü hâline döndürür. Kayıtlar silinmez.' },
                        { key: 'close', icon: RbDoor, title: 'Hesabı kapat', text: `Restoran hemen durur. ${overview.closureGraceDays} gün sonra her şey kalıcı olarak silinir.`, danger: true },
                    ];
                    const current = flows.find(f => f.key === open);
                    return (
                        <div className="space-y-5">
                            <div className="grid gap-4 lg:grid-cols-3">
                                {flows.map(f => (
                                    <FlowCard key={f.key} flow={f} isOpen={open === f.key} onOpen={() => { if (f.key !== 'delete') clearDeleteDraft(); setOpen(f.key); }} />
                                ))}
                            </div>

                            {current && (
                                <Card
                                    ref={panelRef}
                                    tabIndex={-1}
                                    padding="lg"
                                    aria-label={`${current.title} adımları`}
                                    className={cn('scroll-mt-4 outline-none', current.danger && 'border-rb-red/40')}
                                >
                                    <h2 className="flex items-center gap-2 text-body font-semibold text-foreground">
                                        <current.icon className={cn('size-4', current.danger && 'text-rb-red')} aria-hidden="true" />
                                        {current.title}
                                    </h2>
                                    <div className="border-t border-border pt-5">
                                        {open === 'delete' && <SelectiveDeleteFlow overview={overview} onClose={close} />}
                                        {open === 'reset' && <ResetFlow overview={overview} onClose={close} />}
                                        {open === 'close' && <CloseAccountFlow overview={overview} onClose={close} />}
                                    </div>
                                </Card>
                            )}
                        </div>
                    );
                }}
            </QueryState>
        </div>
    );
}

function FlowCard({ flow, isOpen, onOpen }: { flow: FlowMeta; isOpen: boolean; onOpen: () => void }) {
    const Icon = flow.icon;
    return (
        <Card
            padding="lg"
            selected={isOpen}
            className={cn(flow.danger && !isOpen && 'border-rb-red/40')}
        >
            <div className="flex items-start gap-3">
                <span className={cn(
                    'flex size-9 shrink-0 items-center justify-center rounded-lg',
                    flow.danger ? 'bg-rb-red-bg text-rb-red' : 'bg-muted text-foreground',
                )}>
                    <Icon className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                    <h2 className="text-body font-semibold text-foreground">{flow.title}</h2>
                    <CardDescription className="mt-0.5 text-body">{flow.text}</CardDescription>
                </div>
            </div>
            <div className="mt-auto flex justify-end">
                {isOpen ? (
                    <span className="flex min-h-9 items-center text-label font-medium text-muted-foreground">Aşağıda açık</span>
                ) : (
                    <Button variant="secondary" onClick={onOpen} className="px-4">
                        Başla
                    </Button>
                )}
            </div>
        </Card>
    );
}

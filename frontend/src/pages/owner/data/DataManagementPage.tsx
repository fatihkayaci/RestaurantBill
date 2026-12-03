import { useState, type ReactNode } from 'react';
import { RotateCcw, type LucideIcon } from 'lucide-react';
import { RbDoor, RbTrash } from '@/components/icons';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardDescription } from '@/components/ui/card';
import { QueryState } from '@/components/ui/query-state';
import { SkeletonCards } from '@/components/ui/skeleton';
import { useLoader } from '@/lib/useLoader';
import { dataManagementService } from '@/features/dataManagement/api/dataManagementService';
import type { DataOverview } from '@/features/dataManagement/types';
import SelectiveDeleteFlow from './SelectiveDeleteFlow';
import ResetFlow from './ResetFlow';
import CloseAccountFlow from './CloseAccountFlow';

type Flow = 'delete' | 'reset' | 'close';

// Şirket modu (Tümü) → Verileri sil. Üç kart; biri açılınca adımları kartın içinde görünür.
// Her akış: seç → önizle → onayla (ad + şifre) → sonuç.
export default function DataManagementPage() {
    const [overview, setOverview] = useState<DataOverview | null>(null);
    const [open, setOpen] = useState<Flow | null>(null);

    const load = useLoader(async () => { setOverview(await dataManagementService.overview()); });

    const close = () => setOpen(null);

    return (
        <div className="max-w-2xl space-y-5">
            <PageHeader title="Verileri sil" description="Silmeden önce ne silineceğini sayılarıyla görürsünüz." />

            <QueryState
                state={load}
                errorTitle="Veri özeti yüklenemedi"
                loading={<SkeletonCards count={3} className="space-y-4" cardClassName="h-24" />}
            >
                {() => overview && (
                <div className="space-y-4">

            <FlowCard
                icon={RbTrash}
                title="Seçerek sil"
                text="Satış geçmişi, menü, masalar gibi seçtiğiniz verileri siler."
                isOpen={open === 'delete'}
                onOpen={() => setOpen('delete')}
            >
                <SelectiveDeleteFlow overview={overview} onClose={close} />
            </FlowCard>

            <FlowCard
                icon={RotateCcw}
                title="Sıfırla"
                text="Ayarları ilk günkü hâline döndürür. Kayıtlar silinmez."
                isOpen={open === 'reset'}
                onOpen={() => setOpen('reset')}
            >
                <ResetFlow overview={overview} onClose={close} />
            </FlowCard>

            <FlowCard
                icon={RbDoor}
                title="Hesabı kapat"
                text={`Restoran hemen durur. ${overview.closureGraceDays} gün sonra her şey kalıcı olarak silinir.`}
                isOpen={open === 'close'}
                onOpen={() => setOpen('close')}
            >
                <CloseAccountFlow overview={overview} onClose={close} />
            </FlowCard>
                </div>
                )}
            </QueryState>
        </div>
    );
}

function FlowCard({ icon: Icon, title, text, isOpen, onOpen, children }: {
    icon: LucideIcon;
    title: string;
    text: string;
    isOpen: boolean;
    onOpen: () => void;
    children: ReactNode;
}) {
    return (
        <Card padding="lg" className={isOpen ? 'gap-0 border-rb-gold/50' : 'gap-0'}>
            <div className="flex items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted">
                    <Icon className="size-4 text-foreground" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                    <h2 className="text-body font-semibold text-foreground">{title}</h2>
                    <CardDescription className="mt-0.5 text-body">{text}</CardDescription>
                </div>
                {!isOpen && (
                    <Button variant="secondary" onClick={onOpen} className="px-4">
                        Başla
                    </Button>
                )}
            </div>
            {isOpen && <div className="mt-5 border-t border-border pt-5">{children}</div>}
        </Card>
    );
}

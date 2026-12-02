import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { SegmentedControl } from '@/components/ui/chip';
import { Field } from '@/components/ui/field';
import { NativeSelect } from '@/components/ui/input';
import { QueryState } from '@/components/ui/query-state';
import { Skeleton, SkeletonCards } from '@/components/ui/skeleton';
import { reportService } from '@/features/reports/api/reportService';
import { useReportFilter, presetRange, type DatePreset } from '@/features/reports/hooks/useReportFilter';
import { useReportTabData } from '@/features/reports/hooks/useReportTabData';
import { branchService } from '@/features/branches/api/branchService';
import type { Branch } from '@/features/branches/types';
import { formatTime } from '@/lib/format';
import { DateInput } from '@/components/ui/date-input';
import SalesTab from './tabs/SalesTab';
import ShiftsTab from './tabs/ShiftsTab';
import ProductsTab from './tabs/ProductsTab';
import StaffTab from './tabs/StaffTab';
import DiscountsTab from './tabs/DiscountsTab';
import TaxTab from './tabs/TaxTab';

interface Props {
    role: 'admin' | 'owner';
}

const PRESETS: { value: DatePreset; label: string }[] = [
    { value: 'today', label: 'Bugün' },
    { value: 'yesterday', label: 'Dün' },
    { value: 'week', label: 'Bu Hafta' },
    { value: 'month', label: 'Bu Ay' },
];

// Sekme verisi gelene kadar: KPI şeridi + büyük kart (rapor sekmelerinin ortak şekli).
function TabSkeleton() {
    return (
        <div role="status" aria-label="Yükleniyor" className="space-y-4">
            <SkeletonCards count={4} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4" cardClassName="h-28" />
            <Skeleton className="h-72 rounded-xl" />
        </div>
    );
}

export default function ReportsPage({ role }: Props) {
    const { from, to, branchId, tab, setPreset, setCustomRange, setBranch, setTab } = useReportFilter('sales');
    const [branches, setBranches] = useState<Branch[]>([]);
    const [refreshing, setRefreshing] = useState(false);

    const filter = { from, to, branchId };

    const sales = useReportTabData('sales', tab, filter, reportService.getSalesReport);
    const shifts = useReportTabData('shifts', tab, filter, reportService.getShiftReport);
    const products = useReportTabData('products', tab, filter, reportService.getProductReport);
    const staff = useReportTabData('staff', tab, filter, reportService.getStaffReport);
    const discounts = useReportTabData('discounts', tab, filter, reportService.getDiscountReport);
    const tax = useReportTabData('tax', tab, filter, reportService.getTaxReport);

    const byTab = { sales, shifts, products, staff, discounts, tax };
    const active = byTab[tab as keyof typeof byTab] ?? sales;

    useEffect(() => {
        if (role === 'owner') {
            branchService.getMyBranches().then(setBranches).catch(console.error);
        }
    }, [role]);

    const handleRefresh = () => {
        setRefreshing(true);
        active.load(true).finally(() => setRefreshing(false));
    };

    const activePreset = PRESETS.find(p => {
        const range = presetRange(p.value);
        return range.from === from && range.to === to;
    })?.value ?? 'custom';

    const isSingleDay = from === to;
    const showBranchComparison = !branchId && branches.length > 1;

    return (
        <div className="space-y-5">
            <PageHeader
                title="Raporlar"
                description={role === 'owner' ? 'Şubeler genelinde satış ve kasa raporları' : 'Şubenizin satış ve kasa raporları'}
                actions={
                    <>
                        {active.updatedAt && (
                            <span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                                Son güncelleme: {formatTime(active.updatedAt)}
                            </span>
                        )}
                        <Button variant="secondary" size="icon" onClick={handleRefresh} disabled={refreshing} aria-label="Yenile">
                            <RefreshCw className={refreshing ? 'animate-spin' : undefined} aria-hidden="true" />
                        </Button>
                    </>
                }
            />

            <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
                <SegmentedControl label="Dönem" size="sm" value={activePreset} onChange={setPreset} options={PRESETS} className="pb-0.5" />

                <div className="flex items-end gap-2">
                    <Field label="Başlangıç">
                        <DateInput size="sm" value={from} max={to} onChange={value => setCustomRange(value || from, to)} />
                    </Field>
                    <Field label="Bitiş">
                        <DateInput size="sm" value={to} min={from} onChange={value => setCustomRange(from, value || to)} />
                    </Field>
                </div>

                {role === 'owner' && (
                    <Field label="Şube">
                        <NativeSelect
                            size="sm"
                            wrapperClassName="w-48"
                            value={branchId ?? 'all'}
                            onChange={e => setBranch(e.target.value === 'all' ? undefined : e.target.value)}
                        >
                            <option value="all">Tüm Şubeler</option>
                            {branches.map(b => (
                                <option key={b.id} value={b.id}>{b.branchName}</option>
                            ))}
                        </NativeSelect>
                    </Field>
                )}
            </div>

            <Tabs value={tab} onValueChange={setTab}>
                <TabsList variant="line" className="flex-wrap justify-start group-data-horizontal/tabs:h-auto [&>[data-slot=tabs-trigger]]:h-9 [&>[data-slot=tabs-trigger]]:flex-none">
                    <TabsTrigger value="sales">Satış</TabsTrigger>
                    <TabsTrigger value="shifts">Kasa &amp; Vardiya</TabsTrigger>
                    <TabsTrigger value="products">Ürünler</TabsTrigger>
                    <TabsTrigger value="staff">Çalışanlar</TabsTrigger>
                    <TabsTrigger value="discounts">İndirim &amp; İptal</TabsTrigger>
                    <TabsTrigger value="tax">Mali (KDV)</TabsTrigger>
                </TabsList>

                <TabsContent value="sales" className="mt-4">
                    <QueryState state={sales.state} loading={<TabSkeleton />} errorTitle="Satış raporu yüklenemedi">
                        {() => <SalesTab data={sales.data!} isSingleDay={isSingleDay} role={role} showBranchComparison={showBranchComparison} />}
                    </QueryState>
                </TabsContent>

                <TabsContent value="shifts" className="mt-4">
                    <QueryState state={shifts.state} loading={<TabSkeleton />} errorTitle="Kasa ve vardiya raporu yüklenemedi">
                        {() => <ShiftsTab data={shifts.data!} role={role} showBranchSummary={showBranchComparison} />}
                    </QueryState>
                </TabsContent>

                <TabsContent value="products" className="mt-4">
                    <QueryState state={products.state} loading={<TabSkeleton />} errorTitle="Ürün raporu yüklenemedi">
                        {() => <ProductsTab data={products.data!} />}
                    </QueryState>
                </TabsContent>

                <TabsContent value="staff" className="mt-4">
                    <QueryState state={staff.state} loading={<TabSkeleton />} errorTitle="Çalışan raporu yüklenemedi">
                        {() => <StaffTab data={staff.data!} />}
                    </QueryState>
                </TabsContent>

                <TabsContent value="discounts" className="mt-4">
                    <QueryState state={discounts.state} loading={<TabSkeleton />} errorTitle="İndirim ve iptal raporu yüklenemedi">
                        {() => <DiscountsTab data={discounts.data!} />}
                    </QueryState>
                </TabsContent>

                <TabsContent value="tax" className="mt-4">
                    <QueryState state={tax.state} loading={<TabSkeleton />} errorTitle="KDV raporu yüklenemedi">
                        {() => <TaxTab data={tax.data!} />}
                    </QueryState>
                </TabsContent>
            </Tabs>
        </div>
    );
}

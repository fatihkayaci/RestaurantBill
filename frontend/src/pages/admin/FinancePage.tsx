import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ChevronDown, ChevronLeft, ChevronRight, Repeat } from 'lucide-react';
import { RbCalendar, RbExpense, RbIncome, RbPlus, RbSliders } from '@/components/icons';
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { DateInput } from '@/components/ui/date-input';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { PageHeader } from '@/components/ui/page-header';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { financeService } from '@/features/finance/api/financeService';
import {
    FinanceEntryType, financeTypeLabel, recurringLabel,
    type FinanceCategory, type FinanceEntry, type FinanceEntryPage, type FinancePending, type FinanceRecurring, type FinanceReport,
} from '@/features/finance/types';
import { getApiErrorMessage } from '@/lib/apiError';
import { formatDate, formatMonth, formatPrice } from '@/lib/format';
import { useLoader } from '@/lib/useLoader';
import FinanceCategoriesPanel from './finance/FinanceCategoriesPanel';
import FinanceEntriesTab, { type TypeFilter } from './finance/FinanceEntriesTab';
import FinanceEntryForm from './finance/FinanceEntryForm';
import FinancePendingConfirmForm from './finance/FinancePendingConfirmForm';
import FinancePendingStrip from './finance/FinancePendingStrip';
import FinanceRecurringForm, { type RecurringDraft } from './finance/FinanceRecurringForm';
import FinanceRecurringTab from './finance/FinanceRecurringTab';
import { FinanceSheet } from './finance/FinanceSheet';
import FinanceSummaryTab from './finance/FinanceSummaryTab';

// "Gelir & Gider": kira, maaş, fatura gibi giderler ve satış dışı gelirler; dönem özeti ve kategori dağılımı.
// Satış geliri elle girilmez: sunucu dönemdeki ödemelerden hesaplar (Raporlar → Satış ile aynı kaynak).
// Kasaya hareket yazılmaz. Yalnız yönetim (şube kapsamında); kasiyer göremez.
// Üstte (her sekmede): başlık + "Ekle" menüsü + kategoriler, dönem seçici, bekleyenler şeridi. Sekmeler: Özet | Kayıtlar |
// Tekrarlayanlar; seçili sekme adreste (?sekme=kayitlar). Formlar sağdan açılan tek panelde.

const PAGE_SIZE = 20;

type PeriodMode = 'month' | 'custom';
type FinanceTab = 'ozet' | 'kayitlar' | 'tekrarlayanlar';
const TABS: FinanceTab[] = ['ozet', 'kayitlar', 'tekrarlayanlar'];

/** Sağ panelin içeriği; aynı anda tek panel. */
type Panel =
    | { kind: 'entry'; type: FinanceEntryType; entry: FinanceEntry | null }
    | { kind: 'recurring'; type: FinanceEntryType; recurring: FinanceRecurring | null; draft?: RecurringDraft }
    | { kind: 'pending'; pending: FinancePending }
    | { kind: 'categories' };

function toIso(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** Ayın ilk ve son günü (offset: bu aydan kaç ay ileri/geri). */
function monthRange(offset: number): { from: string; to: string; label: string } {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    const end = new Date(start.getFullYear(), start.getMonth() + 1, 0);
    return { from: toIso(start), to: toIso(end), label: `${formatMonth(start)} ${start.getFullYear()}` };
}

const money = (value: number) => `${formatPrice(value)} ₺`;

export default function FinancePage() {
    const [searchParams, setSearchParams] = useSearchParams();
    const tabParam = searchParams.get('sekme') as FinanceTab | null;
    const tab: FinanceTab = tabParam && TABS.includes(tabParam) ? tabParam : 'ozet';
    // Sekme değişince adres yenilenir (push): geri tuşu önceki sekmeye döner, yenilemede sekme kalır.
    const changeTab = (value: string) => {
        if (value === tab) return;
        setSearchParams(value === 'ozet' ? {} : { sekme: value });
    };

    const [mode, setMode] = useState<PeriodMode>('month');
    const [monthOffset, setMonthOffset] = useState(0);
    const month = monthRange(monthOffset);
    const [custom, setCustom] = useState<{ from: string; to: string }>(() => ({ from: month.from, to: toIso(new Date()) }));
    const period = mode === 'month' ? { from: month.from, to: month.to } : custom;
    const customInvalid = mode === 'custom' && (!custom.from || !custom.to || custom.from > custom.to);

    const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
    const [categoryFilter, setCategoryFilter] = useState('');
    const [page, setPage] = useState(1);

    const [report, setReport] = useState<FinanceReport | null>(null);
    const [entries, setEntries] = useState<FinanceEntryPage | null>(null);
    const [categories, setCategories] = useState<FinanceCategory[]>([]);
    const [pending, setPending] = useState<FinancePending[]>([]);
    const [recurring, setRecurring] = useState<FinanceRecurring[]>([]);

    const [panel, setPanel] = useState<Panel | null>(null);
    const [panelDirty, setPanelDirty] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<FinanceEntry | null>(null);
    const [deleting, setDeleting] = useState(false);
    const [skipTarget, setSkipTarget] = useState<FinancePending | null>(null);
    const [skipping, setSkipping] = useState(false);

    const periodKey = `${period.from}|${period.to}`;
    const listKey = `${periodKey}|${typeFilter}|${categoryFilter}|${page}`;

    const loadCategories = async () => setCategories(await financeService.getCategories());
    const loadPending = async () => setPending(await financeService.getPending());

    // Tekrarlayan kalemlerin bugüne kadarki vadeleri, sayfa açılırken "bekleyenler" isteğiyle üretilir (catch-up).
    // Rapor ve liste o istek bitmeden yüklenmez ki otomatik yazılan kayıtlar ilk görünümde olsun. Hata engellemez.
    const syncRef = useRef<Promise<void> | null>(null);
    const ensureSynced = () => (syncRef.current ??= loadPending().catch(err => { console.error(err); }));

    // Rapor ve kategoriler dönemle; liste dönem + süzgeç + sayfayla yüklenir.
    const reportLoad = useLoader(async () => {
        await ensureSynced();
        if (customInvalid) return;
        const [r] = await Promise.all([financeService.getReport(period.from, period.to), categories.length ? null : loadCategories()]);
        setReport(r);
    }, periodKey);

    const listLoad = useLoader(async () => {
        await ensureSynced();
        if (customInvalid) return;
        setEntries(await financeService.getEntries({
            from: period.from,
            to: period.to,
            type: typeFilter === 'expense' ? FinanceEntryType.Gider : typeFilter === 'income' ? FinanceEntryType.Gelir : undefined,
            categoryId: categoryFilter || undefined,
            pageNumber: page,
            pageSize: PAGE_SIZE,
        }));
    }, listKey);

    const recurringLoad = useLoader(async () => {
        await ensureSynced();
        setRecurring(await financeService.getRecurring());
    });

    const refreshAll = async () => {
        await Promise.all([
            reportLoad.reload(),
            listLoad.reload(),
            recurringLoad.reload(),
            loadCategories().catch(() => { /* liste eskisiyle kalır */ }),
            loadPending().catch(() => { /* şerit eskisiyle kalır */ }),
        ]);
    };

    const changePeriod = (next: () => void) => { setPage(1); next(); };

    const openPanel = (next: Panel) => { setPanelDirty(false); setPanel(next); };
    const closePanel = () => { setPanel(null); setPanelDirty(false); };
    const onPanelSaved = () => { closePanel(); void refreshAll(); };

    const remove = async () => {
        if (!deleteTarget) return;
        setDeleting(true);
        try {
            await financeService.removeEntry(deleteTarget.id);
            toast.success('Kayıt silindi.');
            setDeleteTarget(null);
            await refreshAll();
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Kayıt silinemedi.'));
        } finally {
            setDeleting(false);
        }
    };

    const skip = async () => {
        if (!skipTarget) return;
        setSkipping(true);
        try {
            await financeService.skipPending(skipTarget.id);
            toast.success('Vade atlandı.');
            setSkipTarget(null);
            void refreshAll();
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Vade atlanamadı.'));
        } finally {
            setSkipping(false);
        }
    };

    // Yeni kayıtta önerilen tarih: bugün dönemin içindeyse bugün, değilse dönemin son günü.
    const today = toIso(new Date());
    const defaultDate = today >= period.from && today <= period.to ? today : period.to;

    const addEntry = (type: FinanceEntryType) => openPanel({ kind: 'entry', type, entry: null });
    const addRecurring = () => openPanel({ kind: 'recurring', type: FinanceEntryType.Gider, recurring: null });
    const confirmPending = (p: FinancePending) => openPanel({ kind: 'pending', pending: p });

    const entryCount = report ? report.expenseCount + report.incomeCount : undefined;
    const recurringCount = recurringLoad.status === 'ready' ? recurring.length : undefined;

    return (
        <div className="space-y-5">
            <PageHeader
                title="Gelir & Gider"
                actions={
                    <>
                        <Button variant="ghost" size="icon-lg" aria-label="Kategoriler" title="Kategoriler" className="text-muted-foreground"
                            onClick={() => openPanel({ kind: 'categories' })}>
                            <RbSliders aria-hidden="true" />
                        </Button>
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="primary" size="lg">
                                    <RbPlus aria-hidden="true" />Ekle<ChevronDown aria-hidden="true" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" sideOffset={6} className="w-56">
                                <DropdownMenuItem onSelect={() => addEntry(FinanceEntryType.Gider)} className="min-h-11 cursor-pointer gap-2.5">
                                    <RbExpense aria-hidden="true" />Gider
                                </DropdownMenuItem>
                                <DropdownMenuItem onSelect={() => addEntry(FinanceEntryType.Gelir)} className="min-h-11 cursor-pointer gap-2.5">
                                    <RbIncome aria-hidden="true" />Gelir
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onSelect={addRecurring} className="min-h-11 cursor-pointer gap-2.5">
                                    <Repeat aria-hidden="true" />Tekrarlayan kalem
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </>
                }
            />

            {/* Dönem: ay seçici (varsayılan bu ay) ya da özel aralık. */}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-2" role="group" aria-label="Dönem">
                {mode === 'month' ? (
                    <>
                        <div className="flex items-center gap-1">
                            <Button variant="ghost" size="icon-lg" aria-label="Önceki ay" onClick={() => changePeriod(() => setMonthOffset(o => o - 1))}>
                                <ChevronLeft aria-hidden="true" />
                            </Button>
                            <span className="min-w-36 text-center text-body font-semibold capitalize text-foreground" aria-live="polite">{month.label}</span>
                            <Button variant="ghost" size="icon-lg" aria-label="Sonraki ay" onClick={() => changePeriod(() => setMonthOffset(o => o + 1))} disabled={monthOffset >= 0}>
                                <ChevronRight aria-hidden="true" />
                            </Button>
                        </div>
                        {monthOffset !== 0 && (
                            <Button variant="link" onClick={() => changePeriod(() => setMonthOffset(0))}>Bu ay</Button>
                        )}
                        <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />
                        <Button variant="ghost" onClick={() => changePeriod(() => setMode('custom'))}>
                            <RbCalendar aria-hidden="true" />Özel aralık
                        </Button>
                    </>
                ) : (
                    <>
                        <DateInput size="sm" aria-label="Başlangıç tarihi" value={custom.from} max={custom.to || undefined}
                            onChange={v => changePeriod(() => setCustom(c => ({ ...c, from: v })))} />
                        <span className="text-muted-foreground" aria-hidden="true">–</span>
                        <DateInput size="sm" aria-label="Bitiş tarihi" value={custom.to} min={custom.from || undefined}
                            onChange={v => changePeriod(() => setCustom(c => ({ ...c, to: v })))} />
                        <Button variant="link" className="ml-1" onClick={() => changePeriod(() => setMode('month'))}>Aya dön</Button>
                        {customInvalid && <p role="alert" className="w-full text-label text-rb-red">Başlangıç bitişten sonra olamaz.</p>}
                    </>
                )}
            </div>

            <FinancePendingStrip pending={pending} onConfirm={confirmPending} onSkip={setSkipTarget} />

            <Tabs value={tab} onValueChange={changeTab} className="gap-5">
                <TabsList
                    variant="line"
                    aria-label="Gelir & Gider bölümleri"
                    className="w-full justify-start border-b border-border group-data-horizontal/tabs:h-auto [&>[data-slot=tabs-trigger]]:h-10 [&>[data-slot=tabs-trigger]]:flex-none"
                >
                    <TabsTrigger value="ozet" className="px-3 text-body">Özet</TabsTrigger>
                    <TabsTrigger value="kayitlar" className="px-3 text-body">
                        Kayıtlar{entryCount !== undefined && <span className="tabular-nums text-muted-foreground">{entryCount}</span>}
                    </TabsTrigger>
                    <TabsTrigger value="tekrarlayanlar" className="px-3 text-body">
                        Tekrarlayanlar{recurringCount !== undefined && <span className="tabular-nums text-muted-foreground">{recurringCount}</span>}
                    </TabsTrigger>
                </TabsList>

                <TabsContent value="ozet">
                    <FinanceSummaryTab report={report} load={reportLoad} />
                </TabsContent>
                <TabsContent value="kayitlar">
                    <FinanceEntriesTab
                        entries={entries}
                        load={listLoad}
                        report={report}
                        categories={categories}
                        typeFilter={typeFilter}
                        categoryFilter={categoryFilter}
                        page={page}
                        onTypeFilterChange={t => { setPage(1); setCategoryFilter(''); setTypeFilter(t); }}
                        onCategoryFilterChange={c => { setPage(1); setCategoryFilter(c); }}
                        onPageChange={setPage}
                        onAdd={() => addEntry(FinanceEntryType.Gider)}
                        onEdit={item => openPanel({ kind: 'entry', type: item.type, entry: item })}
                        onDelete={setDeleteTarget}
                    />
                </TabsContent>
                <TabsContent value="tekrarlayanlar">
                    <FinanceRecurringTab
                        items={recurring}
                        load={recurringLoad}
                        pending={pending}
                        today={today}
                        onAdd={addRecurring}
                        onEdit={item => openPanel({ kind: 'recurring', type: item.type, recurring: item })}
                        onConfirmPending={confirmPending}
                        onSkipPending={setSkipTarget}
                        onChanged={() => void refreshAll()}
                    />
                </TabsContent>
            </Tabs>

            {panel && (
                <FinanceSheet onClose={closePanel} dirty={panelDirty}>
                    {panel.kind === 'entry' ? (
                        <FinanceEntryForm
                            key={panel.entry?.id ?? `new-${panel.type}`}
                            type={panel.type}
                            entry={panel.entry}
                            categories={categories}
                            defaultDate={defaultDate}
                            onClose={closePanel}
                            onSaved={onPanelSaved}
                            onDirtyChange={setPanelDirty}
                            onSwitchToRecurring={draft => openPanel({ kind: 'recurring', type: draft.type, recurring: null, draft })}
                        />
                    ) : panel.kind === 'recurring' ? (
                        <FinanceRecurringForm
                            key={panel.recurring?.id ?? 'new'}
                            type={panel.type}
                            recurring={panel.recurring}
                            draft={panel.draft}
                            categories={categories}
                            today={today}
                            onClose={closePanel}
                            onSaved={onPanelSaved}
                            onDirtyChange={setPanelDirty}
                        />
                    ) : panel.kind === 'pending' ? (
                        <FinancePendingConfirmForm
                            key={panel.pending.id}
                            pending={panel.pending}
                            recurring={recurring.find(r => r.id === panel.pending.recurringId) ?? null}
                            categories={categories}
                            onClose={closePanel}
                            onSaved={onPanelSaved}
                            onSkip={() => { const p = panel.pending; closePanel(); setSkipTarget(p); }}
                            onDirtyChange={setPanelDirty}
                        />
                    ) : (
                        <FinanceCategoriesPanel
                            categories={categories}
                            onClose={closePanel}
                            onChanged={refreshAll}
                            onDirtyChange={setPanelDirty}
                        />
                    )}
                </FinanceSheet>
            )}

            <AlertDialog open={deleteTarget !== null} onOpenChange={open => !open && !deleting && setDeleteTarget(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Kaydı sil</AlertDialogTitle>
                        <AlertDialogDescription>
                            {deleteTarget && `${formatDate(deleteTarget.date)} tarihli ${money(deleteTarget.amount)} ${financeTypeLabel(deleteTarget.type).toLowerCase()} kaydı (${deleteTarget.categoryName}) silinsin mi? Rapordan da düşer.`}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={deleting}>İptal</AlertDialogCancel>
                        <Button variant="danger" onClick={remove} loading={deleting}>Sil</Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <AlertDialog open={skipTarget !== null} onOpenChange={open => !open && !skipping && setSkipTarget(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Bu dönemi atla</AlertDialogTitle>
                        <AlertDialogDescription>
                            {skipTarget && `${formatDate(skipTarget.dueDate)} vadeli "${recurringLabel(skipTarget)}" için kayıt yazılmayacak. Sonraki vadeler etkilenmez.`}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={skipping}>Vazgeç</AlertDialogCancel>
                        <Button variant="primary" onClick={skip} loading={skipping}>Atla</Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}

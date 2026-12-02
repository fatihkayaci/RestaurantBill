import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { getApiErrorMessage } from '@/lib/apiError';
import { platformService } from '../api/platformService';
import type { BranchMembership, MembershipPlan } from '../api/types';
import { addDaysToDay, addMonthsToDay, dayEndIso, dayStartIso, fmtDate, toDateInput, todayInput } from '../lib/format';
import { PLAN_FALLBACK_LABELS } from '../lib/labels';
import { fieldClass, labelClass } from './PlatformUi';

const QUICK = [
    { label: '+1 ay', months: 1 },
    { label: '+3 ay', months: 3 },
    { label: '+1 yıl', months: 12 },
];

function QuickButtons({ base, onPick, value }: { base: string; onPick: (day: string) => void; value: string }) {
    return (
        <div className="flex flex-wrap gap-2">
            {QUICK.map(q => {
                const day = addMonthsToDay(base, q.months);
                return (
                    <button
                        key={q.label}
                        type="button"
                        onClick={() => onPick(day)}
                        aria-pressed={value === day}
                        className={`h-9 rounded-md border px-3 text-sm font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-8 ${value === day ? 'border-rb-accent bg-rb-accent-bg text-rb-accent' : 'border-border bg-card text-foreground hover:bg-muted'}`}
                    >
                        {q.label}
                    </button>
                );
            })}
        </div>
    );
}

function FormDialog({ open, onOpenChange, title, description, children, submitLabel, busy, disabled, onSubmit }: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    title: string;
    description?: ReactNode;
    children: ReactNode;
    submitLabel: string;
    busy: boolean;
    disabled?: boolean;
    onSubmit: () => void;
}) {
    return (
        <Dialog open={open} onOpenChange={next => { if (!busy) onOpenChange(next); }}>
            <DialogContent className="sm:max-w-md">
                <form
                    className="space-y-5"
                    onSubmit={(e: FormEvent) => { e.preventDefault(); onSubmit(); }}
                >
                    <DialogHeader>
                        <DialogTitle className="text-lg">{title}</DialogTitle>
                        {description && <DialogDescription>{description}</DialogDescription>}
                    </DialogHeader>
                    <div className="space-y-4">{children}</div>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>Vazgeç</Button>
                        <Button type="submit" variant="primary" disabled={busy || disabled}>{busy ? 'Kaydediliyor...' : submitLabel}</Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

/** Üyeliği uzat: yeni bitiş mevcut bitişten sonra olmalı. Süresi dolmuşsa hızlı seçimler bugünden sayılır. */
export function ExtendMembershipDialog({ membership, branchName, open, onOpenChange, onDone }: {
    membership: BranchMembership;
    branchName: string;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onDone: () => void;
}) {
    const currentEnd = toDateInput(membership.endDate);
    const today = todayInput();
    const base = currentEnd > today ? currentEnd : today;
    const minDay = addDaysToDay(currentEnd, 1);
    const [endDay, setEndDay] = useState(() => addMonthsToDay(base, 1));
    const [busy, setBusy] = useState(false);

    const submit = async () => {
        setBusy(true);
        try {
            await platformService.extendMembership(membership.id, dayEndIso(endDay));
            toast.success(`Üyelik ${fmtDate(dayEndIso(endDay))} tarihine uzatıldı`);
            onOpenChange(false);
            onDone();
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Üyelik uzatılamadı.'));
        } finally {
            setBusy(false);
        }
    };

    return (
        <FormDialog
            open={open}
            onOpenChange={onOpenChange}
            title="Üyeliği uzat"
            description={<>{branchName} · mevcut bitiş <strong className="text-foreground">{fmtDate(membership.endDate)}</strong></>}
            submitLabel="Uzat"
            busy={busy}
            disabled={!endDay || endDay < minDay}
            onSubmit={submit}
        >
            <div>
                <span className={labelClass}>Hızlı seçim{currentEnd < today ? ' (bugünden)' : ''}</span>
                <QuickButtons base={base} value={endDay} onPick={setEndDay} />
            </div>
            <div>
                <label htmlFor="extend-end" className={labelClass}>Yeni bitiş tarihi</label>
                <input id="extend-end" type="date" min={minDay} required className={fieldClass} value={endDay} onChange={e => setEndDay(e.target.value)} />
                <p className="mt-1.5 text-xs text-muted-foreground">Üyelik seçilen günün sonuna kadar geçerlidir.</p>
            </div>
        </FormDialog>
    );
}

let plansCache: Promise<MembershipPlan[]> | null = null;
function loadPlans() {
    if (!plansCache) plansCache = platformService.getMembershipPlans().catch(err => { plansCache = null; throw err; });
    return plansCache;
}

export function CreateMembershipDialog({ branchId, branchName, open, onOpenChange, onDone }: {
    branchId: string;
    branchName: string;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onDone: () => void;
}) {
    const [plans, setPlans] = useState<MembershipPlan[]>([]);
    const [planType, setPlanType] = useState('');
    const [startDay, setStartDay] = useState(todayInput);
    const [endDay, setEndDay] = useState(() => addMonthsToDay(todayInput(), 1));
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (!open) return;
        let ignore = false;
        loadPlans()
            .then(list => {
                if (ignore) return;
                setPlans(list);
                setPlanType(prev => prev || list[0]?.value || '');
            })
            .catch(() => {
                if (!ignore) toast.error('Plan listesi yüklenemedi.');
            });
        return () => { ignore = true; };
    }, [open]);

    const submit = async () => {
        setBusy(true);
        try {
            await platformService.createMembership(branchId, { planType, startDate: dayStartIso(startDay), endDate: dayEndIso(endDay) });
            toast.success('Üyelik başlatıldı');
            onOpenChange(false);
            onDone();
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Üyelik başlatılamadı.'));
        } finally {
            setBusy(false);
        }
    };

    return (
        <FormDialog
            open={open}
            onOpenChange={onOpenChange}
            title="Üyelik başlat"
            description={branchName}
            submitLabel="Başlat"
            busy={busy}
            disabled={!planType || !startDay || !endDay || endDay <= startDay}
            onSubmit={submit}
        >
            <div>
                <label htmlFor="membership-plan" className={labelClass}>Plan</label>
                <select id="membership-plan" required className={fieldClass} value={planType} onChange={e => setPlanType(e.target.value)}>
                    {plans.length === 0 && <option value="">Yükleniyor...</option>}
                    {plans.map(p => <option key={p.value} value={p.value}>{p.label || PLAN_FALLBACK_LABELS[p.value] || p.value}</option>)}
                </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
                <div>
                    <label htmlFor="membership-start" className={labelClass}>Başlangıç</label>
                    <input id="membership-start" type="date" required className={fieldClass} value={startDay} onChange={e => setStartDay(e.target.value)} />
                </div>
                <div>
                    <label htmlFor="membership-end" className={labelClass}>Bitiş</label>
                    <input id="membership-end" type="date" required min={startDay ? addDaysToDay(startDay, 1) : undefined} className={fieldClass} value={endDay} onChange={e => setEndDay(e.target.value)} />
                </div>
            </div>
            {startDay && (
                <div>
                    <span className={labelClass}>Süre</span>
                    <QuickButtons base={startDay} value={endDay} onPick={setEndDay} />
                </div>
            )}
        </FormDialog>
    );
}

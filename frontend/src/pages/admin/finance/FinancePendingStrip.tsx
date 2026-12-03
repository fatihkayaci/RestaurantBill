import { RbCalendarClock } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { recurringLabel, type FinancePending } from '@/features/finance/types';
import { formatDayShort, formatPrice } from '@/lib/format';

const money = (value: number) => `${formatPrice(value)} ₺`;

interface Props {
    pending: FinancePending[];
    onConfirm: (pending: FinancePending) => void;
    onSkip: (pending: FinancePending) => void;
}

// "Bekleyenler" şeridi: tutarı değişken tekrarlayan kalemlerin (elektrik, su…) onay bekleyen vadeleri, her sekmede üstte.
// Onaylanana kadar rapora girmez. Onayla: sağ panelde tutar düzeltilir; Atla: "bu dönem yok".
export default function FinancePendingStrip({ pending, onConfirm, onSkip }: Props) {
    if (pending.length === 0) return null;
    return (
        <section aria-labelledby="finance-pending-title" className="rounded-xl border border-rb-amber/40 bg-rb-amber-bg/40 px-4 py-2">
            <h2 id="finance-pending-title" className="flex items-center gap-2 py-1 text-label font-semibold text-foreground">
                <RbCalendarClock className="size-4 shrink-0 text-rb-amber" aria-hidden="true" />
                Bekleyenler · {pending.length} kalem onay bekliyor
                <span className="hidden font-normal text-muted-foreground sm:inline">· onaylanana kadar rapora girmez</span>
            </h2>
            <ul className="divide-y divide-border/70">
                {pending.map(p => (
                    <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5">
                        <p className="min-w-0 flex-1 basis-56 truncate text-body text-foreground">
                            <span className="font-semibold">{recurringLabel(p)}</span>
                            <span className="text-muted-foreground"> · tahmini </span>
                            <span className="tabular-nums">{money(p.estimatedAmount)}</span>
                            <span className="text-muted-foreground"> · vade </span>
                            <time dateTime={p.dueDate} className="tabular-nums">{formatDayShort(p.dueDate)}</time>
                            {p.branchName && <span className="text-muted-foreground"> · {p.branchName}</span>}
                        </p>
                        <div className="ml-auto flex shrink-0 items-center gap-1">
                            <Button variant="ghost" size="sm" onClick={() => onSkip(p)} aria-label={`${recurringLabel(p)}: bu dönemi atla`}>Atla</Button>
                            <Button variant="secondary" size="sm" onClick={() => onConfirm(p)} aria-label={`${recurringLabel(p)}: tutarı gir ve onayla`}>Onayla</Button>
                        </div>
                    </li>
                ))}
            </ul>
        </section>
    );
}

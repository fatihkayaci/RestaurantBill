import { Link } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import type { ErrorGroup } from '../api/types';
import { fmtRelative, truncate } from '../lib/format';
import { SOURCE_LABELS, SOURCE_STYLE } from '../lib/labels';
import { Pill } from './PlatformUi';

// Kısa hata listesi (genel bakış, müşteri detayı). Satır hata detayına gider.
export default function ErrorGroupList({ errors, now, emptyText = 'Kayıtlı hata yok.' }: {
    errors: ErrorGroup[];
    now: number;
    emptyText?: string;
}) {
    if (errors.length === 0) {
        return (
            <p className="flex items-center gap-2.5 px-4 py-8 text-sm text-muted-foreground sm:px-5">
                <CheckCircle2 className="h-4 w-4 text-rb-green" aria-hidden="true" />
                {emptyText}
            </p>
        );
    }
    return (
        <ul className="divide-y divide-border">
            {errors.map(e => (
                <li key={e.id}>
                    <Link to={`/platform/errors/${e.id}`} className="block px-4 py-3 transition-colors hover:bg-[var(--pf-row-hover)] focus-visible:bg-[var(--pf-row-hover)] focus-visible:outline-none sm:px-5">
                        <div className="flex items-start justify-between gap-3">
                            <p className="min-w-0 text-sm font-medium leading-5 text-foreground">{truncate(e.message, 110)}</p>
                            <span className="shrink-0 text-[13px] font-semibold tabular-nums text-foreground">{e.count.toLocaleString('tr-TR')}×</span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                            <Pill className={SOURCE_STYLE[e.source]}>{SOURCE_LABELS[e.source]}</Pill>
                            {e.path && <span className="break-all font-mono">{e.method ? `${e.method} ` : ''}{e.path}</span>}
                            {e.companyName && <span>· {e.companyName}</span>}
                            <span>· {fmtRelative(e.lastSeenAt, now)}</span>
                            {e.isResolved && <Pill dot className="bg-rb-green-bg text-rb-green">Çözüldü</Pill>}
                        </div>
                    </Link>
                </li>
            ))}
        </ul>
    );
}

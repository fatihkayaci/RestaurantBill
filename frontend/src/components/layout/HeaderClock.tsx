import { useEffect, useState } from 'react';
import { formatDateWeekday, formatTime } from '@/lib/format';

export default function HeaderClock({ large = false }: { large?: boolean }) {
    const [now, setNow] = useState(new Date());

    useEffect(() => {
        const id = setInterval(() => setNow(new Date()), 30_000);
        return () => clearInterval(id);
    }, []);

    return (
        <div className="hidden lg:flex flex-col items-end gap-0.5">
            <span className={`font-serif font-bold leading-none tabular-nums text-sidebar-foreground ${large ? 'text-heading' : 'text-title'}`}>
                {formatTime(now)}
            </span>
            <span className="whitespace-nowrap text-xs text-sidebar-foreground/60">
                {formatDateWeekday(now)}
            </span>
        </div>
    );
}

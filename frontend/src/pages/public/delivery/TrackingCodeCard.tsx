import { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { copyText } from '@/features/customerSite/tableIbanPayment';
import { cn } from '@/lib/utils';

// Takip sayfasında siparişin takip kodu ("K7QM-2XRP") ve "Kopyala": müşteri sayfayı kapatsa da kodla
// "Siparişimi takip et" sayfasından (/siparis/takip) döner.
export default function TrackingCodeCard({ code, className }: { code: string; className?: string }) {
    const [copied, setCopied] = useState(false);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
    useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

    const copy = async () => {
        if (!(await copyText(code))) return;
        setCopied(true);
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => setCopied(false), 2000);
    };

    return (
        <section aria-labelledby="takip-kodu" className={cn('flex flex-wrap items-center justify-between gap-4 rounded-[24px] bg-[var(--site-card)] px-5 py-5 sm:px-8 md:rounded-[36px] md:px-11', className)}>
            <div className="flex min-w-0 flex-col gap-1">
                <h2 id="takip-kodu" className="m-0 text-label font-extrabold text-[var(--site-sub)]">
                    Takip kodunuz: <span className="font-mono text-heading font-extrabold tracking-[0.12em] text-[var(--site-text)] md:text-display">{code}</span>
                </h2>
                <p className="m-0 text-label text-[var(--site-muted)]">Bu kodla siparişinizi daha sonra takip edebilirsiniz.</p>
            </div>
            <button type="button" onClick={copy}
                className="flex h-11 shrink-0 items-center gap-2 rounded-full bg-[var(--site-paper)] px-5 text-body font-extrabold text-[var(--site-on-paper)] transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--site-focus)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--site-card)]">
                {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
                {copied ? 'Kopyalandı' : 'Kopyala'}
            </button>
            <span role="status" className="sr-only">{copied ? 'Takip kodu kopyalandı' : ''}</span>
        </section>
    );
}

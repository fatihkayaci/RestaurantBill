import { AlertCircle, RotateCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface Props {
    message: string;
    onRetry?: () => void;
    retrying?: boolean;
    className?: string;
}

// Garson ekranının ince hata şeridi: ui/page-state InlineError ile aynı görünüm, ama "Tekrar dene" dokunmatik boyda
// (44 px). Ortak InlineError'ın düğmesi panel boyunda (32 px) olduğu için garsonda bu yerel kopya kullanılır.
export default function TouchInlineError({ message, onRetry, retrying, className }: Props) {
    return (
        <div role="alert" className={cn('flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-xl border border-rb-red/30 bg-rb-red-bg px-4 py-2', className)}>
            <p className="flex min-w-0 items-center gap-2 text-body text-foreground">
                <AlertCircle className="size-4 shrink-0 text-rb-red" aria-hidden="true" />
                {message}
            </p>
            {onRetry && (
                <Button variant="secondary" onClick={onRetry} loading={retrying} className="h-11 rounded-xl px-3.5">
                    {!retrying && <RotateCw aria-hidden="true" />}
                    Tekrar dene
                </Button>
            )}
        </div>
    );
}

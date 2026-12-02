import { Download } from 'lucide-react';
import { CopyButton } from './PlatformUi';

// Kurtarma kodları: bir kez gösterilir; kopyala / indir.
export default function RecoveryCodesView({ codes }: { codes: string[] }) {
    const text = codes.join('\n');
    const download = () => {
        const blob = new Blob([`Sophram platform paneli kurtarma kodları\nHer kod yalnızca bir kez kullanılabilir.\n\n${text}\n`], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'sophram-kurtarma-kodlari.txt';
        a.click();
        URL.revokeObjectURL(url);
    };
    return (
        <div className="space-y-3">
            <ol className="grid grid-cols-2 gap-2 rounded-xl border border-border bg-muted/40 p-4 font-mono text-sm text-foreground">
                {codes.map(code => <li key={code} className="tabular-nums tracking-wider">{code}</li>)}
            </ol>
            <div className="flex flex-wrap gap-2">
                <CopyButton text={text} label="Kodları kopyala" />
                <button
                    type="button"
                    onClick={download}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-foreground hover:bg-muted"
                >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Dosya olarak indir
                </button>
            </div>
        </div>
    );
}

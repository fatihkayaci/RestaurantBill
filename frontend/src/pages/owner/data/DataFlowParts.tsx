import { useState, type ReactNode } from 'react';
import { AlertTriangle, ArrowRight, Check, Download } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { getApiErrorMessage } from '@/lib/apiError';
import { getSession, startSession } from '@/lib/auth';
import { authService } from '@/features/auth/api/authService';
import { dataManagementService } from '@/features/dataManagement/api/dataManagementService';
import { toggle, type BranchDeletionPreview, type DeletionBlocker, type DataBranch, type DataOption, type DataSelection } from '@/features/dataManagement/types';

// "Verileri sil" akışlarının ortak parçaları. Sade: az söz, kırmızı yalnızca son düğmede.

/** Seçim grubunun başlığı (Şubeler, Veriler, Ayarlar): Field etiketiyle aynı görünüm. */
export const groupLabelClass = 'text-xs font-semibold tracking-widest uppercase text-muted-foreground';

/** Akış içindeki hata satırı. */
export function FlowError({ children }: { children: ReactNode }) {
    return <p role="alert" className="text-body text-rb-red">{children}</p>;
}

export function StepLabel({ step, total, title }: { step: number; total: number; title: string }) {
    return (
        <p className="text-label font-semibold text-muted-foreground">
            Adım {step} / {total} · <span className="text-foreground">{title}</span>
        </p>
    );
}

interface CheckRowProps {
    checked: boolean;
    onChange: (checked: boolean) => void;
    label: string;
    hint?: string;
}

export function CheckRow({ checked, onChange, label, hint }: CheckRowProps) {
    return (
        <label className="flex cursor-pointer items-start gap-3 rounded-lg px-3 py-2.5 hover:bg-muted/60 has-[input:focus-visible]:ring-3 has-[input:focus-visible]:ring-ring/50">
            <input
                type="checkbox"
                checked={checked}
                onChange={e => onChange(e.target.checked)}
                className="mt-0.5 size-4 shrink-0 accent-rb-gold"
            />
            <span className="min-w-0">
                <span className="block text-body text-foreground">{label}</span>
                {hint && <span className="mt-0.5 block text-xs text-muted-foreground">{hint}</span>}
            </span>
        </label>
    );
}

export function OptionList({ options, selected, onChange, showHints }: {
    options: DataOption[];
    selected: string[];
    onChange: (next: string[]) => void;
    showHints?: boolean;
}) {
    return (
        // Geniş ekranda iki sütun: çizgiler gap-px + kenarlık rengindeki zeminden gelir; tek sayıda seçenekte son satır
        // iki sütunu kaplar ki boş gri hücre kalmasın.
        <div className="grid gap-px overflow-hidden rounded-xl border border-border bg-border md:grid-cols-2">
            {options.map(o => (
                <div key={o.key} className="bg-card md:last:odd:col-span-2">
                    <CheckRow
                        checked={selected.includes(o.key)}
                        onChange={on => onChange(toggle(selected, o.key, on))}
                        label={o.label}
                        hint={showHints ? o.description : undefined}
                    />
                </div>
            ))}
        </div>
    );
}

/** Şirketin tek şubesi varsa hiç gösterilmez (seçim o şubedir). */
export function BranchPicker({ branches, selected, onChange }: {
    branches: DataBranch[];
    selected: string[];
    onChange: (next: string[]) => void;
}) {
    if (branches.length <= 1) return null;
    return (
        <div className="space-y-2">
            <p className={groupLabelClass}>Şubeler</p>
            <div className="rounded-xl border border-border divide-y divide-border">
                {branches.map(b => (
                    <CheckRow key={b.id} checked={selected.includes(b.id)} onChange={on => onChange(toggle(selected, b.id, on))} label={b.name} />
                ))}
            </div>
        </div>
    );
}

export function PreviewList({ branches, showBranchNames }: { branches: BranchDeletionPreview[]; showBranchNames: boolean }) {
    return (
        <div className="max-w-3xl space-y-3">
            {branches.map(b => (
                <div key={b.branchId} className="rounded-xl border border-border">
                    {showBranchNames && <p className="border-b border-border px-4 py-2.5 text-body font-semibold text-foreground">{b.branchName}</p>}
                    <div className="divide-y divide-border">
                        {b.groups.map(g => (
                            <div key={g.key} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-baseline sm:justify-between">
                                <p className="text-body text-foreground">
                                    {g.label}
                                    {g.dateFiltered && <span className="ml-1.5 text-xs text-muted-foreground">(seçilen tarihten eski)</span>}
                                </p>
                                <p className="text-label text-muted-foreground tabular-nums">
                                    {g.lines.map(l => `${l.count} ${l.label.toLocaleLowerCase('tr-TR')}`).join(' · ')}
                                </p>
                            </div>
                        ))}
                    </div>
                </div>
            ))}
        </div>
    );
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'warn' | 'block'; children: ReactNode }) {
    return (
        <div className={cn(
            'flex gap-2.5 rounded-xl border px-4 py-3 text-body',
            tone === 'info' && 'border-border bg-muted/50 text-foreground',
            tone === 'warn' && 'border-rb-amber/40 bg-rb-amber-bg text-foreground',
            tone === 'block' && 'border-rb-red/30 bg-rb-red-bg text-foreground',
        )}>
            {tone !== 'info' && <AlertTriangle className={cn('mt-0.5 size-4 shrink-0', tone === 'block' ? 'text-rb-red' : 'text-rb-amber')} aria-hidden="true" />}
            <div className="min-w-0 space-y-1">{children}</div>
        </div>
    );
}

// Silme engelleri ve açık işler: her biri ne kaldığını söyler; çözülebilecek olan, o şubenin ilgili sayfasına götürür.
// Başka şube (ya da "Tümü") açıksa önce o şubeye geçilir; token kapsamı değiştiği için sayfa baştan yüklenir.
// tone 'block': kesin engel (kırmızı). tone 'warn': açık iş uyarısı (amber), yine de silinebilir.
export function BlockerList({ blockers, tone = 'block', title, children }: {
    blockers: DeletionBlocker[];
    tone?: 'block' | 'warn';
    title?: string;
    children?: ReactNode;
}) {
    const navigate = useNavigate();
    const [going, setGoing] = useState<string | null>(null);

    const go = async (b: DeletionBlocker) => {
        if (!b.link || going) return;
        const session = getSession();
        if (session && !session.isCompanyScope && session.restaurantId === b.branchId) {
            navigate(b.link);
            return;
        }
        setGoing(b.message);
        try {
            startSession(await authService.switchBranch(b.branchId));
            window.location.assign(b.link);
        } catch (err) {
            setGoing(null);
            toast.error(getApiErrorMessage(err, 'Şubeye geçilemedi.'));
        }
    };

    return (
        <Notice tone={tone}>
            <p className="font-semibold">{title ?? 'Şu an silinemez'}</p>
            {children}
            <ul className="space-y-2 pt-1">
                {blockers.map(b => (
                    <li key={b.message}>
                        {b.link ? (
                            <button type="button" disabled={going !== null} onClick={() => void go(b)}
                                className={cn(
                                    'group flex min-h-11 w-full items-center justify-between gap-3 rounded-lg border bg-card/70 px-3 py-2 text-left transition-colors hover:bg-card focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60',
                                    tone === 'block' ? 'border-rb-red/25 hover:border-rb-red/50' : 'border-rb-amber/40 hover:border-rb-amber/70',
                                )}>
                                <span className="min-w-0">
                                    <span className="block text-foreground">{b.message}</span>
                                    <span className="block text-label font-semibold text-muted-foreground">
                                        {going === b.message ? 'Açılıyor...' : `Detaya gitmek için tıklayın · ${b.linkLabel ?? 'Aç'}`}
                                    </span>
                                </span>
                                <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                            </button>
                        ) : (
                            <p>{b.message}</p>
                        )}
                    </li>
                ))}
            </ul>
        </Notice>
    );
}

export function ExportButton({ selection, label = 'CSV olarak indir' }: { selection: DataSelection; label?: string }) {
    const [busy, setBusy] = useState(false);
    const download = async () => {
        setBusy(true);
        try {
            await dataManagementService.exportCsv(selection);
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Dosya hazırlanamadı.'));
        } finally {
            setBusy(false);
        }
    };
    return (
        <Button variant="secondary" size="lg" onClick={download} loading={busy} className="px-4">
            {!busy && <Download aria-hidden="true" />}
            {busy ? 'Hazırlanıyor...' : label}
        </Button>
    );
}

export function SecondaryButton({ onClick, children, disabled }: { onClick: () => void; children: ReactNode; disabled?: boolean }) {
    return (
        <Button variant="secondary" size="lg" onClick={onClick} disabled={disabled} className="px-4">
            {children}
        </Button>
    );
}

export function PrimaryButton({ onClick, children, disabled }: { onClick: () => void; children: ReactNode; disabled?: boolean }) {
    return (
        <Button variant="primary" size="lg" onClick={onClick} disabled={disabled} className="px-5">
            {children}
        </Button>
    );
}

function sameName(a: string, b: string) {
    const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLocaleLowerCase('tr-TR');
    return norm(a) === norm(b);
}

/** Son adım: restoran adı ve şifre. Kırmızı düğme yalnızca burada. */
export function ConfirmStep({ companyName, actionLabel, busy, error, onBack, onConfirm }: {
    companyName: string;
    actionLabel: string;
    busy: boolean;
    error: string | null;
    onBack: () => void;
    onConfirm: (restaurantName: string, password: string) => void;
}) {
    const [name, setName] = useState('');
    const [password, setPassword] = useState('');
    const ready = sameName(name, companyName) && password.length > 0 && !busy;

    return (
        <form
            className="max-w-md space-y-4"
            onSubmit={e => { e.preventDefault(); if (ready) onConfirm(name, password); }}
        >
            <Field
                id="confirm-name"
                label="Restoranın adını yazın"
                hint={<>Yazmanız gereken: <span className="font-medium text-foreground">{companyName}</span></>}
            >
                <Input value={name} onChange={e => setName(e.target.value)} placeholder={companyName} autoComplete="off" />
            </Field>
            <Field id="confirm-password" label="Şifreniz">
                <Input type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" />
            </Field>
            {error && <FlowError>{error}</FlowError>}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <SecondaryButton onClick={onBack} disabled={busy}>Geri</SecondaryButton>
                <Button type="submit" variant="danger" size="lg" disabled={!ready} loading={busy} className="px-5 font-semibold">
                    {busy ? 'İşleniyor...' : actionLabel}
                </Button>
            </div>
        </form>
    );
}

export function DoneStep({ title, children, onClose }: { title: string; children?: ReactNode; onClose: () => void }) {
    return (
        <div className="space-y-4">
            <div className="flex items-center gap-2.5">
                <span className="flex size-8 items-center justify-center rounded-full bg-rb-green-bg">
                    <Check className="size-4 text-rb-green" aria-hidden="true" />
                </span>
                <p className="text-body font-semibold text-foreground">{title}</p>
            </div>
            {children}
            <PrimaryButton onClick={onClose}>Tamam</PrimaryButton>
        </div>
    );
}

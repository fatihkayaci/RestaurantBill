import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { KeyRound, LockKeyhole } from 'lucide-react';
import { RbUser } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { getApiErrorMessage } from '@/lib/apiError';
import { platformAuthService } from '@/features/platform/api/platformService';
import { usePlatformAuth } from '@/features/platform/auth/platformAuthContext';
import { Card, InfoRow, fieldClass, labelClass } from '@/features/platform/components/PlatformUi';
import RecoveryCodesView from '@/features/platform/components/RecoveryCodesView';
import { fmtDateTime } from '@/features/platform/lib/format';

const MIN_PASSWORD = 12;

export default function AccountTab() {
    const { admin } = usePlatformAuth();
    const [recoveryOpen, setRecoveryOpen] = useState(false);

    return (
        <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Hesap bilgileri" icon={RbUser} tone="indigo" bodyClassName="py-2">
                <dl className="divide-y divide-border">
                    <InfoRow label="Ad">{admin?.name ?? '—'}</InfoRow>
                    <InfoRow label="E-posta">{admin?.email ?? '—'}</InfoRow>
                    <InfoRow label="Son giriş"><span className="tabular-nums">{fmtDateTime(admin?.lastLoginAt)}</span></InfoRow>
                    <InfoRow label="Son giriş IP">{admin?.lastLoginIp ? <span className="font-mono text-xs">{admin.lastLoginIp}</span> : '—'}</InfoRow>
                </dl>
            </Card>

            <ChangePasswordCard />

            <Card title="Kurtarma kodları" icon={KeyRound} tone="amber">
                <p className="max-w-[60ch] text-sm leading-6 text-muted-foreground">
                    Doğrulama uygulamanıza erişemediğinizde kurtarma koduyla giriş yapabilirsiniz. Yeni kodlar üretildiğinde eskileri geçersiz olur.
                </p>
                <Button className="mt-4" variant="outline" onClick={() => setRecoveryOpen(true)}>
                    <KeyRound aria-hidden="true" />Kodları yenile
                </Button>
            </Card>

            {recoveryOpen && <RegenerateRecoveryDialog onClose={() => setRecoveryOpen(false)} />}
        </div>
    );
}

function ChangePasswordCard() {
    const [current, setCurrent] = useState('');
    const [next, setNext] = useState('');
    const [confirm, setConfirm] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const tooShort = next.length > 0 && next.length < MIN_PASSWORD;
    const mismatch = confirm.length > 0 && next !== confirm;

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setError(null);
        if (next.length < MIN_PASSWORD || next !== confirm) return;
        setBusy(true);
        try {
            await platformAuthService.changePassword(current, next);
            toast.success('Şifre değiştirildi. Diğer cihazlardaki oturumlar kapatıldı.');
            setCurrent(''); setNext(''); setConfirm('');
        } catch (err) {
            setError(getApiErrorMessage(err, 'Şifre değiştirilemedi.'));
        } finally {
            setBusy(false);
        }
    };

    return (
        <Card title="Şifre değiştir" icon={LockKeyhole} tone="violet">
            <form onSubmit={submit} className="space-y-3">
                <div>
                    <label htmlFor="pw-current" className={labelClass}>Mevcut şifre</label>
                    <input id="pw-current" type="password" autoComplete="current-password" required className={fieldClass} value={current} onChange={e => setCurrent(e.target.value)} />
                </div>
                <div>
                    <label htmlFor="pw-new" className={labelClass}>Yeni şifre</label>
                    <input id="pw-new" type="password" autoComplete="new-password" required minLength={MIN_PASSWORD} aria-invalid={tooShort} className={fieldClass} value={next} onChange={e => setNext(e.target.value)} />
                    <p className={`mt-1 text-xs ${tooShort ? 'text-rb-red' : 'text-muted-foreground'}`}>En az {MIN_PASSWORD} karakter.</p>
                </div>
                <div>
                    <label htmlFor="pw-confirm" className={labelClass}>Yeni şifre (tekrar)</label>
                    <input id="pw-confirm" type="password" autoComplete="new-password" required aria-invalid={mismatch} className={fieldClass} value={confirm} onChange={e => setConfirm(e.target.value)} />
                    {mismatch && <p className="mt-1 text-xs text-rb-red">Şifreler eşleşmiyor.</p>}
                </div>
                {error && <p role="alert" className="text-sm text-rb-red">{error}</p>}
                <p className="text-xs text-muted-foreground">Değişiklikten sonra diğer cihazlardaki oturumlar kapanır.</p>
                <Button type="submit" variant="primary" disabled={busy || !current || next.length < MIN_PASSWORD || next !== confirm}>
                    {busy ? 'Kaydediliyor...' : 'Şifreyi değiştir'}
                </Button>
            </form>
        </Card>
    );
}

function RegenerateRecoveryDialog({ onClose }: { onClose: () => void }) {
    const [code, setCode] = useState('');
    const [codes, setCodes] = useState<string[] | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
            const res = await platformAuthService.regenerateRecoveryCodes(code);
            setCodes(res.recoveryCodes);
        } catch (err) {
            setError(getApiErrorMessage(err, 'Kodlar yenilenemedi.'));
        } finally {
            setBusy(false);
        }
    };

    return (
        <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle className="text-lg">{codes ? 'Yeni kurtarma kodları' : 'Kurtarma kodlarını yenile'}</DialogTitle>
                    <DialogDescription>
                        {codes
                            ? 'Eski kodlar artık geçersiz. Bu kodlar yalnızca şimdi gösterilir; güvenli bir yere kaydedin.'
                            : 'Onay için doğrulama uygulamanızdaki 6 haneli kodu girin.'}
                    </DialogDescription>
                </DialogHeader>
                {codes ? (
                    <>
                        <RecoveryCodesView codes={codes} />
                        <DialogFooter>
                            <Button variant="primary" onClick={onClose}>Kaydettim, kapat</Button>
                        </DialogFooter>
                    </>
                ) : (
                    <form onSubmit={submit} className="space-y-4">
                        <input
                            autoFocus
                            aria-label="6 haneli kod"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            maxLength={6}
                            className={`${fieldClass} h-12 text-center font-mono text-xl tracking-[0.4em]`}
                            value={code}
                            onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        />
                        {error && <p role="alert" className="text-sm text-rb-red">{error}</p>}
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>Vazgeç</Button>
                            <Button type="submit" variant="primary" disabled={busy || code.length !== 6}>{busy ? 'Yenileniyor...' : 'Yenile'}</Button>
                        </DialogFooter>
                    </form>
                )}
            </DialogContent>
        </Dialog>
    );
}

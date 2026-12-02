import { useState, type FormEvent, type ReactNode } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { isAxiosError } from 'axios';
import { QRCodeSVG } from 'qrcode.react';
import { AlertCircle, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import sophramLogo from '@/assets/sophram-logo-yazisiz.svg';
import { Button } from '@/components/ui/button';
import { getApiErrorMessage } from '@/lib/apiError';
import { platformAuthService } from '@/features/platform/api/platformService';
import type { VerifyResponse } from '@/features/platform/api/types';
import { usePlatformAuth } from '@/features/platform/auth/platformAuthContext';
import { CopyButton, fieldClass, labelClass } from '@/features/platform/components/PlatformUi';
import RecoveryCodesView from '@/features/platform/components/RecoveryCodesView';

type Step =
    | { kind: 'credentials' }
    | { kind: 'setup'; challenge: string; otpauthUri: string; secret: string }
    | { kind: 'verify'; challenge: string }
    | { kind: 'recovery'; session: VerifyResponse };

// Yalnızca panel içi adreslere dönülür (açık yönlendirme olmasın).
function safeReturn(value: string | null) {
    return value && value.startsWith('/platform') && !value.startsWith('/platform/login') ? value : '/platform';
}

const groupSecret = (secret: string) => secret.replace(/\s+/g, '').match(/.{1,4}/g)?.join(' ') ?? secret;

export default function PlatformLoginPage() {
    const { status, signIn } = usePlatformAuth();
    const navigate = useNavigate();
    const [params] = useSearchParams();
    const returnTo = safeReturn(params.get('returnTo'));

    const [step, setStep] = useState<Step>({ kind: 'credentials' });
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [code, setCode] = useState('');
    const [useRecovery, setUseRecovery] = useState(false);
    const [recoveryCode, setRecoveryCode] = useState('');
    const [saved, setSaved] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    if (status === 'authenticated' && step.kind !== 'recovery') {
        return <Navigate to={returnTo} replace />;
    }

    const restart = (message: string) => {
        setStep({ kind: 'credentials' });
        setCode('');
        setRecoveryCode('');
        setUseRecovery(false);
        setError(message);
    };

    const submitCredentials = async (e: FormEvent) => {
        e.preventDefault();
        setError(null);
        setBusy(true);
        try {
            const res = await platformAuthService.login(email.trim(), password);
            setPassword('');
            if (res.twoFactorSetupRequired) {
                const setup = await platformAuthService.setupTwoFactor(res.challengeToken);
                setStep({ kind: 'setup', challenge: res.challengeToken, ...setup });
            } else {
                setStep({ kind: 'verify', challenge: res.challengeToken });
            }
            setCode('');
        } catch (err) {
            setError(getApiErrorMessage(err, 'Giriş yapılamadı. Bağlantınızı kontrol edip tekrar deneyin.'));
        } finally {
            setBusy(false);
        }
    };

    const submitCode = async (e: FormEvent) => {
        e.preventDefault();
        if (step.kind !== 'setup' && step.kind !== 'verify') return;
        setError(null);
        setBusy(true);
        try {
            const res = await platformAuthService.verify(
                useRecovery && step.kind === 'verify'
                    ? { challengeToken: step.challenge, recoveryCode: recoveryCode.trim() }
                    : { challengeToken: step.challenge, code },
            );
            if (res.recoveryCodes && res.recoveryCodes.length > 0) {
                setStep({ kind: 'recovery', session: res });
            } else {
                signIn(res);
                navigate(returnTo, { replace: true });
            }
        } catch (err) {
            // Doğrulama adımı 5 dk geçerli, tek kullanımlık: süresi dolduysa baştan.
            if (isAxiosError(err) && err.response?.status === 401) {
                restart(getApiErrorMessage(err, 'Doğrulama süresi doldu. Lütfen yeniden giriş yapın.'));
            } else {
                setError(getApiErrorMessage(err, 'Kod doğrulanamadı.'));
            }
        } finally {
            setBusy(false);
        }
    };

    const finishRecovery = () => {
        if (step.kind !== 'recovery') return;
        signIn(step.session);
        navigate(returnTo, { replace: true });
    };

    const codeInput = (
        <div>
            <label htmlFor="platform-code" className={labelClass}>6 haneli kod</label>
            <input
                id="platform-code"
                autoFocus
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                className={`${fieldClass} h-12 text-center font-mono text-xl tracking-[0.4em]`}
                value={code}
                onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                required
            />
        </div>
    );

    let content: ReactNode;
    if (step.kind === 'credentials') {
        content = (
            <form onSubmit={submitCredentials} className="space-y-4">
                <Heading icon={Lock} title="Platform paneli girişi" text="Yalnızca Sophram yöneticileri içindir." />
                <div>
                    <label htmlFor="platform-email" className={labelClass}>E-posta</label>
                    <input id="platform-email" type="email" autoComplete="username" autoFocus required className={fieldClass} value={email} onChange={e => setEmail(e.target.value)} />
                </div>
                <div>
                    <label htmlFor="platform-password" className={labelClass}>Şifre</label>
                    <input id="platform-password" type="password" autoComplete="current-password" required className={fieldClass} value={password} onChange={e => setPassword(e.target.value)} />
                </div>
                <ErrorText message={error} />
                <Button type="submit" variant="primary" size="lg" className="w-full font-semibold" disabled={busy}>
                    {busy ? 'Kontrol ediliyor...' : 'Devam et'}
                </Button>
            </form>
        );
    } else if (step.kind === 'setup') {
        content = (
            <form onSubmit={submitCode} className="space-y-4">
                <Heading icon={ShieldCheck} title="İki adımlı doğrulamayı kurun" text="Doğrulama uygulamasıyla (Google Authenticator, Microsoft Authenticator, 1Password vb.) QR kodu okutun, sonra uygulamanın verdiği 6 haneli kodu girin." />
                <div className="flex justify-center rounded-lg border border-border bg-white p-4">
                    <QRCodeSVG value={step.otpauthUri} size={176} marginSize={0} title="İki adımlı doğrulama QR kodu" />
                </div>
                <div>
                    <p className={labelClass}>QR okutamıyorsanız bu anahtarı elle girin</p>
                    <div className="flex items-center gap-2">
                        <code className="min-w-0 flex-1 break-all rounded-md border border-border bg-[var(--pf-head)] px-3 py-2 font-mono text-sm tracking-wider text-foreground">
                            {groupSecret(step.secret)}
                        </code>
                        <CopyButton text={step.secret.replace(/\s+/g, '')} />
                    </div>
                </div>
                {codeInput}
                <ErrorText message={error} />
                <Button type="submit" variant="primary" size="lg" className="w-full font-semibold" disabled={busy || code.length !== 6}>
                    {busy ? 'Doğrulanıyor...' : 'Doğrula ve kur'}
                </Button>
                <BackLink onClick={() => restart('')} />
            </form>
        );
    } else if (step.kind === 'verify') {
        content = (
            <form onSubmit={submitCode} className="space-y-4">
                <Heading
                    icon={useRecovery ? KeyRound : ShieldCheck}
                    title={useRecovery ? 'Kurtarma kodu' : 'Doğrulama kodu'}
                    text={useRecovery
                        ? 'Kurulumda kaydettiğiniz kurtarma kodlarından birini girin. Her kod bir kez kullanılabilir.'
                        : 'Doğrulama uygulamanızdaki 6 haneli kodu girin.'}
                />
                {useRecovery ? (
                    <div>
                        <label htmlFor="platform-recovery" className={labelClass}>Kurtarma kodu</label>
                        <input
                            id="platform-recovery"
                            autoFocus
                            autoComplete="off"
                            placeholder="xxxx-xxxx"
                            className={`${fieldClass} h-12 text-center font-mono text-lg tracking-widest`}
                            value={recoveryCode}
                            onChange={e => setRecoveryCode(e.target.value)}
                            required
                        />
                    </div>
                ) : codeInput}
                <ErrorText message={error} />
                <Button
                    type="submit"
                    variant="primary"
                    size="lg"
                    className="w-full font-semibold"
                    disabled={busy || (useRecovery ? recoveryCode.trim().length < 4 : code.length !== 6)}
                >
                    {busy ? 'Doğrulanıyor...' : 'Giriş yap'}
                </Button>
                <div className="flex items-center justify-between gap-2">
                    <BackLink onClick={() => restart('')} />
                    <button
                        type="button"
                        onClick={() => { setUseRecovery(v => !v); setError(null); }}
                        className="rounded text-sm font-medium text-rb-accent underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                        {useRecovery ? 'Doğrulama kodu kullan' : 'Kurtarma kodu kullan'}
                    </button>
                </div>
            </form>
        );
    } else {
        content = (
            <div className="space-y-4">
                <Heading icon={KeyRound} title="Kurtarma kodlarınızı kaydedin" text="Telefonunuza erişemezseniz bu kodlarla giriş yapabilirsiniz. Kodlar yalnızca şimdi gösterilir; güvenli bir yere kaydedin." />
                <RecoveryCodesView codes={step.session.recoveryCodes ?? []} />
                <label className="flex cursor-pointer items-start gap-2.5 rounded-md border border-border p-3 text-sm text-foreground transition-colors hover:bg-muted/60">
                    <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[var(--rb-accent)]" checked={saved} onChange={e => setSaved(e.target.checked)} />
                    Kurtarma kodlarını güvenli bir yere kaydettim.
                </label>
                <Button type="button" variant="primary" size="lg" className="w-full font-semibold" disabled={!saved} onClick={finishRecovery}>
                    Panele geç
                </Button>
            </div>
        );
    }

    return (
        <div className="flex min-h-screen items-center justify-center bg-background bg-[radial-gradient(ellipse_80%_55%_at_50%_0%,var(--pf-indigo-bg),transparent)] px-4 py-10">
            <div className="w-full max-w-[400px]">
                <div className="mb-7 flex items-center justify-center gap-2.5">
                    <img src={sophramLogo} alt="" className="h-10 w-auto" />
                    <div className="leading-none">
                        <p className="font-serif text-xl font-bold text-foreground">Sophram</p>
                        <p className="mt-1 inline-flex rounded bg-rb-accent-bg px-1.5 py-0.5 text-xs font-semibold text-rb-accent">Platform</p>
                    </div>
                </div>
                <div className="rounded-lg border border-border bg-card p-6 shadow-[var(--pf-shadow-raised)] sm:p-7">{content}</div>
            </div>
        </div>
    );
}

function Heading({ icon: Icon, title, text }: { icon: typeof Lock; title: string; text: string }) {
    return (
        <div className="pb-1">
            <span aria-hidden="true" className="mb-4 flex h-10 w-10 items-center justify-center rounded-md bg-rb-accent-bg text-rb-accent">
                <Icon className="h-5 w-5" />
            </span>
            <h1 className="text-lg font-semibold leading-6 text-foreground">{title}</h1>
            <p className="mt-1.5 text-sm leading-6 text-muted-foreground">{text}</p>
        </div>
    );
}

function ErrorText({ message }: { message: string | null }) {
    if (!message) return null;
    return (
        <p role="alert" className="flex items-start gap-2 rounded-md border border-rb-red/30 bg-rb-red-bg px-3 py-2.5 text-sm text-rb-red">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {message}
        </p>
    );
}

function BackLink({ onClick }: { onClick: () => void }) {
    return (
        <button type="button" onClick={onClick} className="rounded text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            Başka hesapla giriş yap
        </button>
    );
}

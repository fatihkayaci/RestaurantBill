import { useState, type FormEvent } from 'react';
import { isAxiosError } from 'axios';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Check, CircleAlert } from 'lucide-react';
import { RbPhone } from '@/components/icons';
import { publicDeliveryService } from '@/features/delivery/api/publicDeliveryService';
import { loadRecentOrders, rememberOrder, type RecentDeliveryOrder } from '@/features/delivery/deliveryCart';
import {
    TRACKING_CODE_LENGTH, compactTrackingCode, formatTrackingCodeInput, trackingPath,
} from '@/features/delivery/trackingCode';
import { getApiErrorMessage } from '@/lib/apiError';
import { cn } from '@/lib/utils';
import { SiteShell, SiteStatus } from './site/SiteChrome';
import { SitePage } from './site/SiteFrame';
import { serif } from './site/siteParts';
import { telHref } from './site/siteTheme';
import { restaurantName, useSite } from './site/useSite';

const NOT_FOUND = 'Bu takip koduyla sipariş bulunamadı.';
const TOO_MANY = 'Çok fazla deneme yaptınız. Lütfen birkaç dakika sonra tekrar deneyin.';

// /siparis/takip ("Siparişimi takip et"): sayfayı kapatan müşteri onay ekranındaki, SMS/e-postadaki ya da telefonda
// okunan takip koduyla ("K7QM-2XRP") siparişinin takip sayfasına (/siparis/takip/:token) döner. Altında bu cihazdan
// verilmiş son siparişler listelenir (çoğu müşteri kod yazmadan buradan ulaşır).
export default function DeliveryOrderLookupPage() {
    const { site, error } = useSite();
    const navigate = useNavigate();
    const [recent] = useState<RecentDeliveryOrder[]>(() => loadRecentOrders());
    const [code, setCode] = useState('');
    const [sending, setSending] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);

    if (!site) return <SiteShell><SiteStatus error={error} /></SiteShell>;

    const name = restaurantName(site);
    const codeLength = compactTrackingCode(code).length;

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        if (sending) return;
        if (codeLength !== TRACKING_CODE_LENGTH) {
            setFormError(`Takip kodunu (${TRACKING_CODE_LENGTH} karakter) eksiksiz girin.`);
            return;
        }
        setSending(true);
        setFormError(null);
        try {
            const found = await publicDeliveryService.findByCode(compactTrackingCode(code));
            rememberOrder({ token: found.token, number: found.number, code: formatTrackingCodeInput(code), createdAt: new Date().toISOString() });
            navigate(trackingPath(found.token));
        } catch (err) {
            setFormError(isAxiosError(err) && err.response?.status === 429 ? TOO_MANY : getApiErrorMessage(err, NOT_FOUND));
            setSending(false);
        }
    };

    return (
        <SitePage site={site} current="siparis">
            <main className="mx-auto flex w-full max-w-[720px] flex-1 flex-col gap-4 px-2 pb-6 pt-4 leading-normal text-[var(--site-text)] sm:px-4">
                <section aria-labelledby="takip-baslik" className="flex flex-col gap-6 rounded-[24px] bg-[var(--site-card)] px-5 py-8 sm:px-10 md:rounded-[36px] md:py-12">
                    <div className="flex flex-col gap-3">
                        <span className="text-xs font-extrabold uppercase tracking-[0.24em] text-[var(--site-muted)]">{name} · Paket sipariş</span>
                        <h1 id="takip-baslik" className={cn(serif, 'm-0 text-[clamp(32px,8vw,52px)] font-extrabold leading-[0.95] tracking-[-0.02em]')}>
                            Siparişimi <em className="font-semibold italic text-[var(--site-terracotta-text)]">takip et.</em>
                        </h1>
                        <p className="m-0 max-w-[480px] text-body leading-relaxed text-[var(--site-sub)]">
                            Sipariş verdiğinizde gösterilen ya da size iletilen takip kodunu girin; siparişinizin durumu açılır.
                        </p>
                    </div>

                    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
                        <label htmlFor="takip-kod" className="text-label font-extrabold">Takip kodu</label>
                        <input
                            id="takip-kod"
                            value={code}
                            onChange={e => { setCode(formatTrackingCodeInput(e.target.value)); setFormError(null); }}
                            placeholder="K7QM-2XRP"
                            autoComplete="off"
                            autoCapitalize="characters"
                            autoCorrect="off"
                            spellCheck={false}
                            maxLength={TRACKING_CODE_LENGTH + 1}
                            aria-describedby="takip-kod-ipucu"
                            aria-invalid={formError ? true : undefined}
                            className="h-[60px] w-full rounded-[18px] border border-[var(--site-border-strong)] bg-[var(--site-bg)] px-5 font-mono text-heading font-bold uppercase tracking-[0.12em] text-[var(--site-text)] placeholder:font-semibold placeholder:text-[var(--site-muted)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--site-focus)] aria-[invalid=true]:border-[var(--site-error)]"
                        />
                        <div className="flex items-center justify-between gap-3 text-label text-[var(--site-muted)]">
                            <p id="takip-kod-ipucu" className="m-0">{TRACKING_CODE_LENGTH} karakter; harfler ve rakamlar (0, O, 1, I, L kullanılmaz).</p>
                            <span aria-hidden="true" className="shrink-0 font-bold tabular-nums">
                                {codeLength === TRACKING_CODE_LENGTH && <Check className="mr-1 inline h-3.5 w-3.5 align-[-2px]" strokeWidth={3} />}
                                {codeLength}/{TRACKING_CODE_LENGTH}
                            </span>
                        </div>

                        {formError && (
                            <p role="alert" className="m-0 flex items-start gap-2.5 rounded-[18px] border border-[var(--site-error-line)] bg-[var(--site-error-bg)] p-3.5 text-body font-semibold text-[var(--site-error)]">
                                <CircleAlert className="mt-px h-4 w-4 shrink-0" aria-hidden="true" />
                                {formError}
                            </p>
                        )}

                        <button
                            type="submit"
                            disabled={sending}
                            className="mt-1 flex h-[56px] w-full items-center justify-center gap-2 rounded-full bg-[var(--site-paper)] text-body font-extrabold text-[var(--site-on-paper)] transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--site-focus)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--site-card)] disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            {sending ? (
                                <>
                                    <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" />
                                    Aranıyor…
                                </>
                            ) : (
                                <>Siparişimi bul<ArrowRight className="h-4 w-4" aria-hidden="true" /></>
                            )}
                        </button>
                        {site.phone && (
                            <p className="m-0 flex flex-wrap items-center gap-x-1.5 text-label text-[var(--site-sub)]">
                                Kodunuzu bulamadınız mı?
                                <a href={telHref(site.phone)} className="inline-flex min-h-11 items-center gap-1.5 rounded-sm font-extrabold text-[var(--site-text)] underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--site-focus)]">
                                    <RbPhone className="h-3.5 w-3.5" aria-hidden="true" />Restoranı arayın · <span className="tabular-nums">{site.phone}</span>
                                </a>
                            </p>
                        )}
                    </form>
                </section>

                {recent.length > 0 && (
                    <section aria-labelledby="takip-cihaz" className="flex flex-col gap-3 rounded-[24px] bg-[var(--site-card)] px-5 py-6 sm:px-10 md:rounded-[36px]">
                        <h2 id="takip-cihaz" className="m-0 text-xs font-extrabold uppercase tracking-[0.2em] text-[var(--site-muted)]">Bu cihazdan verilen siparişler</h2>
                        <ul className="m-0 flex list-none flex-col gap-2 p-0">
                            {recent.map(o => (
                                <li key={o.token}>
                                    <Link to={trackingPath(o.token)}
                                        className="flex min-h-12 items-center justify-between gap-3 rounded-[16px] bg-[var(--site-bg)] px-4 py-2 text-body text-[var(--site-text)] no-underline hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--site-focus)]">
                                        <span className="min-w-0">
                                            <span className="font-extrabold tabular-nums">#{o.number}</span>
                                            <span className="text-[var(--site-sub)]"> · {new Date(o.createdAt).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })}</span>
                                            {o.code && <span className="font-mono text-label font-semibold tracking-[0.08em] text-[var(--site-sub)]"> · {o.code}</span>}
                                        </span>
                                        <span className="flex shrink-0 items-center gap-1 font-bold">Takip et<ArrowRight className="h-4 w-4" aria-hidden="true" /></span>
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </section>
                )}
            </main>
        </SitePage>
    );
}

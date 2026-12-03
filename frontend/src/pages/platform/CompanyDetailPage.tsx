import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { isAxiosError } from 'axios';
import { toast } from 'sonner';
import { ExternalLink, Mail, TriangleAlert, PauseCircle, PlayCircle, XCircle } from 'lucide-react';
import { RbBag, RbCalendarPlus, RbPhone, RbStore, RbTable, RbUser, RbUsers } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { PageError, PageLoading } from '@/components/ui/page-state';
import { getApiErrorMessage } from '@/lib/apiError';
import { ROOT_DOMAIN } from '@/lib/tenant';
import { platformService } from '@/features/platform/api/platformService';
import type { CompanyBranch, CompanyDetail } from '@/features/platform/api/types';
import ErrorGroupList from '@/features/platform/components/ErrorGroupList';
import { CreateMembershipDialog, ExtendMembershipDialog } from '@/features/platform/components/MembershipDialogs';
import {
    Card, CardLink, ConfirmDialog, fieldClass, IconBadge, InfoRow, labelClass, PageHeader, Pill,
} from '@/features/platform/components/PlatformUi';
import { useAsync, useNow } from '@/features/platform/lib/hooks';
import { daysUntil, fmtDate, fmtDateTime, fmtMoney, fmtNumber, fmtRelative } from '@/features/platform/lib/format';
import { MEMBERSHIP_STATUS_LABELS, MEMBERSHIP_STATUS_STYLE, PLAN_FALLBACK_LABELS } from '@/features/platform/lib/labels';

const DELETE_AFTER_DAYS = 30;

export default function PlatformCompanyDetailPage() {
    const { id = '' } = useParams();
    const now = useNow();
    const { data, error, loading, reload, refresh } = useAsync(`company:${id}`, () => platformService.getCompany(id));
    const [suspendOpen, setSuspendOpen] = useState(false);
    const [reason, setReason] = useState('');
    const [reactivateOpen, setReactivateOpen] = useState(false);

    const back = { to: '/platform/customers', label: 'Müşteriler' };

    if (!data || data.id !== id) {
        const notFound = isAxiosError(error) && error.response?.status === 404;
        return (
            <div className="space-y-6">
                <PageHeader title="Müşteri" back={back} />
                {error && !loading
                    ? <PageError title={notFound ? 'Müşteri bulunamadı' : undefined} message={notFound ? 'Silinmiş ya da adres hatalı olabilir.' : undefined} onRetry={notFound ? undefined : reload} />
                    : <PageLoading />}
            </div>
        );
    }

    const company: CompanyDetail = data;
    const closed = !!company.closedAt;
    const siteUrl = company.slug ? `https://${company.slug}.${ROOT_DOMAIN}` : null;

    const suspend = async () => {
        try {
            await platformService.suspendCompany(company.id, reason.trim() || undefined);
            toast.success('Hesap durduruldu');
            setReason('');
            void refresh();
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Hesap durdurulamadı.'));
            throw err;
        }
    };

    const reactivate = async () => {
        try {
            await platformService.reactivateCompany(company.id);
            toast.success('Hesap yeniden açıldı');
            void refresh();
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Hesap yeniden açılamadı.'));
            throw err;
        }
    };

    return (
        <div className="space-y-6">
            <PageHeader
                back={back}
                title={company.name}
                subtitle={
                    <span className="flex flex-wrap items-center gap-2">
                        {closed
                            ? <Pill dot className="bg-rb-red-bg text-rb-red">Hesap kapalı</Pill>
                            : <Pill dot className="bg-rb-green-bg text-rb-green">Açık</Pill>}
                        <span className="tabular-nums">Kayıt {fmtDate(company.createdAt)}</span>
                        {siteUrl && (
                            <a href={siteUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-mono text-[13px] text-rb-accent underline-offset-4 hover:underline">
                                {company.slug}.{ROOT_DOMAIN}
                                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            </a>
                        )}
                    </span>
                }
                actions={closed ? (
                    <Button variant="success" onClick={() => setReactivateOpen(true)}>
                        <PlayCircle aria-hidden="true" />Yeniden aç
                    </Button>
                ) : (
                    <Button variant="danger-ghost" onClick={() => setSuspendOpen(true)}>
                        <PauseCircle aria-hidden="true" />Hesabı durdur
                    </Button>
                )}
            />

            {closed && (
                <div role="status" className="rounded-lg border border-rb-red/30 bg-rb-red-bg px-4 py-3 text-sm leading-6 text-foreground">
                    Hesap {fmtDateTime(company.closedAt)} tarihinde kapatıldı.
                    {company.deletionScheduledAt && <> Veriler <strong>{fmtDate(company.deletionScheduledAt)}</strong> tarihinde kalıcı olarak silinecek ({fmtRelative(company.deletionScheduledAt, now)}).</>}
                    {' '}Silinmeden önce yeniden açılabilir.
                </div>
            )}

            <div className="grid gap-4 lg:grid-cols-3">
                <Card title="Sahip" icon={RbUser} tone="teal" bodyClassName="py-2">
                    {company.owner ? (
                        <dl className="divide-y divide-border">
                            <InfoRow label="Ad">{company.owner.name ?? '—'}</InfoRow>
                            <InfoRow label="Telefon">
                                {company.owner.phone
                                    ? <a href={`tel:${company.owner.phone.replace(/\s+/g, '')}`} className="inline-flex items-center gap-1.5 tabular-nums text-rb-accent underline-offset-4 hover:underline"><RbPhone className="h-3.5 w-3.5" aria-hidden="true" />{company.owner.phone}</a>
                                    : '—'}
                            </InfoRow>
                            <InfoRow label="E-posta">
                                {company.owner.email
                                    ? <a href={`mailto:${company.owner.email}`} className="inline-flex items-center gap-1.5 break-all text-rb-accent underline-offset-4 hover:underline"><Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />{company.owner.email}</a>
                                    : '—'}
                            </InfoRow>
                        </dl>
                    ) : <p className="py-3 text-sm text-muted-foreground">Sahip bilgisi yok.</p>}
                </Card>

                <Card
                    title="Son hatalar"
                    icon={TriangleAlert}
                    tone="rose"
                    className="lg:col-span-2"
                    bodyClassName="p-0"
                    actions={<CardLink to={`/platform/errors?status=all&customer=${company.id}`}>Tümü</CardLink>}
                >
                    <ErrorGroupList errors={company.recentErrors} now={now} emptyText="Bu müşteride kayıtlı hata yok." />
                </Card>
            </div>

            <section className="space-y-3">
                <h2 className="flex items-baseline gap-2 text-base font-semibold text-foreground">
                    Şubeler <span className="text-sm font-medium tabular-nums text-muted-foreground">({company.branches.length})</span>
                </h2>
                {company.branches.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-border px-5 py-8 text-center text-sm text-muted-foreground">Şube yok.</p>
                ) : (
                    <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
                        {company.branches.map(branch => (
                            <BranchCard key={branch.id} branch={branch} now={now} onChanged={() => void refresh()} />
                        ))}
                    </div>
                )}
            </section>

            <ConfirmDialog
                open={suspendOpen}
                onOpenChange={setSuspendOpen}
                danger
                title="Hesabı durdur"
                confirmLabel="Hesabı durdur"
                onConfirm={suspend}
                description={
                    <>
                        <p><strong className="text-foreground">{company.name}</strong> hesabı kapatılır: personel giriş yapamaz, restoran sitesi ve QR menü kapanır.</p>
                        <p>Hesap {DELETE_AFTER_DAYS} gün içinde yeniden açılmazsa bütün verileri <strong className="text-foreground">kalıcı olarak silinir</strong>.</p>
                    </>
                }
            >
                <div>
                    <label htmlFor="suspend-reason" className={labelClass}>Açıklama (isteğe bağlı)</label>
                    <textarea
                        id="suspend-reason"
                        rows={3}
                        maxLength={500}
                        className={`${fieldClass} h-auto py-2`}
                        placeholder="Ör. ödeme yapılmadı, sahip talep etti"
                        value={reason}
                        onChange={e => setReason(e.target.value)}
                    />
                </div>
            </ConfirmDialog>

            <ConfirmDialog
                open={reactivateOpen}
                onOpenChange={setReactivateOpen}
                title="Hesabı yeniden aç"
                confirmLabel="Yeniden aç"
                onConfirm={reactivate}
                description={<p><strong className="text-foreground">{company.name}</strong> hesabı yeniden açılır ve planlanan silme iptal edilir.</p>}
            />
        </div>
    );
}

function BranchCard({ branch, now, onChanged }: { branch: CompanyBranch; now: number; onChanged: () => void }) {
    const [extendOpen, setExtendOpen] = useState(false);
    const [createOpen, setCreateOpen] = useState(false);
    const [cancelOpen, setCancelOpen] = useState(false);
    const m = branch.membership;
    const days = m ? daysUntil(m.endDate) : null;

    const cancel = async () => {
        if (!m) return;
        try {
            await platformService.cancelMembership(m.id);
            toast.success('Üyelik iptal edildi');
            onChanged();
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Üyelik iptal edilemedi.'));
            throw err;
        }
    };

    return (
        <article className="flex min-w-0 flex-col rounded-lg border border-border bg-card shadow-[var(--pf-shadow)]">
            <header className="flex min-h-12 items-center gap-2 border-b border-border px-4 py-2 sm:px-5">
                <IconBadge icon={RbStore} tone="teal" size="sm" />
                <h3 className="truncate text-sm font-semibold text-foreground">{branch.name}</h3>
            </header>

            <dl className="grid grid-cols-2 gap-x-4 gap-y-4 px-4 py-4 text-sm sm:px-5">
                <Metric icon={RbUsers} label="Personel" value={fmtNumber(branch.staffCount)} />
                <Metric icon={RbTable} label="Masa" value={fmtNumber(branch.tableCount)} />
                <Metric icon={RbBag} label="Sipariş (30 gün)" value={fmtNumber(branch.ordersLast30Days)} />
                <Metric label="Ciro (30 gün)" value={fmtMoney(branch.revenueLast30Days)} />
                <div className="col-span-2 border-t border-border pt-3 text-[13px] text-muted-foreground">
                    Son sipariş: <span className="text-foreground" title={branch.lastOrderAt ? fmtDateTime(branch.lastOrderAt) : undefined}>{fmtRelative(branch.lastOrderAt, now, 'hiç yok')}</span>
                </div>
            </dl>

            <div className="mt-auto border-t border-border bg-[var(--pf-head)] px-4 py-4 sm:px-5">
                {m ? (
                    <div className="space-y-3">
                        <div className="flex flex-wrap items-center gap-2 text-sm">
                            <span className="font-medium text-foreground">{PLAN_FALLBACK_LABELS[m.planType] ?? m.planType}</span>
                            <Pill dot className={MEMBERSHIP_STATUS_STYLE[m.status] ?? 'bg-rb-neutral-bg text-rb-neutral'}>{MEMBERSHIP_STATUS_LABELS[m.status] ?? m.status}</Pill>
                            {m.status === 'Active' && days !== null && days <= 7 && (
                                <Pill dot className={days <= 2 ? 'bg-rb-red-bg text-rb-red' : 'bg-rb-amber-bg text-rb-amber'}>{days <= 0 ? 'Bugün bitiyor' : `${days} gün kaldı`}</Pill>
                            )}
                        </div>
                        <p className="text-[13px] tabular-nums text-muted-foreground">{fmtDate(m.startDate)} – {fmtDate(m.endDate)}</p>
                        <div className="flex flex-wrap gap-2">
                            {m.status !== 'Cancelled' && (
                                <Button size="sm" variant="primary" onClick={() => setExtendOpen(true)}>
                                    <RbCalendarPlus aria-hidden="true" />Uzat
                                </Button>
                            )}
                            {m.status === 'Active' && (
                                <Button size="sm" variant="danger-ghost" onClick={() => setCancelOpen(true)}>
                                    <XCircle aria-hidden="true" />İptal et
                                </Button>
                            )}
                            {m.status === 'Cancelled' && (
                                <Button size="sm" variant="primary" onClick={() => setCreateOpen(true)}>
                                    <RbCalendarPlus aria-hidden="true" />Yeni üyelik başlat
                                </Button>
                            )}
                        </div>
                    </div>
                ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm text-muted-foreground">Üyelik yok</span>
                        <Button size="sm" variant="primary" onClick={() => setCreateOpen(true)}>
                            <RbCalendarPlus aria-hidden="true" />Üyelik başlat
                        </Button>
                    </div>
                )}
            </div>

            {m && extendOpen && (
                <ExtendMembershipDialog membership={m} branchName={branch.name} open onOpenChange={setExtendOpen} onDone={onChanged} />
            )}
            {createOpen && (
                <CreateMembershipDialog branchId={branch.id} branchName={branch.name} open onOpenChange={setCreateOpen} onDone={onChanged} />
            )}
            {m && (
                <ConfirmDialog
                    open={cancelOpen}
                    onOpenChange={setCancelOpen}
                    danger
                    title="Üyeliği iptal et"
                    confirmLabel="İptal et"
                    onConfirm={cancel}
                    description={<p><strong className="text-foreground">{branch.name}</strong> şubesinin üyeliği hemen iptal edilir. Daha sonra yeni üyelik başlatılabilir.</p>}
                />
            )}
        </article>
    );
}

function Metric({ label, value, icon: Icon }: { label: string; value: string; icon?: typeof RbUsers }) {
    return (
        <div>
            <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                {Icon && <Icon className="h-3.5 w-3.5" aria-hidden="true" />}{label}
            </dt>
            <dd className="mt-1 text-lg font-semibold leading-6 tracking-[-0.01em] tabular-nums text-foreground">{value}</dd>
        </div>
    );
}

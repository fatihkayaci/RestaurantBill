import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { RbUserPlus, RbUsers } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { getApiErrorMessage } from '@/lib/apiError';
import { platformService } from '@/features/platform/api/platformService';
import type { PlatformAdmin } from '@/features/platform/api/types';
import { usePlatformAuth } from '@/features/platform/auth/platformAuthContext';
import { ConfirmDialog, DataTable, Pill, fieldClass, labelClass, type Column } from '@/features/platform/components/PlatformUi';
import { useAsync, useNow } from '@/features/platform/lib/hooks';
import { fmtDate, fmtDateTime, fmtRelative } from '@/features/platform/lib/format';

const MIN_PASSWORD = 12;

export default function AdminsTab() {
    const { admin: me } = usePlatformAuth();
    const now = useNow();
    const { data, error, loading, reload, refresh } = useAsync('admins', platformService.getAdmins);
    const [addOpen, setAddOpen] = useState(false);
    const [target, setTarget] = useState<PlatformAdmin | null>(null);

    const toggle = async () => {
        if (!target) return;
        try {
            if (target.isActive) {
                await platformService.deactivateAdmin(target.id);
                toast.success(`${target.name} devre dışı bırakıldı`);
            } else {
                await platformService.activateAdmin(target.id);
                toast.success(`${target.name} etkinleştirildi`);
            }
            await refresh();
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'İşlem yapılamadı.'));
            throw err;
        }
    };

    const columns: Column<PlatformAdmin>[] = [
        {
            key: 'name',
            header: 'Yönetici',
            cell: a => (
                <div>
                    <p className="font-medium text-foreground">{a.name}{a.id === me?.id && <span className="ml-1.5 text-xs font-normal text-muted-foreground">(siz)</span>}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">{a.email}</p>
                </div>
            ),
        },
        {
            key: 'status',
            header: 'Durum',
            cell: a => a.isActive
                ? <Pill dot className="bg-rb-green-bg text-rb-green">Etkin</Pill>
                : <Pill dot className="bg-rb-neutral-bg text-rb-neutral">Devre dışı</Pill>,
        },
        {
            key: '2fa',
            header: 'İki adımlı doğrulama',
            cell: a => a.twoFactorEnabled
                ? <Pill dot className="bg-rb-green-bg text-rb-green">Kurulu</Pill>
                : <Pill dot className="bg-rb-amber-bg text-rb-amber">İlk girişte kurulacak</Pill>,
        },
        { key: 'login', header: 'Son giriş', cell: a => <span className="whitespace-nowrap" title={fmtDateTime(a.lastLoginAt)}>{fmtRelative(a.lastLoginAt, now, 'Hiç')}</span> },
        { key: 'created', header: 'Eklenme', cell: a => <span className="whitespace-nowrap tabular-nums text-muted-foreground">{fmtDate(a.createdAt)}</span> },
        {
            key: 'actions',
            header: <span className="sr-only">İşlem</span>,
            className: 'text-right',
            cell: a => a.id === me?.id ? null : (
                <Button size="sm" variant={a.isActive ? 'danger-ghost' : 'outline'} onClick={() => setTarget(a)}>
                    {a.isActive ? 'Devre dışı bırak' : 'Etkinleştir'}
                </Button>
            ),
        },
    ];

    return (
        <div className="space-y-3">
            <div className="flex justify-end">
                <Button variant="primary" onClick={() => setAddOpen(true)}><RbUserPlus aria-hidden="true" />Yönetici ekle</Button>
            </div>
            <DataTable
                columns={columns}
                rows={data}
                rowKey={a => a.id}
                loading={loading}
                error={error}
                onRetry={reload}
                empty={{ icon: RbUsers, title: 'Yönetici yok' }}
                minWidth={860}
            />
            {addOpen && <AddAdminDialog onClose={() => setAddOpen(false)} onDone={() => void refresh()} />}
            <ConfirmDialog
                open={!!target}
                onOpenChange={open => { if (!open) setTarget(null); }}
                danger={target?.isActive}
                title={target?.isActive ? 'Yöneticiyi devre dışı bırak' : 'Yöneticiyi etkinleştir'}
                confirmLabel={target?.isActive ? 'Devre dışı bırak' : 'Etkinleştir'}
                onConfirm={toggle}
                description={target && (target.isActive
                    ? <p><strong className="text-foreground">{target.name}</strong> panele giriş yapamaz; açık oturumları kapatılır.</p>
                    : <p><strong className="text-foreground">{target.name}</strong> yeniden panele giriş yapabilir.</p>)}
            />
        </div>
    );
}

function AddAdminDialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
            await platformService.createAdmin({ name: name.trim(), email: email.trim(), password });
            toast.success('Yönetici eklendi');
            onDone();
            onClose();
        } catch (err) {
            setError(getApiErrorMessage(err, 'Yönetici eklenemedi.'));
        } finally {
            setBusy(false);
        }
    };

    return (
        <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}>
            <DialogContent className="sm:max-w-md">
                <form onSubmit={submit} className="space-y-5">
                    <DialogHeader>
                        <DialogTitle className="text-lg">Yönetici ekle</DialogTitle>
                        <DialogDescription>Yeni yönetici ilk girişinde iki adımlı doğrulamayı kurar. Şifreyi kendisine güvenli bir yoldan iletin.</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-3">
                        <div>
                            <label htmlFor="admin-name" className={labelClass}>Ad soyad</label>
                            <input id="admin-name" required autoFocus className={fieldClass} value={name} onChange={e => setName(e.target.value)} />
                        </div>
                        <div>
                            <label htmlFor="admin-email" className={labelClass}>E-posta</label>
                            <input id="admin-email" type="email" required autoComplete="off" className={fieldClass} value={email} onChange={e => setEmail(e.target.value)} />
                        </div>
                        <div>
                            <label htmlFor="admin-password" className={labelClass}>Geçici şifre</label>
                            <input id="admin-password" type="password" required minLength={MIN_PASSWORD} autoComplete="new-password" className={fieldClass} value={password} onChange={e => setPassword(e.target.value)} />
                            <p className="mt-1 text-xs text-muted-foreground">En az {MIN_PASSWORD} karakter.</p>
                        </div>
                        {error && <p role="alert" className="text-sm text-rb-red">{error}</p>}
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={onClose} disabled={busy}>Vazgeç</Button>
                        <Button type="submit" variant="primary" disabled={busy || !name.trim() || !email.trim() || password.length < MIN_PASSWORD}>
                            {busy ? 'Ekleniyor...' : 'Ekle'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

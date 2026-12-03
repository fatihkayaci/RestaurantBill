import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Check, X } from 'lucide-react';
import { RbPencil, RbPlus, RbTrash } from '@/components/icons';
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ModalFooter, ModalHeader } from '@/components/ui/modal';
import { financeService } from '@/features/finance/api/financeService';
import { FINANCE_CATEGORY_NAME_MAX, FinanceEntryType, type FinanceCategory } from '@/features/finance/types';
import { getApiErrorMessage } from '@/lib/apiError';
import { sheetBodyClass } from './FinanceSheet';

interface Props {
    categories: FinanceCategory[];
    onClose: () => void;
    /** Ekleme, ad değişikliği ya da silme sonrası listeyi tazeler. */
    onChanged: () => Promise<void> | void;
    onDirtyChange: (dirty: boolean) => void;
}

const SECTIONS: { type: FinanceEntryType; title: string; placeholder: string }[] = [
    { type: FinanceEntryType.Gider, title: 'Gider kategorileri', placeholder: 'Yeni gider kategorisi' },
    { type: FinanceEntryType.Gelir, title: 'Gelir kategorileri', placeholder: 'Yeni gelir kategorisi' },
];

const subHeading = 'text-xs font-semibold tracking-widest uppercase text-muted-foreground';

// Kategori yönetimi: ekle, yeniden adlandır, sil. Silinen kategorinin eski kayıtları adıyla listede ve raporda kalır;
// yeni kayıtta seçilemez. Tür (gider/gelir) sonradan değişmez. Sağ panel içeriği.
export default function FinanceCategoriesPanel({ categories, onClose, onChanged, onDirtyChange }: Props) {
    const [newNames, setNewNames] = useState<Record<FinanceEntryType, string>>({ [FinanceEntryType.Gider]: '', [FinanceEntryType.Gelir]: '' });
    const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
    const [busy, setBusy] = useState<string | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<FinanceCategory | null>(null);

    const add = async (type: FinanceEntryType) => {
        const name = newNames[type].trim();
        if (!name) return;
        setBusy(`add-${type}`);
        try {
            await financeService.createCategory(type, name);
            setNewNames(n => ({ ...n, [type]: '' }));
            await onChanged();
            toast.success('Kategori eklendi.');
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Kategori eklenemedi.'));
        } finally {
            setBusy(null);
        }
    };

    const rename = async () => {
        if (!editing) return;
        const name = editing.name.trim();
        if (!name) return;
        setBusy(editing.id);
        try {
            await financeService.renameCategory(editing.id, name);
            setEditing(null);
            await onChanged();
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Kategori adı değiştirilemedi.'));
        } finally {
            setBusy(null);
        }
    };

    const remove = async () => {
        if (!deleteTarget) return;
        setBusy(deleteTarget.id);
        try {
            await financeService.removeCategory(deleteTarget.id);
            setDeleteTarget(null);
            await onChanged();
            toast.success('Kategori silindi.');
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Kategori silinemedi.'));
        } finally {
            setBusy(null);
        }
    };

    const dirty = editing !== null || Object.values(newNames).some(n => n.trim() !== '');
    useEffect(() => { onDirtyChange(dirty); }, [dirty, onDirtyChange]);

    return (
        <>
            <ModalHeader
                title="Kategoriler"
                description="Silinen kategorinin eski kayıtları adıyla listede ve raporda kalır."
                onClose={onClose}
            />
            <div className={sheetBodyClass}>
                {SECTIONS.map(section => {
                    const items = categories.filter(c => c.type === section.type);
                    const formId = `finance-category-add-${section.type}`;
                    return (
                        <section key={section.type} aria-labelledby={`${formId}-title`} className="space-y-2">
                            <h3 id={`${formId}-title`} className={subHeading}>{section.title}</h3>
                            <ul className="divide-y divide-border rounded-lg border border-border">
                                {items.length === 0 && <li className="px-3 py-3 text-label text-muted-foreground">Kategori yok.</li>}
                                {items.map(c => (
                                    <li key={c.id} className="flex min-h-12 items-center gap-2 px-3 py-1.5">
                                        {editing?.id === c.id ? (
                                            <form
                                                className="flex min-w-0 flex-1 items-center gap-1"
                                                onSubmit={e => { e.preventDefault(); void rename(); }}
                                            >
                                                <Input
                                                    aria-label={`${c.name} kategorisinin yeni adı`}
                                                    value={editing.name}
                                                    maxLength={FINANCE_CATEGORY_NAME_MAX}
                                                    onChange={e => setEditing({ id: c.id, name: e.target.value })}
                                                    autoFocus
                                                />
                                                <Button type="submit" variant="ghost" size="icon" aria-label="Adı kaydet" loading={busy === c.id} disabled={!editing.name.trim()}>
                                                    <Check aria-hidden="true" />
                                                </Button>
                                                <Button variant="ghost" size="icon" aria-label="Vazgeç" onClick={() => setEditing(null)} disabled={busy === c.id}>
                                                    <X aria-hidden="true" />
                                                </Button>
                                            </form>
                                        ) : (
                                            <>
                                                <span className="min-w-0 flex-1 truncate text-body text-foreground">{c.name}</span>
                                                {c.entryCount > 0 && (
                                                    <span className="shrink-0 text-label tabular-nums text-muted-foreground">{c.entryCount} kayıt</span>
                                                )}
                                                <Button variant="ghost" size="icon" aria-label={`${c.name} kategorisini yeniden adlandır`} className="text-muted-foreground"
                                                    onClick={() => setEditing({ id: c.id, name: c.name })} disabled={busy !== null}>
                                                    <RbPencil aria-hidden="true" />
                                                </Button>
                                                <Button variant="ghost" size="icon" aria-label={`${c.name} kategorisini sil`}
                                                    className="text-muted-foreground hover:bg-rb-red-bg hover:text-rb-red"
                                                    onClick={() => setDeleteTarget(c)} disabled={busy !== null}>
                                                    <RbTrash aria-hidden="true" />
                                                </Button>
                                            </>
                                        )}
                                    </li>
                                ))}
                            </ul>
                            <form className="flex items-center gap-2" onSubmit={e => { e.preventDefault(); void add(section.type); }}>
                                <Input
                                    aria-label={section.placeholder}
                                    placeholder={section.placeholder}
                                    maxLength={FINANCE_CATEGORY_NAME_MAX}
                                    value={newNames[section.type]}
                                    onChange={e => setNewNames(n => ({ ...n, [section.type]: e.target.value }))}
                                />
                                <Button type="submit" variant="secondary" loading={busy === `add-${section.type}`} disabled={!newNames[section.type].trim()}>
                                    <RbPlus aria-hidden="true" />Ekle
                                </Button>
                            </form>
                        </section>
                    );
                })}
            </div>
            <ModalFooter className="flex-row">
                <Button variant="secondary" size="lg" onClick={onClose} className="flex-1 max-sm:h-12 sm:flex-none">Kapat</Button>
            </ModalFooter>

            <AlertDialog open={deleteTarget !== null} onOpenChange={open => !open && busy === null && setDeleteTarget(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Kategoriyi sil</AlertDialogTitle>
                        <AlertDialogDescription>
                            "{deleteTarget?.name}" kategorisi silinsin mi?
                            {deleteTarget && deleteTarget.entryCount > 0
                                ? ` Bu kategorideki ${deleteTarget.entryCount} kayıt silinmez; adıyla listede ve raporda görünmeye devam eder.`
                                : ' Yeni kayıtlarda artık seçilemez.'}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={busy !== null}>İptal</AlertDialogCancel>
                        <Button variant="danger" onClick={remove} loading={deleteTarget !== null && busy === deleteTarget.id}>Sil</Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
}

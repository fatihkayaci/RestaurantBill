import { useEffect, useRef, useState } from 'react';
import { getApiErrorMessage } from '@/lib/apiError';
import { DateInput } from '@/components/ui/date-input';
import { Field } from '@/components/ui/field';
import { dataManagementService } from '@/features/dataManagement/api/dataManagementService';
import { clearDeleteDraft, readDeleteDraft, saveDeleteDraft } from '@/features/dataManagement/deleteDraft';
import { HISTORY_GROUPS, type DataOverview, type DataSelection, type DeletionBlocker, type DeletionPreview } from '@/features/dataManagement/types';
import {
    BlockerList, BranchPicker, ConfirmStep, DoneStep, ExportButton, Notice, OptionList, PrimaryButton, PreviewList, SecondaryButton, StepLabel, FlowError, groupLabelClass,
} from './DataFlowParts';

type Step = 'select' | 'preview' | 'confirm' | 'done';

// Açık işin kısa adı: iletinin ilk cümlesi ("Merkez: 2 açık masa adisyonu var"), ne yapılacağını söyleyen kısım olmadan.
const shortName = (b: DeletionBlocker) => b.message.split('. ')[0].replace(/\.$/, '');
const isOpenShift = (b: DeletionBlocker) => b.link === '/admin/shifts';
const isCourierCash = (b: DeletionBlocker) => b.link?.includes('kasa=1') ?? false;

// Seçerek sil: seç → sayıları gör → adı ve şifreyi yaz → sonuç.
export default function SelectiveDeleteFlow({ overview, onClose: close }: { overview: DataOverview; onClose: () => void }) {
    const singleBranch = overview.branches.length <= 1;
    // Engeldeki bağlantıyla gidip dönülürse seçim kaldığı yerden gelir (yalnız hâlâ var olan şube ve veriler).
    const [draft] = useState(readDeleteDraft);
    const [step, setStep] = useState<Step>('select');
    const [branchIds, setBranchIds] = useState<string[]>(() => singleBranch
        ? overview.branches.map(b => b.id)
        : (draft?.branchIds ?? []).filter(id => overview.branches.some(b => b.id === id)));
    const [groups, setGroups] = useState<string[]>(() => (draft?.groups ?? []).filter(g => overview.groups.some(o => o.key === g)));
    const [olderOnly, setOlderOnly] = useState(draft?.olderOnly ?? false);
    const [olderThan, setOlderThan] = useState(draft?.olderThan ?? '');
    const [preview, setPreview] = useState<DeletionPreview | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const hasHistory = groups.some(g => HISTORY_GROUPS.includes(g));
    const selection: DataSelection = { branchIds, groups, olderThan: hasHistory && olderOnly && olderThan ? olderThan : null };
    const canContinue = groups.length > 0 && branchIds.length > 0 && (!hasHistory || !olderOnly || olderThan.length > 0);

    const loadPreview = async () => {
        setBusy(true);
        setError(null);
        try {
            setPreview(await dataManagementService.previewDelete(selection));
            setStep('preview');
        } catch (err) {
            setError(getApiErrorMessage(err, 'Önizleme alınamadı.'));
        } finally {
            setBusy(false);
        }
    };

    const confirm = async (restaurantName: string, password: string) => {
        setBusy(true);
        setError(null);
        try {
            // Açık işler önizlemede gösterildi ve sahip "Yine de devam et" dedi: yalnızca o zaman zorla.
            const force = (preview?.blockers ?? []).some(b => b.overridable);
            setPreview(await dataManagementService.delete(selection, { restaurantName, password }, force));
            setStep('done');
        } catch (err) {
            setError(getApiErrorMessage(err, 'Silinemedi.'));
        } finally {
            setBusy(false);
        }
    };

    const onClose = () => {
        clearDeleteDraft();
        close();
    };

    useEffect(() => {
        if (step === 'done') clearDeleteDraft();
        else if (groups.length > 0 || olderOnly) saveDeleteDraft({ branchIds, groups, olderOnly, olderThan, atPreview: step !== 'select' });
    }, [branchIds, groups, olderOnly, olderThan, step]);

    // Önizlemedeyken gidilip dönüldüyse önizleme yeniden alınır (engel çözüldüyse artık görünmez).
    const resumed = useRef(false);
    useEffect(() => {
        if (resumed.current || !draft?.atPreview || !canContinue) return;
        resumed.current = true;
        void loadPreview();
    });

    const total = 3;

    if (step === 'select') {
        return (
            <div className="space-y-4">
                <StepLabel step={1} total={total} title="Ne silinsin?" />
                <BranchPicker branches={overview.branches} selected={branchIds} onChange={setBranchIds} />
                <div className="space-y-2">
                    {!singleBranch && <p className={groupLabelClass}>Veriler</p>}
                    <OptionList options={overview.groups} selected={groups} onChange={setGroups} />
                </div>

                {hasHistory && (
                    <div className="space-y-2">
                        <p className={groupLabelClass}>Geçmiş kayıtlar</p>
                        <div className="flex flex-wrap gap-2">
                            <label className="flex min-h-9 cursor-pointer items-center gap-2 text-body">
                                <input type="radio" name="history-range" checked={!olderOnly} onChange={() => setOlderOnly(false)} className="size-4 accent-rb-gold" />
                                Hepsi
                            </label>
                            <label className="flex min-h-9 cursor-pointer items-center gap-2 text-body">
                                <input type="radio" name="history-range" checked={olderOnly} onChange={() => setOlderOnly(true)} className="size-4 accent-rb-gold" />
                                Şu tarihten eski olanlar
                            </label>
                        </div>
                        {olderOnly && (
                            <Field label="Bu tarihten eski kayıtlar" className="max-w-xs">
                                <DateInput size="sm" value={olderThan} onChange={setOlderThan} />
                            </Field>
                        )}
                    </div>
                )}

                {error && <FlowError>{error}</FlowError>}
                <div className="flex flex-wrap justify-between gap-2">
                    <SecondaryButton onClick={onClose}>Vazgeç</SecondaryButton>
                    <PrimaryButton onClick={loadPreview} disabled={!canContinue || busy}>{busy ? 'Hesaplanıyor...' : 'Devam'}</PrimaryButton>
                </div>
            </div>
        );
    }

    if (step === 'preview' && preview) {
        const hard = preview.blockers.filter(b => !b.overridable);
        const openWork = preview.blockers.filter(b => b.overridable);
        const blocked = hard.length > 0;
        return (
            <div className="space-y-4">
                <StepLabel step={2} total={total} title="Silinecekler" />
                <PreviewList branches={preview.branches} showBranchNames={!singleBranch} />

                {blocked && <BlockerList blockers={hard} />}
                {openWork.length > 0 && (
                    <BlockerList blockers={openWork} tone="warn" title="Açık işler var">
                        <p>İsterseniz gidip kapatın ya da yine de silin; bunlar da silinir.</p>
                    </BlockerList>
                )}

                {groups.includes('sales') && (
                    <Notice tone="warn">
                        <p>Satış ve ödeme kayıtlarını vergi mevzuatı gereği (genelde 5 yıl) saklamanız gerekebilir. Silmeden önce indirin.</p>
                    </Notice>
                )}
                {hasHistory && <ExportButton selection={selection} />}

                <div className="flex flex-wrap justify-between gap-2">
                    <SecondaryButton onClick={() => setStep('select')}>Geri</SecondaryButton>
                    <PrimaryButton onClick={() => { setError(null); setStep('confirm'); }} disabled={blocked || preview.totalCount === 0}>
                        {preview.totalCount === 0 ? 'Silinecek kayıt yok' : openWork.length > 0 && !blocked ? 'Yine de devam et' : 'Devam'}
                    </PrimaryButton>
                </div>
            </div>
        );
    }

    if (step === 'confirm' && preview) {
        const openWork = preview.blockers.filter(b => b.overridable);
        return (
            <div className="space-y-4">
                <StepLabel step={3} total={total} title="Onay" />
                <p className="text-body text-muted-foreground">{preview.totalCount} kayıt kalıcı olarak silinecek. Bu geri alınamaz.</p>
                {openWork.length > 0 && (
                    <div className="max-w-md">
                        <Notice tone="block">
                            <p className="font-semibold">Açık işler de silinecek</p>
                            <ul className="list-disc space-y-0.5 pl-5">
                                {openWork.map(b => <li key={b.message}>{shortName(b)}</li>)}
                            </ul>
                            {openWork.some(isOpenShift) && (
                                <p>Açık vardiya silinirse o günün kasa kaydı kaybolur; o vardiyada çalışan kasiyer de etkilenir.</p>
                            )}
                            {openWork.some(isCourierCash) && <p>Kuryedeki para hiçbir kasaya kaydedilmez.</p>}
                        </Notice>
                    </div>
                )}
                <ConfirmStep
                    companyName={overview.companyName}
                    actionLabel="Kalıcı olarak sil"
                    busy={busy}
                    error={error}
                    onBack={() => setStep('preview')}
                    onConfirm={confirm}
                />
            </div>
        );
    }

    return (
        <DoneStep title={`${preview?.totalCount ?? 0} kayıt silindi.`} onClose={onClose} />
    );
}

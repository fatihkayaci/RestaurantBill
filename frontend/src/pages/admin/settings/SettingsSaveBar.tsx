import { Button } from '@/components/ui/button';

// Ayarlar bölümlerinin alt kaydet çubuğu: değişiklik varken sayfanın altına yapışık koyu çubuk
// ("Kaydedilmemiş değişiklikler var · Vazgeç / Kaydet"), yokken küçük bir "kaydedildi" satırı.
export default function SettingsSaveBar({ dirty, saving, onSave, onDiscard, disabled }: {
    dirty: boolean;
    saving: boolean;
    onSave: () => void;
    onDiscard: () => void;
    /** Kaydet'i kapatır (ör. geçersiz alan var). */
    disabled?: boolean;
}) {
    if (!dirty) {
        return <p className="text-xs text-muted-foreground">Değişiklik yaptığında burada Kaydet çubuğu çıkar.</p>;
    }
    return (
        <div
            role="region"
            aria-label="Kaydedilmemiş değişiklikler"
            className="sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-sidebar px-4 py-3 text-sidebar-foreground shadow-sm sm:px-5"
        >
            <span className="text-body font-medium">Kaydedilmemiş değişiklikler var</span>
            <div className="flex gap-2">
                <Button
                    variant="on-dark"
                    size="lg"
                    onClick={onDiscard}
                    disabled={saving}
                    className="h-11 rounded-xl px-4 font-semibold"
                >
                    Vazgeç
                </Button>
                <Button
                    variant="primary"
                    size="lg"
                    onClick={onSave}
                    loading={saving}
                    disabled={disabled}
                    className="h-11 rounded-xl px-5 font-semibold"
                >
                    {saving ? 'Kaydediliyor…' : 'Kaydet'}
                </Button>
            </div>
        </div>
    );
}

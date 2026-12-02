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
            className="sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-sidebar px-4 py-3 text-sidebar-foreground shadow-lg sm:px-5"
        >
            <span className="text-sm font-medium">Kaydedilmemiş değişiklikler var</span>
            <div className="flex gap-2">
                <button
                    type="button"
                    onClick={onDiscard}
                    disabled={saving}
                    className="h-11 rounded-xl border border-white/20 px-4 text-sm font-semibold text-sidebar-foreground transition-colors hover:bg-white/10 disabled:opacity-50"
                >
                    Vazgeç
                </button>
                <button
                    type="button"
                    onClick={onSave}
                    disabled={saving || disabled}
                    className="h-11 rounded-xl bg-rb-gold px-5 text-sm font-semibold text-rb-gold-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                    {saving ? 'Kaydediliyor…' : 'Kaydet'}
                </button>
            </div>
        </div>
    );
}

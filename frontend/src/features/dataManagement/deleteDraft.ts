// "Seçerek sil" seçimi bu sekmede saklanır: engeldeki bağlantıyla başka sayfaya (ya da şubeye) gidip dönen kullanıcı
// seçimini baştan yapmasın. Vazgeç ya da silme bitince temizlenir; eski seçim bir süre sonra kendiliğinden düşer.
const KEY = 'rb:data-delete-draft';
const MAX_AGE_MS = 6 * 60 * 60 * 1000;

export interface DeleteDraft {
    branchIds: string[];
    groups: string[];
    olderOnly: boolean;
    olderThan: string;
    /** Önizleme adımındaydı: dönünce sayılar ve engeller yeniden hesaplanır. */
    atPreview: boolean;
}

export function readDeleteDraft(): DeleteDraft | null {
    try {
        const raw = sessionStorage.getItem(KEY);
        if (!raw) return null;
        const saved = JSON.parse(raw) as DeleteDraft & { savedAt: number };
        if (Date.now() - saved.savedAt > MAX_AGE_MS) {
            sessionStorage.removeItem(KEY);
            return null;
        }
        return saved;
    } catch {
        return null;
    }
}

export function saveDeleteDraft(draft: DeleteDraft): void {
    try {
        sessionStorage.setItem(KEY, JSON.stringify({ ...draft, savedAt: Date.now() }));
    } catch {
        // Depolama kapalıysa seçim yalnız bu sayfada kalır.
    }
}

export function clearDeleteDraft(): void {
    try {
        sessionStorage.removeItem(KEY);
    } catch {
        // yok say
    }
}

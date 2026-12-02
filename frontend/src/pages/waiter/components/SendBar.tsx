import { AlertTriangle, RotateCw, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatPrice } from '@/lib/format';

interface Props {
    count: number;
    noteCount: number;
    total: number;
    sending: boolean;
    /** Son gönderim başarısızsa sunucunun mesajı; doluyken çubuğun üstünde kırmızı uyarı ve "Tekrar gönder" çıkar. */
    error?: string | null;
    /** Mobil klavyenin kapattığı yükseklik; çubuk klavyenin üstünde kalsın diye. */
    keyboardInset: number;
    onSend: () => void;
    onDismissError?: () => void;
}

// Ürün ekleme ekranının alt çubuğu: "Mutfağa gönder (N) · toplam ₺". Gönderim başarısızsa üstünde, gözden kaçmasın diye
// kalıcı (kendiliğinden kaybolmayan) bir uyarı durur: sipariş mutfağa gitmedi, sepet duruyor, "Tekrar gönder".
export default function SendBar({ count, noteCount, total, sending, error, keyboardInset, onSend, onDismissError }: Props) {
    const showError = Boolean(error) && count > 0;
    return (
        <div
            className="shrink-0 border-t border-border bg-card px-4 pt-3 pb-[max(14px,env(safe-area-inset-bottom))] shadow-sm"
            style={keyboardInset > 0 ? { marginBottom: keyboardInset } : undefined}
        >
            {showError && (
                <div role="alert" className="mb-3 rounded-xl border-2 border-rb-red bg-rb-red-bg p-3.5">
                    <div className="flex items-start gap-2.5">
                        <AlertTriangle className="mt-0.5 size-6 shrink-0 text-rb-red" aria-hidden="true" />
                        <div className="min-w-0 flex-1">
                            <p className="text-body font-bold text-rb-red">Sipariş mutfağa gitmedi</p>
                            <p className="mt-0.5 text-body text-foreground">{error}</p>
                            <p className="mt-1 text-label text-muted-foreground">Sepetteki ürünler duruyor, hiçbiri gönderilmedi.</p>
                        </div>
                        {onDismissError && (
                            <Button
                                variant="ghost"
                                size="icon-touch"
                                onClick={onDismissError}
                                aria-label="Uyarıyı kapat"
                                className="-mt-1.5 -mr-1.5 rounded-full text-muted-foreground"
                            >
                                <X aria-hidden="true" />
                            </Button>
                        )}
                    </div>
                    {/* Ekranın ana eylemi bu durumda "Tekrar gönder"; alttaki gönder düğmesi aynı işi yapar. */}
                    <Button variant="danger" size="touch" onClick={onSend} loading={sending} className="mt-3 w-full">
                        {!sending && <RotateCw aria-hidden="true" />}
                        Tekrar gönder
                    </Button>
                </div>
            )}
            {count === 0 ? (
                <div className="flex h-14 items-center justify-center rounded-xl bg-muted text-body font-semibold text-muted-foreground">Ürün seçin</div>
            ) : (
                <Button
                    variant="primary"
                    size="touch-lg"
                    onClick={onSend}
                    loading={sending}
                    className="h-16 w-full justify-between gap-3 px-5"
                >
                    {sending ? (
                        <span className="text-title font-bold">Gönderiliyor…</span>
                    ) : (
                        <span className="flex flex-col items-start">
                            <span className="text-title font-bold">Mutfağa gönder ({count})</span>
                            {noteCount > 0 && <span className="text-label font-medium opacity-80">{noteCount} notlu satır</span>}
                        </span>
                    )}
                    <span className="ml-auto text-title font-bold tabular-nums">{formatPrice(total)} ₺</span>
                </Button>
            )}
        </div>
    );
}

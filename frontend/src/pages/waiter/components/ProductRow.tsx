import { Image as ImageIcon, Minus, Plus } from 'lucide-react';
import { RbCoffee, RbOrderNote } from '@/components/icons';
import type { Product } from '@/features/products/types';
import { formatMinutes, formatPrice } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { lineNote, type CartLine } from '../orderCart';
import LineNotesPanel, { type LineNoteActions } from './LineNotesPanel';

interface Props extends LineNoteActions {
    product: Product;
    /** Bu ürünün sepet satırları (boşsa ürün sepette değil). */
    lines: CartLine[];
    quickNotes: string[];
    notesOpen: boolean;
    onToggleNotes: () => void;
    onAdd: () => void;
    onRemove: () => void;
    /**
     * Ürünün kategorisi şu an servis penceresi dışında: pencerenin açıklaması ("22:00'ye kadar"). Yalnız uyarıdır;
     * garson yine ekleyebilir (müşteri QR'da ekleyemez).
     */
    outsideWindowLabel?: string | null;
}

/** "Acısız" veya birden çok satırda "1× Acılı / 1× Acısız". */
function noteSummary(lines: CartLine[]): string {
    const noted = lines.filter(l => lineNote(l));
    if (noted.length === 0) return '';
    if (lines.length === 1) return lineNote(lines[0]);
    return lines.map(l => `${l.quantity}× ${lineNote(l) || 'notsuz'}`).join(' / ');
}

// Ürün ekleme listesinin bir satırı.
// Satırın tamamı (görsel dahil) tek bir "ekle" düğmesidir; acele anında nereye dokunulursa dokunulsun
// bir adet eklenir. Ayrı düğmeler yalnızca ürün sepetteyken çıkar: adın altında "Not" çipi ve sağda −/+.
// İkinci satırın yüksekliği sabit (h-8) olduğu için çip çıkınca satırlar kaymaz.
// "Tükendi" işaretli ürün soluk görünür ve eklenemez; sepete önceden girdiyse yalnızca azaltılabilir.
export default function ProductRow({ product, lines, quickNotes, notesOpen, onToggleNotes, onAdd, onRemove, outsideWindowLabel, ...noteActions }: Props) {
    const qty = lines.reduce((sum, l) => sum + l.quantity, 0);
    const inCart = qty > 0;
    const summary = noteSummary(lines);
    const soldOut = !!product.isOutOfStock;

    return (
        <li className={cn('flex flex-col gap-2 rounded-xl bg-card p-2.5', inCart ? 'border-[1.5px] border-selected' : 'border border-border', soldOut && !inCart && 'opacity-60')}>
            {/* "relative" olan düğmeler (Not, −, +) satırı kaplayan ekle düğmesinin üstünde durur. */}
            <div className="relative flex items-center gap-3">
                <button
                    type="button"
                    onClick={onAdd}
                    disabled={soldOut}
                    aria-label={soldOut ? `${product.name} tükendi` : inCart ? `${product.name} bir tane daha ekle` : `${product.name} ekle`}
                    className="absolute inset-0 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:bg-foreground/5 disabled:cursor-not-allowed disabled:active:bg-transparent"
                />
                <ProductImage product={product} />
                <div className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-body font-semibold text-foreground">{product.name}</span>
                    <div className="flex h-8 min-w-0 items-center gap-2 text-label text-muted-foreground">
                        <span className="shrink-0 font-bold tabular-nums text-foreground">{formatPrice(product.price)} ₺</span>
                        {inCart ? (
                            <button
                                type="button"
                                onClick={onToggleNotes}
                                aria-expanded={notesOpen}
                                aria-label={summary ? `${product.name} notu: ${summary}` : `${product.name} için not ekle`}
                                className={cn(
                                    // Görünen boy 32px; before ile dokunma alanı 44px'e uzatılır.
                                    'relative inline-flex h-8 min-w-0 items-center gap-1 rounded-full px-2.5 text-label font-bold outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                                    'before:absolute before:inset-x-0 before:-inset-y-1.5',
                                    // Not yazılmış ya da panel açık = seçili görünüm (koyu); boşken soluk altın ipucu.
                                    summary || notesOpen ? 'border border-selected bg-selected text-selected-foreground' : 'border border-rb-gold/50 bg-rb-gold-bg text-rb-gold',
                                )}
                            >
                                <RbOrderNote className="size-4 shrink-0" aria-hidden="true" />
                                <span className="truncate">{summary || 'Not'}</span>
                            </button>
                        ) : outsideWindowLabel != null ? (
                            <span className="truncate rounded-full bg-rb-amber-bg px-2 py-0.5 text-xs font-semibold text-rb-amber" title="Müşteri QR'dan şu an sipariş edemez; siz ekleyebilirsiniz.">
                                Servis saati dışı{outsideWindowLabel ? ` · ${outsideWindowLabel}` : ''}
                            </span>
                        ) : (
                            product.prepMinutes != null && <span className="truncate tabular-nums">· ~{formatMinutes(product.prepMinutes)}</span>
                        )}
                    </div>
                </div>
                {inCart ? (
                    <div className="relative flex shrink-0 items-center rounded-full bg-muted">
                        <Button
                            variant="secondary"
                            size="icon-touch"
                            onClick={onRemove}
                            aria-label={`${product.name} azalt`}
                            className="size-12 rounded-full"
                        >
                            <Minus strokeWidth={2.4} aria-hidden="true" />
                        </Button>
                        <span aria-live="polite" className="w-7 text-center text-body font-bold tabular-nums">{qty}</span>
                        <Button
                            variant="secondary"
                            size="icon-touch"
                            onClick={onAdd}
                            disabled={soldOut}
                            aria-label={soldOut ? `${product.name} tükendi` : `${product.name} ekle`}
                            className="size-12 rounded-full"
                        >
                            <Plus strokeWidth={2.4} aria-hidden="true" />
                        </Button>
                    </div>
                ) : soldOut ? (
                    <Badge variant="danger" size="lg">Tükendi</Badge>
                ) : (
                    // Yalnızca görsel ipucu; dokunuş alttaki ekle düğmesine gider. Soluk altın: ekranın tek dolu altını "Mutfağa gönder".
                    <span className="flex size-12 shrink-0 items-center justify-center rounded-full border border-rb-gold/50 bg-rb-gold-bg text-rb-gold" aria-hidden="true">
                        <Plus className="size-5.5" strokeWidth={2.4} />
                    </span>
                )}
            </div>
            {inCart && notesOpen && (
                <LineNotesPanel productName={product.name} lines={lines} quickNotes={quickNotes} {...noteActions} />
            )}
        </li>
    );
}

function ProductImage({ product }: { product: Product }) {
    if (product.imageUrl) {
        return <img src={product.imageUrl} alt="" loading="lazy" className="size-13 shrink-0 rounded-xl object-cover" />;
    }
    return (
        <span className="flex size-13 shrink-0 items-center justify-center rounded-xl bg-rb-gold-bg text-rb-gold" aria-hidden="true">
            {/içecek|kahve|çay/i.test(product.categoryName ?? '') ? <RbCoffee className="size-6" /> : <ImageIcon className="size-6" />}
        </span>
    );
}

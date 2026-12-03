import { useState } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import { RbGift, RbTag } from '@/components/icons';
import { describeLineDiscount, lineDiscountAmount, round2, type BillLine, type LineDiscount } from '@/features/cashier/billLines';
import { parseMoney, type DiscountKind, type StagedBillDiscount, type StagedDiscount, type StagedDiscounts, type StagedLineDiscount } from '@/features/cashier/paymentMath';
import { describeBillDiscount } from '@/features/cashier/usePaymentSession';
import { formatPrice } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input, NativeSelect } from '@/components/ui/input';
import { SegmentedControl } from '@/components/ui/chip';
import type { PaymentTone } from './paymentTone';

export type { DiscountKind, StagedBillDiscount, StagedDiscount, StagedDiscounts, StagedLineDiscount };

interface Props {
    lines: BillLine[];
    /** Ürün indirimleri sonrası hesap (hesap indiriminin uygulanacağı tutar). */
    billBase: number;
    maxDiscountPercent: number;
    onApplyBill: (discount: StagedBillDiscount) => void;
    onApplyLine: (lineKey: string, discount: StagedLineDiscount) => void;
    onCancel: () => void;
    /** Eski boyut ayrımı: denetimler artık her ekranda 44 px; garson ekranı uyumluluk için vermeye devam ediyor. */
    tone?: PaymentTone;
}

const KINDS: [DiscountKind, string][] = [['percent', '%'], ['amount', '₺'], ['ikram', 'İkram (ücretsiz)']];


/**
 * "İndirim / İkram Ekle" gövdesi: hesabın ya da bir ürünün indirimi tek yerden girilir. Kabuğu çağıran verir
 * (kasiyer ekranında pencere, garson ekranında alttan açılan sayfa).
 */
export default function PaymentDiscountEditor({ lines, billBase, maxDiscountPercent, onApplyBill, onApplyLine, onCancel }: Props) {
    const [scope, setScope] = useState<'bill' | 'item'>('bill');
    const [lineKey, setLineKey] = useState<string>(lines[0]?.key ?? '');
    const [quantity, setQuantity] = useState<number | null>(null);
    const [kind, setKind] = useState<DiscountKind>('percent');
    const [input, setInput] = useState('');
    const [note, setNote] = useState('');

    const line = lines.find(l => l.key === lineKey);
    const discountQty = line ? Math.min(quantity ?? line.quantity, line.quantity) : 0;
    const base = scope === 'bill' ? billBase : line ? round2(line.unitPrice * discountQty) : 0;
    const value = kind === 'ikram' ? 100 : parseMoney(input);
    const discount = kind === 'amount' ? value : round2(base * Math.min(value, 100) / 100);
    const percentOf = kind === 'amount' ? (base > 0 ? value * 100 / base : 0) : value;
    const overBase = kind === 'amount' && value > base;
    const overLimit = percentOf > maxDiscountPercent;
    const ready = base > 0 && value > 0 && !overBase && !overLimit && (scope === 'bill' || !!line);

    const apply = () => {
        if (!ready) return;
        const trimmed = note.trim() || (kind === 'ikram' ? 'İkram' : '');
        if (scope === 'bill') onApplyBill({ kind, value, note: trimmed });
        else if (line) onApplyLine(line.key, { kind, value, note: trimmed, quantity: discountQty < line.quantity ? discountQty : undefined });
    };

    return (
        // Ödeme ekranındaki "İndirim / İkram Ekle" penceresinin gövdesi; başlık ve kapatma pencereden gelir.
        <div className="space-y-4">

            <div>
                <p className="mb-1.5 text-label text-muted-foreground" aria-hidden="true">Neye?</p>
                <SegmentedControl
                    label="İndirim neye uygulanacak"
                    size="touch"
                    value={scope}
                    onChange={setScope}
                    options={[{ value: 'bill', label: 'Tüm hesap' }, { value: 'item', label: 'Ürün seç' }]}
                />
            </div>

            {scope === 'item' && (
                <div className="space-y-2">
                    <label htmlFor="discount-line" className="block text-label text-muted-foreground">Ürün</label>
                    <NativeSelect
                        id="discount-line"
                        size="touch"
                        value={lineKey}
                        onChange={e => { setLineKey(e.target.value); setQuantity(null); }}
                    >
                        {lines.map(l => (
                            <option key={l.key} value={l.key}>{`${l.productName} ×${l.quantity} · ${formatPrice(l.unitPrice * l.quantity)} ₺`}</option>
                        ))}
                    </NativeSelect>
                    {line && line.quantity > 1 && (
                        <div className="flex items-center gap-2">
                            <span className="text-label text-muted-foreground">Kaç adede?</span>
                            <div className="flex items-center gap-1 rounded-lg border border-border px-1 py-0.5">
                                <Button
                                    variant="ghost"
                                    size="icon-touch"
                                    onClick={() => setQuantity(Math.max(1, discountQty - 1))}
                                    disabled={discountQty <= 1}
                                    aria-label="İndirimli adedi azalt"
                                    className="text-muted-foreground disabled:opacity-30"
                                >
                                    <Minus aria-hidden="true" />
                                </Button>
                                <span className="min-w-14 text-center text-body font-semibold tabular-nums text-foreground" aria-live="polite">
                                    {discountQty} / {line.quantity}
                                </span>
                                <Button
                                    variant="ghost"
                                    size="icon-touch"
                                    onClick={() => setQuantity(Math.min(line.quantity, discountQty + 1))}
                                    disabled={discountQty >= line.quantity}
                                    aria-label="İndirimli adedi artır"
                                    className="text-muted-foreground disabled:opacity-30"
                                >
                                    <Plus aria-hidden="true" />
                                </Button>
                            </div>
                        </div>
                    )}
                </div>
            )}

            <div>
                <p className="mb-1.5 text-label text-muted-foreground" aria-hidden="true">Tür</p>
                <SegmentedControl
                    label="İndirim türü"
                    size="touch"
                    value={kind}
                    onChange={key => { setKind(key); setInput(''); }}
                    options={KINDS.map(([value, label]) => ({ value, label }))}
                />
            </div>

            {kind !== 'ikram' && (
                <Input
                    size="touch"
                    type="text"
                    inputMode="decimal"
                    autoFocus
                    value={input}
                    onChange={e => setInput(e.target.value.replace(/[^\d.,]/g, ''))}
                    placeholder={kind === 'percent' ? 'Yüzde (%)' : scope === 'item' && discountQty > 1 ? `${discountQty} adedin toplam indirimi (₺)` : 'Tutar (₺)'}
                    aria-label={kind === 'percent' ? 'İndirim yüzdesi' : 'İndirim tutarı'}
                    aria-invalid={overBase || overLimit}
                    className="tabular-nums"
                />
            )}
            <Input
                size="touch"
                type="text"
                value={note}
                onChange={e => setNote(e.target.value)}
                maxLength={300}
                placeholder="Not (isteğe bağlı)"
                aria-label="İndirim notu"
            />

            <p className={cn('text-label', overBase || overLimit ? 'font-semibold text-rb-red' : 'text-muted-foreground')} aria-live="polite">
                {overBase
                    ? `İndirim ${formatPrice(base)} ₺ tutarından fazla olamaz.`
                    : overLimit
                        ? `En fazla %${maxDiscountPercent} indirim uygulayabilirsiniz.`
                        : value > 0 && base > 0
                            ? `−${formatPrice(Math.min(discount, base))} ₺ · ${scope === 'bill' ? 'hesabı kapatan ödemede uygulanır' : 'ürün ödenirken uygulanır'}`
                            : maxDiscountPercent < 100
                                ? `En fazla %${maxDiscountPercent} indirim uygulayabilirsiniz.`
                                : scope === 'bill' ? 'Ürün indirimlerinden sonra kalan hesaba uygulanır.' : 'Yüzde her adede ayrı uygulanır; ₺ tutar seçilen adetlerin toplam indirimidir.'}
            </p>

            <div className="flex gap-2">
                <Button variant="secondary" size="touch" onClick={onCancel} className="flex-1">
                    Vazgeç
                </Button>
                <Button variant="primary" size="touch" onClick={apply} disabled={!ready} className="flex-1">
                    Uygula
                </Button>
            </div>
        </div>
    );
}

export function DiscountIcon({ ikram }: { ikram: boolean }) {
    return ikram
        ? <RbGift className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        : <RbTag className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
}

interface StagedListProps {
    lines: BillLine[];
    staged: StagedDiscounts;
    lineDiscounts: Record<string, LineDiscount>;
    bill?: StagedBillDiscount;
    billDiscount: number;
    onRemoveLine: (lineKey: string) => void;
    onRemoveBill: () => void;
}

/** Bekleyen (henüz gönderilmemiş) indirimler; her satır kaldırılabilir. Kasiyer ve garson ekranında ortak. */
export function StagedDiscountList({ lines, staged, lineDiscounts, bill, billDiscount, onRemoveLine, onRemoveBill }: StagedListProps) {
    const removeButton = (label: string, onClick: () => void) => (
        <Button variant="ghost" size="icon-touch" onClick={onClick} aria-label={label} title="Kaldır" className="text-muted-foreground">
            <X aria-hidden="true" />
        </Button>
    );
    return (
        <ul className="space-y-1" aria-label="Uygulanan indirimler">
            {lines.filter(line => lineDiscounts[line.key]).map(line => {
                const d = staged.lines[line.key];
                return (
                    <li key={line.key} className="flex items-center justify-between gap-2 rounded-lg bg-rb-red-bg py-0.5 pr-0.5 pl-3">
                        <span className="flex min-w-0 items-center gap-1.5 text-label text-rb-red">
                            <DiscountIcon ikram={d.kind === 'ikram'} />
                            <span className="min-w-0 truncate">
                                {line.productName} · {d.kind === 'ikram' ? `ikram${d.quantity ? ` ${d.quantity} adet` : ''}` : describeLineDiscount(lineDiscounts[line.key], line.quantity)}
                                {d.note && d.note !== 'İkram' && <span className="text-muted-foreground"> · {d.note}</span>}
                            </span>
                        </span>
                        <span className="flex shrink-0 items-center">
                            <span className="text-label font-semibold tabular-nums text-rb-red">−{formatPrice(lineDiscountAmount(line.unitPrice, line.quantity, lineDiscounts[line.key]))} ₺</span>
                            {removeButton(`${line.productName}: indirimi kaldır`, () => onRemoveLine(line.key))}
                        </span>
                    </li>
                );
            })}
            {bill && (
                <li className="flex items-center justify-between gap-2 rounded-lg bg-rb-red-bg py-0.5 pr-0.5 pl-3">
                    <span className="flex min-w-0 items-center gap-1.5 text-label text-rb-red">
                        <DiscountIcon ikram={bill.kind === 'ikram'} />
                        <span className="min-w-0 truncate">
                            {describeBillDiscount(bill)}
                            {bill.note && bill.note !== 'İkram' && <span className="text-muted-foreground"> · {bill.note}</span>}
                        </span>
                    </span>
                    <span className="flex shrink-0 items-center">
                        <span className="text-label font-semibold tabular-nums text-rb-red">−{formatPrice(billDiscount)} ₺</span>
                        {removeButton('Hesap indirimini kaldır', onRemoveBill)}
                    </span>
                </li>
            )}
        </ul>
    );
}

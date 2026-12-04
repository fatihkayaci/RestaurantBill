import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Image as ImageIcon, Minus, Plus, X } from 'lucide-react';
import { RbPhone, RbSearch } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { Field } from '@/components/ui/field';
import { Input, NativeSelect, Textarea } from '@/components/ui/input';
import { Modal, ModalTitle, ModalPanel } from '@/components/ui/modal';
import { PageError } from '@/components/ui/page-state';
import { SkeletonList } from '@/components/ui/skeleton';
import type { Category } from '@/features/categories/types';
import type { Product } from '@/features/products/types';
import type { SetMenu } from '@/features/setMenus/types';
import { loadWaiterMenu, peekWaiterMenu, type WaiterMenu } from '@/features/products/api/waiterMenuCache';
import TableSetMenuRow from '@/pages/admin/components/TableSetMenuRow';
import SetMenuSheet from '@/pages/waiter/components/SetMenuSheet';
import {
    addOneSet, addSet, defaultSelections, mergeSetLines, removeOneSet, selectionsToSend, setUnitPrice, updateSetLine,
    type SetCartLine,
} from '@/pages/waiter/setMenuCart';
import { getApiErrorMessage } from '@/lib/apiError';
import { formatPrice } from '@/lib/format';
import { cn } from '@/lib/utils';
import { phoneOrderService } from '../api/deliveryService';
import { formatPhoneInput, isCompletePhone, newClientRequestId } from '../deliveryCart';
import { foldSearch } from '../deliveryText';
import { ETA_CHOICES, PICKUP_ETA_CHOICES } from '../deliveryStatus';
import { DoorPayment, type CartLineInput, type DoorPaymentMethod, type PhoneOrderOptions } from '../types';

interface Props {
    onClose: () => void;
    /** Sipariş açıldı (pano canlı olayla da yenilenir). */
    onCreated?: () => void;
}

/** Ürün seçicide sanal "Menüler" çipi (kategori kimlikleri GUID, çakışmaz). */
const SET_MENUS_CHIP = 'set-menus';

interface ProductLine { productId: string; quantity: number; note: string; }

/** Gel al'da "Kasada": ödeme müşteri gelince kasada alınır (yöntem o an seçilir). */
type PaymentChoice = DoorPaymentMethod | 'counter';

const FOCUS = 'outline-none focus-visible:ring-3 focus-visible:ring-ring/50';

// Telefon siparişi: personel telefonla gelen paket/gel al siparişini girer. Sipariş onaylanmış olarak mutfağa gider
// ("Yeni" sütununu atlar), sonrası online siparişle aynı akış (Hazır, kurye, teslim, kurye kasası, gel al teslimi).
// Online siparişin kuralları uygulanmaz: online sipariş durdurulmuş olsa da girilir, bölgenin en az tutarı yalnızca
// bilgi olarak yazar, engelli numara uyarı verir ama engellemez. Fiyatı sunucu hesaplar; burada gösterilen tahmindir.
// Paket panosu (yönetici, kasiyer) ve garson ekranı (yetkili garson) aynı pencereyi açar.
export default function PhoneOrderSheet({ onClose, onCreated }: Props) {
    const [menu, setMenu] = useState<WaiterMenu | null>(() => peekWaiterMenu());
    const [options, setOptions] = useState<PhoneOrderOptions | null>(null);
    const [loadError, setLoadError] = useState<unknown>(null);
    const [attempt, setAttempt] = useState(0);

    const [clientRequestId] = useState(newClientRequestId);
    const [phone, setPhone] = useState('');
    const [name, setName] = useState('');
    const [pickup, setPickup] = useState(false);
    const [zoneId, setZoneId] = useState('');
    const [address, setAddress] = useState('');
    const [directions, setDirections] = useState('');
    const [note, setNote] = useState('');
    const [payment, setPayment] = useState<PaymentChoice | null>(null);
    const [eta, setEta] = useState<number | null>(null);
    const [productLines, setProductLines] = useState<ProductLine[]>([]);
    const [setLines, setSetLines] = useState<SetCartLine[]>([]);
    const [setPicker, setSetPicker] = useState<{ setMenuId: string; lineId: string | null } | null>(null);
    const [noteFor, setNoteFor] = useState<string | null>(null);
    const [query, setQuery] = useState('');
    const [categoryId, setCategoryId] = useState<string | null>(null);
    const [blocked, setBlocked] = useState<{ phone: string; reason: string } | null>(null);
    const [submitted, setSubmitted] = useState(false);
    const [sending, setSending] = useState(false);

    useEffect(() => {
        let alive = true;
        Promise.all([loadWaiterMenu(), phoneOrderService.getOptions()])
            .then(([m, o]) => {
                if (!alive) return;
                setMenu(m);
                setOptions(o);
                setLoadError(null);
            })
            .catch(err => { if (alive) setLoadError(err); });
        return () => { alive = false; };
    }, [attempt]);

    // Numara tamamlanınca engelli listede mi bakılır; uyarıdır, sipariş yine girilebilir.
    const phoneOk = isCompletePhone(phone);
    useEffect(() => {
        if (!phoneOk) return;
        let alive = true;
        phoneOrderService.checkPhone(phone)
            .then(r => { if (alive) setBlocked(r.isBlocked ? { phone, reason: r.blockReason } : null); })
            .catch(() => { /* uyarı yalnızca bilgi */ });
        return () => { alive = false; };
    }, [phone, phoneOk]);

    const products = useMemo(() => menu?.products ?? [], [menu]);
    const setMenus = useMemo(() => menu?.setMenus ?? [], [menu]);
    const productById = useMemo(() => new Map(products.map(p => [p.id, p])), [products]);
    const setMenuById = useMemo(() => new Map(setMenus.map(s => [s.id, s])), [setMenus]);
    const zones = options?.zones ?? [];
    const zone = zones.find(z => z.id === zoneId) ?? null;

    // ── Sepet ────────────────────────────────────────────────────────────────────────────────
    const changeProduct = (product: Product, delta: number) => setProductLines(prev => {
        const line = prev.find(l => l.productId === product.id);
        if (!line) return delta > 0 ? [...prev, { productId: product.id, quantity: delta, note: '' }] : prev;
        return prev
            .map(l => (l.productId === product.id ? { ...l, quantity: l.quantity + delta } : l))
            .filter(l => l.quantity > 0);
    });
    const setProductNote = (productId: string, value: string) =>
        setProductLines(prev => prev.map(l => (l.productId === productId ? { ...l, note: value } : l)));

    const setLinesByMenu = new Map<string, SetCartLine[]>();
    for (const line of setLines) setLinesByMenu.set(line.setMenuId, [...(setLinesByMenu.get(line.setMenuId) ?? []), line]);

    // Menüye dokunuş (masa panelindeki gibi): sepetteyse son satırına 1 ekler; bir bölümün varsayılanı yoksa seçim açılır.
    const tapSetMenu = (setMenu: SetMenu) => {
        const defaults = defaultSelections(setMenu);
        if (!setLinesByMenu.has(setMenu.id) && !defaults) {
            setSetPicker({ setMenuId: setMenu.id, lineId: null });
            return;
        }
        setSetLines(prev => addOneSet(prev, setMenu.id, defaults ?? {}));
    };
    const closeSetPicker = () => {
        setSetPicker(null);
        setSetLines(prev => mergeSetLines(prev));
    };
    const pickerSetMenu = setPicker ? setMenuById.get(setPicker.setMenuId) : undefined;
    const pickerSetLine = setPicker?.lineId ? setLines.find(l => l.id === setPicker.lineId) ?? null : null;

    const cartProducts = productLines.filter(l => productById.has(l.productId));
    const cartSets = setLines.filter(l => setMenuById.has(l.setMenuId));
    const itemCount = cartProducts.reduce((s, l) => s + l.quantity, 0) + cartSets.reduce((s, l) => s + l.quantity, 0);
    const subtotal = cartProducts.reduce((s, l) => s + productById.get(l.productId)!.price * l.quantity, 0)
        + cartSets.reduce((s, l) => s + setUnitPrice(setMenuById.get(l.setMenuId)!, l.selections) * l.quantity, 0);
    const fee = pickup ? 0 : zone?.fee ?? 0;
    const total = subtotal + fee;

    // ── Süre ve ödeme ────────────────────────────────────────────────────────────────────────
    const suggestedEta = pickup
        ? options?.pickupEtaMinutes ?? 20
        : zone?.estimatedMinutes ?? options?.defaultEtaMinutes ?? 30;
    const baseEtas: readonly number[] = pickup ? PICKUP_ETA_CHOICES : ETA_CHOICES;
    const etaChoices = baseEtas.includes(suggestedEta) ? [...baseEtas] : [...baseEtas, suggestedEta].sort((x, y) => x - y).slice(-4);
    const chosenEta = eta !== null && etaChoices.includes(eta) ? eta : suggestedEta;

    const paymentChoices: { value: PaymentChoice; label: string }[] = pickup
        ? [{ value: 'counter', label: 'Kasada' }, ...(options?.acceptsIban ? [{ value: DoorPayment.Iban as PaymentChoice, label: 'IBAN' }] : [])]
        : [
            { value: DoorPayment.Nakit, label: 'Nakit' },
            { value: DoorPayment.Kart, label: 'Kart' },
            ...(options?.acceptsIban ? [{ value: DoorPayment.Iban as PaymentChoice, label: 'IBAN' }] : []),
        ];
    // Paket/gel al değişince geçersiz kalan seçim varsayılana döner: adrese teslimde Nakit, gel alda Kasada.
    const chosenPayment: PaymentChoice = payment !== null && paymentChoices.some(c => c.value === payment)
        ? payment
        : pickup ? 'counter' : DoorPayment.Nakit;

    // ── Doğrulama ve gönderim ───────────────────────────────────────────────────────────────
    const errors = {
        phone: !phoneOk ? 'Telefonu 0xxx xxx xx xx biçiminde yazın.' : null,
        name: !name.trim() ? 'Müşterinin adını yazın.' : null,
        zone: !pickup && !zone ? 'Teslimat bölgesini seçin.' : null,
        address: !pickup && !address.trim() ? 'Adresi yazın.' : null,
        cart: itemCount === 0 ? 'En az bir ürün ekleyin.' : null,
    };
    const hasErrors = Object.values(errors).some(Boolean);
    const show = (key: keyof typeof errors) => (submitted ? errors[key] : null);

    const dirty = itemCount > 0 || [phone, name, address, directions, note].some(v => v.trim() !== '');

    const submit = async () => {
        setSubmitted(true);
        if (hasErrors || !menu) {
            // İlk eksik toast'ta da yazar: alan ekranın dışında kalmış olabilir (telefonda uzun form, bölgesiz şube).
            const first = Object.values(errors).find(Boolean);
            if (first) toast.error(first);
            return;
        }
        const lines: CartLineInput[] = [
            ...cartProducts.map(l => ({ kind: 'product' as const, productId: l.productId, quantity: l.quantity, note: l.note.trim() || undefined, selections: [] })),
            ...cartSets.map(l => ({
                kind: 'setMenu' as const,
                setMenuId: l.setMenuId,
                quantity: l.quantity,
                note: l.note.trim() || undefined,
                selections: selectionsToSend(setMenuById.get(l.setMenuId)!, l.selections),
            })),
        ];
        setSending(true);
        try {
            const created = await phoneOrderService.create({
                clientRequestId,
                pickup,
                zoneId: pickup ? undefined : zoneId,
                lines,
                customerName: name.trim(),
                phone,
                address: pickup ? undefined : address.trim(),
                addressDirections: pickup ? undefined : directions.trim() || undefined,
                note: note.trim() || undefined,
                paymentMethod: chosenPayment === 'counter' ? null : chosenPayment,
                estimatedMinutes: chosenEta,
            });
            toast.success(`${pickup ? 'Gel al' : 'Paket'} #${created.number} mutfağa gönderildi · ${chosenEta} dk.`);
            onCreated?.();
            onClose();
        } catch (err) {
            toast.error(getApiErrorMessage(err, 'Sipariş gönderilemedi.'));
        } finally {
            setSending(false);
        }
    };

    // ── Ürün seçici ─────────────────────────────────────────────────────────────────────────
    const categories: Category[] = (menu?.categories ?? []).filter(c => products.some(p => p.categoryId === c.id));
    const folded = foldSearch(query);
    const filteredProducts = folded
        ? products.filter(p => foldSearch(p.name).includes(folded) || foldSearch(p.categoryName ?? '').includes(folded))
        : categoryId === SET_MENUS_CHIP ? []
            : categoryId ? products.filter(p => p.categoryId === categoryId) : products;
    const filteredSetMenus = folded
        ? setMenus.filter(s => foldSearch(s.name).includes(folded))
        : categoryId === null || categoryId === SET_MENUS_CHIP ? setMenus : [];
    const showSections = !folded && categoryId === null;
    const sections = showSections
        ? [
            ...categories.map(c => ({ key: c.id, title: c.name, items: products.filter(p => p.categoryId === c.id) })),
            { key: 'other', title: 'Diğer', items: products.filter(p => !categories.some(c => c.id === p.categoryId)) },
        ].filter(s => s.items.length > 0)
        : [];
    const resultCount = filteredProducts.length + filteredSetMenus.length;

    const renderProduct = (product: Product) => {
        const qty = productLines.find(l => l.productId === product.id)?.quantity ?? 0;
        const out = !!product.isOutOfStock;
        return (
            <div key={product.id} className="flex items-center justify-between gap-3 border-b border-border py-3 last:border-0">
                <div className="flex min-w-0 items-center gap-3">
                    {product.imageUrl ? (
                        <img src={product.imageUrl} alt="" loading="lazy" className="size-12 shrink-0 rounded-lg object-cover" />
                    ) : (
                        <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-muted">
                            <ImageIcon className="size-5 text-muted-foreground/40" aria-hidden="true" />
                        </span>
                    )}
                    <span className="min-w-0">
                        <span className="block truncate text-body font-medium text-foreground">{product.name}</span>
                        <span className="mt-0.5 block text-label tabular-nums text-muted-foreground">
                            {formatPrice(product.price)} ₺{out && <b className="ml-1.5 font-semibold text-rb-red">Tükendi</b>}
                        </span>
                    </span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                    {qty > 0 && (
                        <>
                            <Button variant="secondary" size="icon-touch" className="rounded-full text-muted-foreground"
                                onClick={() => changeProduct(product, -1)} aria-label={`${product.name} adedini azalt`}>
                                <Minus className="size-4" aria-hidden="true" />
                            </Button>
                            <span aria-live="polite" className="w-5 text-center text-body font-bold tabular-nums text-foreground">{qty}</span>
                        </>
                    )}
                    <Button variant="secondary" size="icon-touch" disabled={out}
                        className="rounded-full border-rb-gold/50 bg-rb-gold-bg text-rb-gold hover:bg-rb-gold-bg/70"
                        onClick={() => changeProduct(product, 1)} aria-label={out ? `${product.name} tükendi` : `${product.name} ekle`}>
                        <Plus aria-hidden="true" />
                    </Button>
                </div>
            </div>
        );
    };
    const renderSetMenu = (setMenu: SetMenu) => (
        <TableSetMenuRow
            key={setMenu.id}
            setMenu={setMenu}
            lines={setLinesByMenu.get(setMenu.id) ?? []}
            onAdd={() => tapSetMenu(setMenu)}
            onRemove={() => setSetLines(prev => removeOneSet(prev, setMenu.id))}
            onEdit={lineId => setSetPicker({ setMenuId: setMenu.id, lineId })}
            onAddDifferent={() => setSetPicker({ setMenuId: setMenu.id, lineId: null })}
        />
    );

    const loading = !loadError && (!menu || !options);

    return (
        <Modal variant="sheet" onClose={onClose} dirty={dirty} overlayClassName="z-80">
            <ModalPanel variant="sheet" className="w-full bg-background md:w-190 lg:w-240">
                <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-card px-5 py-4">
                    <ModalTitle className="flex items-center gap-2.5 font-serif text-heading font-bold text-foreground">
                        <RbPhone className="size-6 text-rb-gold" aria-hidden="true" />Telefon siparişi
                    </ModalTitle>
                    <Button variant="ghost" size="icon-touch" onClick={onClose} aria-label="Kapat" className="text-muted-foreground">
                        <X aria-hidden="true" />
                    </Button>
                </div>

                {loadError ? (
                    <div className="flex-1 overflow-y-auto p-5">
                        <PageError size="touch" title="Telefon siparişi açılamadı"
                            message={getApiErrorMessage(loadError, 'Bağlantınızı kontrol edip tekrar deneyin.')}
                            onRetry={() => { setLoadError(null); setAttempt(a => a + 1); }} />
                    </div>
                ) : loading ? (
                    <div className="flex-1 overflow-hidden p-5"><SkeletonList rows={6} /></div>
                ) : (
                    <>
                        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto md:flex-row md:overflow-hidden">
                            {/* Sol: müşteri, teslimat, sepet, ödeme, süre, not. */}
                            <div className="flex shrink-0 flex-col gap-4 border-border px-5 py-4 md:w-96 md:overflow-y-auto md:border-r">
                                <Field label="Telefon" error={show('phone')}>
                                    <Input size="touch" type="tel" inputMode="tel" autoComplete="off" autoFocus value={phone}
                                        onChange={e => setPhone(formatPhoneInput(e.target.value))} placeholder="05xx xxx xx xx" className="tabular-nums" />
                                </Field>
                                {blocked && blocked.phone === phone && (
                                    <p role="status" className="rounded-lg border border-rb-amber/40 bg-rb-amber-bg px-3 py-2 text-label text-rb-amber">
                                        Bu numara engelli listede{blocked.reason ? `: ${blocked.reason}` : ''}. Yine de sipariş girebilirsiniz.
                                    </p>
                                )}
                                <Field label="Ad soyad" error={show('name')}>
                                    <Input size="touch" value={name} onChange={e => setName(e.target.value)} maxLength={80} autoComplete="off" />
                                </Field>

                                <div role="radiogroup" aria-label="Teslim şekli" className="grid grid-cols-2 gap-2">
                                    {([[false, 'Paket (adrese)'], [true, 'Gel al']] as const).map(([value, label]) => (
                                        <Chip key={label} size="touch" role="radio" aria-checked={pickup === value} selected={pickup === value}
                                            onClick={() => setPickup(value)} className="w-full">
                                            {label}
                                        </Chip>
                                    ))}
                                </div>

                                {!pickup && (
                                    zones.length === 0 ? (
                                        <p className="rounded-lg bg-muted px-3 py-2.5 text-label text-muted-foreground">
                                            Teslimat bölgesi tanımlı değil. Yönetici Ayarlar → Online sipariş → Bölgeler'den ekleyebilir; şimdilik gel al girebilirsiniz.
                                        </p>
                                    ) : (
                                        <>
                                            <Field label="Bölge" error={show('zone')}
                                                hint={zone && zone.minOrderAmount > 0 && subtotal < zone.minOrderAmount
                                                    ? `Bölgenin en az tutarı ${formatPrice(zone.minOrderAmount)} ₺; telefon siparişinde uygulanmaz.`
                                                    : 'Adres bölge dışındaysa en yakın bölgeyi seçin; ücret oradan gelir.'}>
                                                <NativeSelect size="touch" value={zoneId} onChange={e => setZoneId(e.target.value)}>
                                                    <option value="">Bölge seçin</option>
                                                    {zones.map(z => (
                                                        <option key={z.id} value={z.id}>{z.name} · {z.fee > 0 ? `${formatPrice(z.fee)} ₺` : 'ücretsiz'}</option>
                                                    ))}
                                                </NativeSelect>
                                            </Field>
                                            <Field label="Adres" error={show('address')}>
                                                <Textarea value={address} onChange={e => setAddress(e.target.value)} rows={2} maxLength={400} />
                                            </Field>
                                            <Field label="Adres tarifi (isteğe bağlı)">
                                                <Input size="touch" value={directions} onChange={e => setDirections(e.target.value)} maxLength={300}
                                                    placeholder="Örn. eczanenin üstü, 3. kat" />
                                            </Field>
                                        </>
                                    )
                                )}

                                <CartSummary
                                    itemCount={itemCount}
                                    error={show('cart')}
                                    lines={[
                                        ...cartSets.map(l => {
                                            const s = setMenuById.get(l.setMenuId)!;
                                            return { key: l.id, quantity: l.quantity, name: s.name, total: setUnitPrice(s, l.selections) * l.quantity, note: null as ReactNode };
                                        }),
                                        ...cartProducts.map(l => {
                                            const p = productById.get(l.productId)!;
                                            return {
                                                key: l.productId,
                                                quantity: l.quantity,
                                                name: p.name,
                                                total: p.price * l.quantity,
                                                note: noteFor === l.productId ? (
                                                    <Input size="sm" autoFocus value={l.note} maxLength={300}
                                                        onChange={e => setProductNote(l.productId, e.target.value)}
                                                        onBlur={() => setNoteFor(null)}
                                                        onKeyDown={e => { if (e.key === 'Enter') setNoteFor(null); }}
                                                        placeholder="Ürün notu (örn. acısız)" aria-label={`${p.name} ürün notu`} />
                                                ) : (
                                                    <button type="button" onClick={() => setNoteFor(l.productId)}
                                                        className={cn('max-w-full truncate rounded-sm py-0.5 text-left text-xs pointer-coarse:min-h-11', FOCUS,
                                                            l.note ? 'text-rb-amber' : 'text-muted-foreground hover:text-foreground')}>
                                                        {l.note ? `Not: ${l.note}` : 'Not ekle'}
                                                    </button>
                                                ),
                                            };
                                        }),
                                    ]}
                                />

                                <ChoiceGroup label="Ödeme">
                                    {paymentChoices.map(c => (
                                        <Chip key={String(c.value)} size="touch" role="radio" aria-checked={chosenPayment === c.value}
                                            selected={chosenPayment === c.value} onClick={() => setPayment(c.value)}>
                                            {c.label}
                                        </Chip>
                                    ))}
                                </ChoiceGroup>

                                <ChoiceGroup label={pickup ? 'Hazır olma süresi' : 'Müşteriye söylenen süre'}>
                                    {etaChoices.map(m => (
                                        <Chip key={m} size="touch" role="radio" aria-checked={chosenEta === m} selected={chosenEta === m}
                                            onClick={() => setEta(m)} className="tabular-nums">
                                            {m} dk
                                        </Chip>
                                    ))}
                                </ChoiceGroup>

                                <Field label="Sipariş notu (isteğe bağlı)">
                                    <Textarea value={note} onChange={e => setNote(e.target.value)} rows={2} maxLength={500}
                                        placeholder="Örn. zile basmayın, çatal bıçak istemiyor" />
                                </Field>
                            </div>

                            {/* Sağ: ürün seçici (masa panelindekiyle aynı: arama, Tümü, Menüler, kategoriler). */}
                            <div className="flex min-h-0 min-w-0 flex-1 flex-col border-t border-border md:border-t-0">
                                <div className="shrink-0 px-5 pt-4">
                                    <div className="relative">
                                        <RbSearch className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                                        <Input type="search" size="touch" value={query} onChange={e => setQuery(e.target.value)}
                                            onKeyDown={e => {
                                                if (e.key === 'Escape' && query) { e.preventDefault(); e.stopPropagation(); setQuery(''); }
                                            }}
                                            placeholder="Ürün ara…" aria-label="Ürün ara (tüm kategorilerde)" enterKeyHint="search" autoComplete="off"
                                            className="pl-9 [&::-webkit-search-cancel-button]:hidden" />
                                    </div>
                                </div>
                                <div className="flex max-h-32 shrink-0 flex-wrap gap-2 overflow-y-auto border-b border-border px-5 py-3">
                                    <Chip size="touch" selected={!folded && categoryId === null} onClick={() => { setCategoryId(null); setQuery(''); }}>Tümü</Chip>
                                    {setMenus.length > 0 && (
                                        <Chip size="touch" selected={!folded && categoryId === SET_MENUS_CHIP}
                                            onClick={() => { setCategoryId(SET_MENUS_CHIP); setQuery(''); }}>Menüler</Chip>
                                    )}
                                    {categories.map(c => (
                                        <Chip key={c.id} size="touch" selected={!folded && categoryId === c.id}
                                            onClick={() => { setCategoryId(c.id); setQuery(''); }}>{c.name}</Chip>
                                    ))}
                                </div>
                                <div className="px-5 md:min-h-0 md:flex-1 md:overflow-y-auto">
                                    {folded && (
                                        <p className="pt-3 text-xs text-muted-foreground" aria-live="polite">
                                            Tüm kategorilerde “{query.trim()}”: {resultCount} ürün
                                        </p>
                                    )}
                                    {resultCount === 0 ? (
                                        <p className="py-8 text-center text-body text-muted-foreground">{folded ? 'Aramaya uyan ürün yok' : 'Ürün bulunamadı'}</p>
                                    ) : showSections ? (
                                        <>
                                            {filteredSetMenus.length > 0 && (
                                                <section aria-label="Menüler">
                                                    <SectionTitle>Menüler</SectionTitle>
                                                    {filteredSetMenus.map(renderSetMenu)}
                                                </section>
                                            )}
                                            {sections.map(s => (
                                                <section key={s.key} aria-label={s.title}>
                                                    <SectionTitle>{s.title}</SectionTitle>
                                                    {s.items.map(renderProduct)}
                                                </section>
                                            ))}
                                        </>
                                    ) : (
                                        <>
                                            {filteredSetMenus.map(renderSetMenu)}
                                            {filteredProducts.map(renderProduct)}
                                        </>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Alt: toplam ve tek ana eylem. */}
                        <div className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-3 border-t border-border bg-card px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                            <dl className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-4 gap-y-0.5 text-label text-muted-foreground">
                                <div className="flex gap-1"><dt>Ara toplam</dt><dd className="tabular-nums text-foreground">{formatPrice(subtotal)} ₺</dd></div>
                                {!pickup && <div className="flex gap-1"><dt>Teslimat</dt><dd className="tabular-nums text-foreground">{formatPrice(fee)} ₺</dd></div>}
                                <div className="flex items-baseline gap-1.5">
                                    <dt className="font-semibold text-foreground">Toplam</dt>
                                    <dd className="text-title font-bold tabular-nums text-foreground">{formatPrice(total)} ₺</dd>
                                </div>
                            </dl>
                            <Button variant="primary" size="touch" className="w-full sm:w-auto" onClick={submit} loading={sending}>
                                {sending ? 'Gönderiliyor…' : 'Siparişi mutfağa gönder'}
                            </Button>
                        </div>
                    </>
                )}

                {/* Menü seçim penceresi (masa panelindekiyle aynı): panelin altından açılır. */}
                {setPicker && pickerSetMenu && (
                    <SetMenuSheet
                        key={`${setPicker.setMenuId}:${setPicker.lineId ?? 'new'}`}
                        setMenu={pickerSetMenu}
                        line={pickerSetLine}
                        onChange={(selections, lineNote) => {
                            if (setPicker.lineId) setSetLines(prev => updateSetLine(prev, setPicker.lineId!, { selections, note: lineNote }));
                        }}
                        onAdd={(selections, lineNote) => setSetLines(prev => addSet(prev, pickerSetMenu.id, selections, lineNote))}
                        onClose={closeSetPicker}
                    />
                )}
            </ModalPanel>
        </Modal>
    );
}

function SectionTitle({ children }: { children: ReactNode }) {
    return (
        <h3 className="sticky top-0 z-10 -mx-5 border-b border-border bg-background/95 px-5 pb-1.5 pt-4 text-label font-bold uppercase tracking-wide text-muted-foreground backdrop-blur-sm">
            {children}
        </h3>
    );
}

function ChoiceGroup({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="flex flex-col gap-2">
            <span className="text-label font-semibold text-foreground">{label}</span>
            <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">{children}</div>
        </div>
    );
}

// Sepetin özeti (sol sütunda): adet, ad, tutar; ürün satırında not. Adet seçicide değişir.
function CartSummary({ itemCount, error, lines }: {
    itemCount: number;
    error: string | null;
    lines: { key: string; quantity: number; name: string; total: number; note: ReactNode }[];
}) {
    return (
        <section aria-label="Sepet" className="flex flex-col gap-1.5 rounded-xl border border-border bg-card px-3.5 py-3">
            <span className="text-label font-semibold text-foreground tabular-nums">Sepet{itemCount > 0 ? ` (${itemCount} ürün)` : ''}</span>
            {lines.length === 0 ? (
                <p className={cn('text-label', error ? 'text-rb-red' : 'text-muted-foreground')} role={error ? 'alert' : undefined}>
                    {error ?? 'Ürünleri sağdaki listeden ekleyin.'}
                </p>
            ) : (
                <ul className="flex flex-col divide-y divide-border">
                    {lines.map(l => (
                        <li key={l.key} className="flex flex-col py-1.5">
                            <span className="flex items-baseline justify-between gap-3 text-body">
                                <span className="min-w-0 truncate text-foreground"><b className="tabular-nums">{l.quantity}×</b> {l.name}</span>
                                <span className="shrink-0 tabular-nums text-muted-foreground">{formatPrice(l.total)} ₺</span>
                            </span>
                            {l.note}
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}

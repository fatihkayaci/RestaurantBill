import { useState, type ReactNode } from 'react';
import {
    AlertCircle, Armchair, ArrowRight, BellRing, Check, ChevronDown, ChevronRight, Receipt, ReceiptText, RotateCw, ShoppingBasket, UtensilsCrossed, Wallet, X,
} from 'lucide-react';
import { ORDER_REQUEST_PENDING, ORDER_REQUEST_REJECTED, type PublicTableBill } from '@/features/customerSite/types';
import { formatPrice } from '@/lib/format';
import { cn } from '@/lib/utils';
import { formatClock, type TableActionState } from '../useTableAction';
import type { TableBillStatus } from '../useTableBill';
import type { SentOrderRequest } from '../useTableOrderRequests';
import { parsePaidAt, timeOf } from './qrModel';
import type { QrPaymentMethod } from './qrPayments';
import { BillLines, RequestList, StatusChip } from './QrOrders';
import { isCounting, isWaiting, type TableAction } from './tableAction';
import { BillRequestButton, WaiterCallButton } from './TableActionButton';
import { DockedPanel } from './QrDock';
import Sheet from '../delivery/Sheet';
import { card, column, displayTitle, focusRing, primaryButton } from './qrUi';

// Hesabım sekmesi (sipariş durumu şeridi, masanın adisyonu, Hesap iste ve Öde / ödeme yöntemi penceresi), alt
// gezinme çubuğu (Menü, Sepetim, Hesabım sekmeleri; Garson Çağır düğmesi) ve sepet çubuğu.

export type QrTab = 'menu' | 'cart' | 'account';

function EmptyState({ icon, title, text, action }: { icon: ReactNode; title: string; text: string; action?: ReactNode }) {
    return (
        <div className={cn(card, 'flex flex-col items-center px-6 py-10 text-center')}>
            <span aria-hidden="true" className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--site-accent-soft)] text-[var(--site-accent-text)]">{icon}</span>
            <h2 className="m-0 mt-4 text-title font-extrabold">{title}</h2>
            <p className="m-0 mt-1 max-w-xs text-body leading-relaxed text-[var(--site-sub)]">{text}</p>
            {action}
        </div>
    );
}

// ── Hesabım ──────────────────────────────────────────────────────────────────────────────────

interface AccountTabProps {
    tableName: string;
    regionName: string;
    /** Masanın ortak hesabı (açık hesap; ya da bu telefonun sipariş verdiği, az önce ödenen hesap); yoksa null. */
    bill: PublicTableBill | null;
    /** Hesabın yüklenme durumu: yüklenirken iskelet, yüklenemezse "açık hesap yok" yerine hata ve Tekrar dene. */
    billStatus: TableBillStatus;
    onRetryBill: () => void;
    requests: SentOrderRequest[];
    onOpenMenu: () => void;
    /** Kapalıysa (admin ayarı) null. */
    billRequest: TableAction | null;
    callWaiter: TableAction | null;
    /** Ödeme yöntemleri (qrPayments.ts); boşsa "Öde" düğmesi yok. */
    paymentMethods: QrPaymentMethod[];
    /** Sepette gönderilmemiş ürün adedi: Hesabım'ın başında "Sepetinizde gönderilmemiş n ürün var" ve sepete dönüş. */
    unsentCount: number;
    onOpenCart: () => void;
}

// Hesabım tek bir adisyon: (varsa) üstte onay bekleyen / onaylanmayan siparişlerin ince şeridi; masanın hesabı kâğıt
// fiş olarak (masa ve durum, kalemler, kesik çizgi, toplam; kısmen ödendiyse Ödenen ve Kalan). İşlemler alt çubuğun
// üstündeki yapışık panelde: kısa Toplam / Kalan satırı, "Hesap iste" ve "Öde" (yöntem penceresi); tek işlem varsa tam
// genişlik, işlem yoksa (hesap ödendi, ya da hesap görünmüyor ve istenemiyor) panel yok. Hesap görünmüyorsa tek sade kart.
export function AccountTab({ tableName, regionName, bill, billStatus, onRetryBill, requests, onOpenMenu, billRequest, callWaiter, paymentMethods, unsentCount, onOpenCart }: AccountTabProps) {
    const paidAtMs = parsePaidAt(bill?.paidAt);
    const tableLabel = regionName ? `${tableName} · ${regionName}` : tableName;
    const paid = !!bill?.isPaid;
    const [payOpen, setPayOpen] = useState(false);
    // Masada açık hesap varken masadaki her telefon garsondan hesap isteyebilir.
    const showBillRequest = !!billRequest && !paid && !!bill;
    const showPay = !!bill && !paid && paymentMethods.length > 0;

    const docked = !paid && (showBillRequest || showPay);
    const partlyPaid = !!bill && bill.paid > 0;

    return (
        // Yapışık panel varken sütun en az ekran boyu; panel alt çubuğun arkasına kadar iner ve alt boşluğu kendi verir.
        <div className={cn(column, 'flex flex-col gap-4 px-4 pt-5', docked ? 'min-h-dvh' : 'pb-[calc(112px+env(safe-area-inset-bottom))]')}>
            <h1 className={cn(displayTitle, 'text-display')}>Hesabım</h1>

            {/* En sık karışıklık: sepete eklenen ürün gönderilmeden hesapta görünmez. */}
            {unsentCount > 0 && <UnsentCartNotice count={unsentCount} onOpenCart={onOpenCart} />}

            <RequestBanner requests={requests} paidAtMs={paidAtMs} callWaiter={callWaiter} />

            {/* Hata asla "açık hesap yok" gibi görünmez: hesap gelmediyse hata kartı, eldeki hesap eskiyse üstte şerit. */}
            {bill && billStatus === 'error' && <BillError onRetry={onRetryBill} stale />}
            {bill ? <BillReceipt tableLabel={tableLabel} bill={bill} paidAtMs={paidAtMs} />
                : billStatus === 'loading' ? <BillSkeleton />
                    : billStatus === 'error' ? <BillError onRetry={onRetryBill} />
                        : <NoBill tableLabel={tableLabel} hasRequests={requests.length > 0} onOpenMenu={onOpenMenu} />}

            {paid && (
                <p className="m-0 flex items-center justify-center gap-2 text-body font-semibold text-[var(--site-sub)]">
                    <Check className="h-4 w-4 shrink-0 text-[var(--site-ok)]" strokeWidth={3} aria-hidden="true" />Hesabınız ödendi, teşekkürler.
                </p>
            )}

            {docked && (
                <DockedPanel label="Hesap işlemleri">
                    {bill && (
                        <p className="m-0 flex items-baseline justify-between gap-3 pb-2.5 pt-0.5">
                            <span className="text-body font-bold">{partlyPaid ? 'Kalan' : 'Toplam'}</span>
                            <span className="text-heading font-extrabold leading-none tabular-nums">{formatPrice(partlyPaid ? bill.remaining : bill.total)} ₺</span>
                        </p>
                    )}
                    <div className={cn('grid gap-2.5', showBillRequest && showPay && 'grid-cols-2')}>
                        {showBillRequest && billRequest && <BillRequestButton action={billRequest} variant="outline" compact={showPay} />}
                        {showPay && (
                            <button type="button" onClick={() => setPayOpen(true)} aria-haspopup="dialog" className={cn(primaryButton, 'w-full px-3')}>
                                <Wallet className="h-5 w-5" aria-hidden="true" />Öde
                            </button>
                        )}
                    </div>
                </DockedPanel>
            )}

            {payOpen && <PaySheet methods={paymentMethods} onClose={() => setPayOpen(false)} />}
        </div>
    );
}

/** "Ödeme yöntemi" penceresi: qrPayments.ts'deki yöntemler; seçilince pencere kapanır, yöntemin kendi akışı açılır. */
function PaySheet({ methods, onClose }: { methods: QrPaymentMethod[]; onClose: () => void }) {
    return (
        <Sheet title="Ödeme yöntemi" onClose={onClose} bottom>
            <ul className="m-0 flex list-none flex-col gap-2 p-0 pb-[env(safe-area-inset-bottom)]">
                {methods.map(method => (
                    <li key={method.id}>
                        <button type="button" onClick={() => { onClose(); method.onSelect(); }}
                            className={cn(card, 'flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:border-[var(--site-border-strong)]', focusRing)}>
                            <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--site-accent-soft)] text-[var(--site-accent-text)]">
                                <method.icon className="h-5 w-5" />
                            </span>
                            <span className="min-w-0 flex-1">
                                <span className="block text-body font-extrabold leading-tight">{method.title}</span>
                                <span className="mt-0.5 block text-label leading-snug text-[var(--site-sub)]">{method.description}</span>
                            </span>
                            <ChevronRight className="h-5 w-5 shrink-0 text-[var(--site-sub)]" aria-hidden="true" />
                        </button>
                    </li>
                ))}
            </ul>
        </Sheet>
    );
}

/**
 * Bu telefonun onay bekleyen ya da onaylanmayan (son ödemeden sonraki) siparişleri için ince şerit; yoksa hiç yok.
 * Dokununca yerinde açılır: saat, tek satır özet, durum, garsonun nedeni; onaylanmayan varsa "Garson çağır".
 */
function RequestBanner({ requests, paidAtMs, callWaiter }: { requests: SentOrderRequest[]; paidAtMs: number | null; callWaiter: TableAction | null }) {
    const [open, setOpen] = useState(false);
    const pending = requests.filter(r => r.status === ORDER_REQUEST_PENDING);
    const rejected = requests.filter(r => r.status === ORDER_REQUEST_REJECTED && (paidAtMs == null || r.sentAt > paidAtMs));
    const shown = [...rejected, ...pending].sort((a, b) => b.sentAt - a.sentAt);
    const text = [
        rejected.length > 0 ? `${rejected.length} sipariş onaylanmadı` : '',
        pending.length > 0 ? `${pending.length} sipariş garson onayı bekliyor` : '',
    ].filter(Boolean).join(' · ');
    const bad = rejected.length > 0;

    return (
        <div aria-live="polite">
            {shown.length > 0 && (
                <div className={cn('rounded-2xl border', bad ? 'border-[var(--site-error-line)] bg-[var(--site-error-bg)]' : 'border-[var(--site-border)] bg-[var(--site-alt)]')}>
                    <button type="button" onClick={() => setOpen(v => !v)} aria-expanded={open} aria-controls="siparis-durumu"
                        className={cn('flex min-h-12 w-full items-center gap-2.5 rounded-2xl px-4 py-2 text-left text-body font-bold', focusRing,
                            bad ? 'text-[var(--site-error)]' : 'text-[var(--site-text)]')}>
                        <span aria-hidden="true" className={cn('h-2.5 w-2.5 shrink-0 rounded-full', bad ? 'bg-[var(--site-error)]' : 'bg-[#D97706] motion-safe:animate-pulse')} />
                        <span className="min-w-0 flex-1">{text}</span>
                        <ChevronDown className={cn('h-5 w-5 shrink-0 opacity-70 transition-transform motion-reduce:transition-none', open && 'rotate-180')} aria-hidden="true" />
                    </button>
                    <div id="siparis-durumu" hidden={!open} className="px-4 pb-3">
                        <RequestList requests={shown} paidAtMs={paidAtMs} />
                        {bad && callWaiter && <WaiterCallButton action={callWaiter} variant="outline" className="mt-2" />}
                    </div>
                </div>
            )}
        </div>
    );
}

/** Fişin alt kenarı: kesik dişli (tema renginde, yalnız maske). */
const receiptEdge = {
    WebkitMask: 'linear-gradient(#000 0 0) top / 100% calc(100% - 7px) no-repeat, conic-gradient(from -45deg at bottom, #0000, #000 1deg 89deg, #0000 90deg) bottom / 14px 7px repeat-x',
    mask: 'linear-gradient(#000 0 0) top / 100% calc(100% - 7px) no-repeat, conic-gradient(from -45deg at bottom, #0000, #000 1deg 89deg, #0000 90deg) bottom / 14px 7px repeat-x',
} as const;

const dashed = 'border-t border-dashed border-[var(--site-border-strong)]';

/** Masanın adisyonu: masa ve durum çipi, kalemler, kesik çizgi, toplam; kısmen ödendiyse Ödenen ve vurgulu Kalan. */
function BillReceipt({ tableLabel, bill, paidAtMs }: { tableLabel: string; bill: PublicTableBill; paidAtMs: number | null }) {
    const partlyPaid = !bill.isPaid && bill.paid > 0;
    return (
        <section aria-label="Masanın hesabı" className="drop-shadow-[0_0_0.5px_var(--site-border-strong)]">
            <div style={receiptEdge} className="bg-[var(--site-card)] px-4 pb-6 pt-4 text-[var(--site-text)]">
                <div className="flex items-center justify-between gap-3">
                    <p className="m-0 inline-flex min-w-0 items-center gap-2 text-body font-bold">
                        <Armchair className="h-4 w-4 shrink-0 text-[var(--site-accent-text)]" aria-hidden="true" />
                        <span className="truncate">{tableLabel}</span>
                    </p>
                    {bill.isPaid ? <StatusChip tone="paid">{paidAtMs != null ? `Ödendi · ${timeOf(paidAtMs)}` : 'Ödendi'}</StatusChip>
                        : <StatusChip tone="open">Açık hesap</StatusChip>}
                </div>

                <div className={cn(dashed, 'mt-3 pt-1')}>
                    <BillLines items={bill.items} collapsible />
                </div>

                <dl className={cn(dashed, 'm-0 mt-2 flex flex-col gap-1.5 pt-3')}>
                    {bill.isPaid ? (
                        <>
                            {bill.discount > 0 && (
                                <>
                                    <TotalRow label="Toplam" value={bill.total} />
                                    <TotalRow label="İndirim" value={-bill.discount} />
                                </>
                            )}
                            <TotalRow label="Ödenen" value={bill.paid} big />
                        </>
                    ) : partlyPaid ? (
                        <>
                            <TotalRow label="Toplam" value={bill.total} />
                            <TotalRow label="Ödenen" value={bill.paid} ok />
                            <TotalRow label="Kalan" value={bill.remaining} big />
                        </>
                    ) : (
                        <TotalRow label="Toplam" value={bill.total} big />
                    )}
                </dl>
            </div>
        </section>
    );
}

function TotalRow({ label, value, big = false, ok = false }: { label: string; value: number; big?: boolean; ok?: boolean }) {
    return (
        <div className={cn('flex items-baseline justify-between gap-3', big && 'mt-0.5')}>
            <dt className={cn(big ? 'text-body font-extrabold' : 'text-label font-semibold text-[var(--site-sub)]')}>{label}</dt>
            <dd className={cn('m-0 tabular-nums', big ? 'text-display font-extrabold leading-none' : 'text-body font-bold',
                ok && 'text-[var(--site-ok)]')}>
                {value < 0 ? '−' : ''}{formatPrice(Math.abs(value))} ₺
            </dd>
        </div>
    );
}

/** Sepette garsona gönderilmemiş ürün var: hesapta görünmez, önce gönderilmeli. */
function UnsentCartNotice({ count, onOpenCart }: { count: number; onOpenCart: () => void }) {
    return (
        <section aria-label="Gönderilmemiş sepet" role="status"
            className="flex items-center gap-3 rounded-2xl border border-[var(--site-accent)] bg-[var(--site-accent-soft)] py-3 pl-4 pr-2">
            <ShoppingBasket className="h-5 w-5 shrink-0 text-[var(--site-accent-text)]" aria-hidden="true" />
            <p className="m-0 min-w-0 flex-1 text-body leading-snug">
                <b className="font-extrabold">Sepetinizde gönderilmemiş {count} ürün var.</b>{' '}
                <span className="text-[var(--site-sub)]">Garsona gönderilince hesaba eklenir.</span>
            </p>
            <button type="button" onClick={onOpenCart}
                className={cn('inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl bg-[var(--site-accent)] px-3.5 text-body font-extrabold text-[var(--site-on-accent)]', focusRing)}>
                Sepete git<ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
        </section>
    );
}

/** Hesap ilk kez yüklenirken fiş şeklinde iskelet. */
function BillSkeleton() {
    const bar = 'animate-pulse rounded-full bg-[var(--site-alt)] motion-reduce:animate-none';
    return (
        <div role="status" aria-label="Hesap yükleniyor" className={cn(card, 'flex flex-col gap-3 px-4 py-4')}>
            <div className={cn(bar, 'h-5 w-32')} />
            <div className={cn(bar, 'h-4 w-full')} />
            <div className={cn(bar, 'h-4 w-4/5')} />
            <div className={cn(bar, 'mt-2 h-7 w-28 self-end')} />
        </div>
    );
}

/**
 * Hesap yüklenemedi. stale: elde önceki hesap var (altında görünür), yalnız ince şerit; yoksa kart. Tekrar dene hemen
 * yeniden sorar (yoklama da kendiliğinden sürer).
 */
function BillError({ onRetry, stale = false }: { onRetry: () => void; stale?: boolean }) {
    return (
        <div role="alert" className={cn('flex items-center gap-3 rounded-2xl border border-[var(--site-error-line)] bg-[var(--site-error-bg)] text-[var(--site-error)]',
            stale ? 'py-2 pl-4 pr-2' : 'flex-wrap px-4 py-4')}>
            <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
            <p className={cn('m-0 min-w-0 flex-1 text-body leading-snug', !stale && 'basis-[calc(100%-2rem)]')}>
                {stale ? 'Son hesap bilgisi alınamadı; gördüğünüz tutar eski olabilir.'
                    : <><b className="font-extrabold">Hesap yüklenemedi.</b> Bağlantınızı kontrol edip tekrar deneyin; sorun sürerse garsona haber verin.</>}
            </p>
            <button type="button" onClick={onRetry}
                className={cn('inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--site-error-line)] bg-[var(--site-card)] px-3.5 text-body font-bold text-[var(--site-error)]', !stale && 'ml-8', focusRing)}>
                <RotateCw className="h-4 w-4" aria-hidden="true" />Tekrar dene
            </button>
        </div>
    );
}

/** Masada açık hesap yoksa tek sade kart. */
function NoBill({ tableLabel, hasRequests, onOpenMenu }: { tableLabel: string; hasRequests: boolean; onOpenMenu: () => void }) {
    return (
        <section aria-label="Masanın hesabı" className={cn(card, 'flex items-start gap-3 px-4 py-4')}>
            <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--site-alt)] text-[var(--site-sub)]">
                <Receipt className="h-5 w-5" />
            </span>
            <div className="min-w-0 text-body leading-relaxed text-[var(--site-sub)]">
                <p className="m-0 text-label font-semibold">{tableLabel}</p>
                <p className="m-0 font-extrabold text-[var(--site-text)]">Henüz açık hesap yok</p>
                <p className="m-0">
                    {hasRequests ? 'Siparişiniz garson onaylayınca burada görünür.' : 'Masanın onaylanan siparişleri burada görünür.'}
                </p>
                <button type="button" onClick={onOpenMenu}
                    className={cn('-ml-1 mt-1 inline-flex min-h-11 items-center gap-1 rounded-xl px-1 text-body font-bold text-[var(--site-accent-text)]', focusRing)}>
                    Menüye göz at<ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
            </div>
        </section>
    );
}

// ── Alt çubuklar ─────────────────────────────────────────────────────────────────────────────

/**
 * Alt çubuğun üstündeki kısa bildirim. cart: "Sepete eklendi" (sepet çubuğu nabız atar); info: garson/hesap sonucu;
 * live: canlı bağlantıdan gelen sessiz haber ("Masanıza eklendi", "Siparişiniz onaylandı"), dokununca onTap.
 */
export interface BarToast {
    id: number;
    text: string;
    kind?: 'cart' | 'info' | 'live';
    /** Şerit dokunulabilir (ör. Hesabım'ı açar). */
    onTap?: () => void;
    /** Dokunulabilir şeridin ekran okuyucu için ek açıklaması ("Hesabım'ı aç"). */
    tapLabel?: string;
}

/**
 * Alt gezinme: Menü, Sepetim (ürün sayısı), Garson Çağır (işlem; admin kapattıysa yok) ve Hesabım (onay bekleyen
 * sayısı). Seçili sekme vurgu renkli dolu hap. Garson Çağır'da onay penceresi yok: simge yeşil onaya döner, altında
 * bekleme süresi ("0:45") sayar; sonucu üstteki kısa şerit ve ekran okuyucu bildirimi söyler. Üstünde (varsa) sepet çubuğu.
 */
export function BottomBar({ tab, onTab, cartCount, pendingCount, cart, toast, callWaiter }: {
    tab: QrTab; onTab: (tab: QrTab) => void; cartCount: number; pendingCount: number;
    /** Menü sekmesinde, sepet doluysa ve sipariş açıksa sepet çubuğu. */
    cart: { count: number; total: number; onOpen: () => void } | null;
    /** Son eklemenin ya da işlemin kısa bildirimi (birkaç saniye görünür); null: yok. */
    toast: BarToast | null;
    callWaiter: TableAction | null;
}) {
    // Hata şeridi kapatılınca aynı hata yeniden gösterilmez; yeni denemede (durum değişir) yine görünür.
    const [dismissed, setDismissed] = useState<TableActionState | null>(null);
    const failed = callWaiter && callWaiter.state.status === 'error' && callWaiter.state !== dismissed ? callWaiter : null;
    const errorMessage = failed?.state.status === 'error' ? failed.state.message : null;
    const bump = toast && (toast.kind ?? 'cart') === 'cart' ? toast : null;
    // Hesabım'dayken "Hesabım'ı aç" anlamsız: şerit düz bildirim olur, alttaki düğmelere dokunuşu engellemez.
    const tappable = !!toast?.onTap && tab !== 'account';
    // Garson çağır geri sayımı (3 sn): sürerken üstte "Garson çağrılıyor… 3 · İptal" şeridi; iptal edilince kısa "İptal edildi".
    const counting = callWaiter && isCounting(callWaiter) ? callWaiter : null;
    const cancelledNote = !!callWaiter?.cancelled && !counting;
    const columns = 3 + Number(!!callWaiter);

    return (
        <div className="fixed inset-x-0 bottom-0 z-30">
            {/* Ekran okuyucu bildirimi her zaman yerinde; görünen şerit yalnız bildirim varken. Dokunuşları engellemez. */}
            <div className={cn(column, 'pointer-events-none flex justify-center px-3 pb-2')} aria-live="polite" role="status">
                {cancelledNote && !errorMessage && (
                    <p className="qr-toast m-0 flex max-w-full items-center gap-2 rounded-full bg-[var(--site-text)] py-2 pl-2.5 pr-4 text-body font-bold text-[var(--site-bg)] shadow-[0_8px_20px_-8px_rgba(0,0,0,0.45)]">
                        <span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--site-bg)_18%,transparent)]">
                            <X className="h-3.5 w-3.5" strokeWidth={3.25} />
                        </span>
                        <span className="min-w-0 truncate">Garson çağrısı iptal edildi</span>
                    </p>
                )}
                {toast && !errorMessage && !counting && !cancelledNote && !tappable && (
                    <p key={toast.id} className="qr-toast m-0 flex max-w-full items-center gap-2 rounded-full bg-[var(--site-text)] py-2 pl-2.5 pr-4 text-body font-bold text-[var(--site-bg)] shadow-[0_8px_20px_-8px_rgba(0,0,0,0.45)]">
                        <span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--site-ok)] text-[var(--site-ok-bg)]">
                            <Check className="h-3.5 w-3.5" strokeWidth={3.25} />
                        </span>
                        <span className="min-w-0 truncate">{toast.text}</span>
                    </p>
                )}
                {/* Canlı haber: aynı şerit, dokununca Hesabım. Kap dokunuşları geçirir, yalnız şerit dokunulabilir. */}
                {toast && !errorMessage && !counting && !cancelledNote && tappable && (
                    <button key={toast.id} type="button" onClick={toast.onTap}
                        className={cn('qr-toast pointer-events-auto flex min-h-11 max-w-full items-center gap-2 rounded-full bg-[var(--site-text)] py-2 pl-2.5 pr-3 text-left text-body font-bold text-[var(--site-bg)] shadow-[0_8px_20px_-8px_rgba(0,0,0,0.45)]', focusRing)}>
                        <span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--site-ok)] text-[var(--site-ok-bg)]">
                            <Check className="h-3.5 w-3.5" strokeWidth={3.25} />
                        </span>
                        <span className="min-w-0 truncate">{toast.text}</span>
                        {toast.tapLabel && <span className="sr-only">. {toast.tapLabel}</span>}
                        <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 opacity-70" />
                    </button>
                )}
            </div>
            {counting && (
                <div className={cn(column, 'px-3 pb-2')}>
                    <div className="flex items-center gap-3 rounded-2xl bg-[var(--site-text)] py-1.5 pl-4 pr-1.5 text-[var(--site-bg)] shadow-[0_8px_20px_-8px_rgba(0,0,0,0.45)]">
                        <BellRing className="h-5 w-5 shrink-0 motion-safe:animate-pulse" aria-hidden="true" />
                        <p className="m-0 min-w-0 flex-1 text-body font-bold" aria-hidden="true">
                            Garson çağrılıyor… <span className="tabular-nums">{counting.countdown}</span>
                        </p>
                        <button type="button" onClick={counting.cancel}
                            className={cn('min-h-11 shrink-0 rounded-xl bg-[color-mix(in_srgb,var(--site-bg)_18%,transparent)] px-5 text-body font-extrabold', focusRing)}>
                            İptal<span className="sr-only"> (garson çağrısı)</span>
                        </button>
                    </div>
                </div>
            )}
            {errorMessage && failed && (
                <div className={cn(column, 'px-3 pb-2')}>
                    <p role="alert" className="m-0 flex items-start gap-2 rounded-2xl border border-[var(--site-error-line)] bg-[var(--site-error-bg)] py-2 pl-3.5 pr-1 text-body font-semibold text-[var(--site-error)] shadow-[0_8px_20px_-10px_rgba(0,0,0,0.35)]">
                        <span className="min-w-0 flex-1 py-1.5">{errorMessage}</span>
                        <button type="button" onClick={() => setDismissed(failed.state)} aria-label="Uyarıyı kapat"
                            className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-full', focusRing)}>
                            <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                    </p>
                </div>
            )}
            {cart && (
                <div className={cn(column, 'px-3 pb-2')}>
                    <button type="button" onClick={cart.onOpen} aria-label={`Sepetim: ${cart.count} ürün, ${formatPrice(cart.total)} ₺. Sepeti aç`}
                        className={cn('flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl bg-[var(--site-accent)] py-2 pl-4 pr-2 text-[var(--site-on-accent)] shadow-[0_14px_30px_-12px_rgba(0,0,0,0.45)] transition-opacity hover:opacity-95', focusRing,
                            bump && 'qr-cart-bump')}
                        key={bump?.id ?? 'cart'}>
                        <span className="flex min-w-0 items-center gap-3 text-body font-extrabold">
                            <ShoppingBasket className="h-5 w-5 shrink-0" aria-hidden="true" />
                            <span className="tabular-nums">{cart.count} Ürün</span>
                            <span aria-hidden="true" className="h-4 w-px bg-current opacity-40" />
                            <span className="tabular-nums">{formatPrice(cart.total)} ₺</span>
                        </span>
                        <span className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[color-mix(in_srgb,var(--site-on-accent)_16%,transparent)] px-3.5 text-body font-extrabold">
                            Sepetim<ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </span>
                    </button>
                </div>
            )}
            <nav aria-label="Masa menüsü" className="rounded-t-[22px] border-t border-[var(--site-border)] bg-[color-mix(in_srgb,var(--site-card)_96%,transparent)] pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_-18px_rgba(0,0,0,0.35)] backdrop-blur-[12px]">
                <ul className={cn(column, 'grid list-none gap-1 px-2 py-2')} style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
                    <li>
                        <TabButton active={tab === 'menu'} onClick={() => onTab('menu')} icon={<UtensilsCrossed className="h-[22px] w-[22px]" />} label="Menü" />
                    </li>
                    <li>
                        <TabButton active={tab === 'cart'} onClick={() => onTab('cart')} icon={<ShoppingBasket className="h-[22px] w-[22px]" />} label="Sepetim"
                            badge={cartCount > 0 ? cartCount : null} srExtra={cartCount > 0 ? `, sepette ${cartCount} ürün` : ', sepet boş'} />
                    </li>
                    {callWaiter && (
                        <li>
                            <ActionButton action={callWaiter} icon={<BellRing className="h-[22px] w-[22px]" />} label="Garson Çağır"
                                busyLabel="Çağrılıyor…" countingLabel="Çağrılıyor" doneLabel="Çağrıldı"
                                announce={{ sent: 'Garson çağrıldı.', repeat: 'Garson az önce çağrıldı.', countdown: `Garson ${COUNTDOWN_SECONDS} saniye içinde çağrılacak.` }} />
                        </li>
                    )}
                    <li>
                        <TabButton active={tab === 'account'} onClick={() => onTab('account')} icon={<ReceiptText className="h-[22px] w-[22px]" />} label="Hesabım"
                            badge={pendingCount > 0 ? pendingCount : null} srExtra={pendingCount > 0 ? `, ${pendingCount} sipariş onay bekliyor` : undefined} />
                    </li>
                </ul>
            </nav>
        </div>
    );
}

const barItem = cn('relative flex min-h-[60px] w-full flex-col items-center justify-center gap-1 rounded-2xl px-1 text-xs font-bold leading-tight transition-colors motion-reduce:transition-none', focusRing, 'focus-visible:ring-offset-0');

function TabButton({ active, onClick, icon, label, badge = null, srExtra }: {
    active: boolean; onClick: () => void; icon: ReactNode; label: string; badge?: number | null; srExtra?: string;
}) {
    return (
        <button type="button" onClick={onClick} aria-current={active ? 'page' : undefined} aria-label={`${label}${srExtra ?? ''}`}
            className={cn(barItem, active
                ? 'bg-[var(--site-accent)] text-[var(--site-on-accent)] shadow-[0_8px_18px_-12px_var(--site-accent)]'
                : 'text-[var(--site-sub)] hover:bg-[var(--site-alt)] hover:text-[var(--site-text)]')}>
            <span aria-hidden="true" className="relative">
                {icon}
                {badge != null && (
                    <span className={cn('absolute -right-2.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-xs font-extrabold tabular-nums',
                        active ? 'bg-[var(--site-on-accent)] text-[var(--site-accent)]' : 'bg-[var(--site-accent)] text-[var(--site-on-accent)]')}>{badge}</span>
                )}
            </span>
            <span aria-hidden="true" className="max-w-full truncate">{label}</span>
        </button>
    );
}

// Garson Çağır: sekme değil, işlem. Gönderilince simge yeşil onaya döner, altında "0:45" bekleme süresi sayar; süre
// boyunca kapalıdır. Hata olursa simgede kırmızı nokta, metni çubuğun üstündeki şeritte.
function ActionButton({ action, icon, label, busyLabel, countingLabel, doneLabel, announce }: {
    action: TableAction; icon: ReactNode; label: string; busyLabel: string; countingLabel: string; doneLabel: string;
    announce: { sent: string; repeat: string; countdown: string };
}) {
    const { state, remainingSeconds } = action;
    const waiting = isWaiting(action);
    const sending = state.status === 'sending';
    const failed = state.status === 'error';
    const done = waiting && state.status === 'done' ? state : null;
    const countdown = action.countdown ?? null;
    // Geri sayım başlarken bir kez okunur (metin süre boyunca aynı kalır, her saniye okunmaz).
    const status = countdown != null ? `${announce.countdown} İptal etmek için İptal'e basın.`
        : sending ? busyLabel : done ? (done.sent ? announce.sent : announce.repeat) : '';
    return (
        <>
            <button type="button" onClick={() => void action.trigger()} disabled={sending || waiting}
                aria-label={countdown != null ? `${label}: ${countdown} saniye içinde çağrılacak, iptal etmek için İptal'e basın`
                    : waiting ? `${status} ${remainingSeconds} saniye sonra tekrar` : label}
                className={cn(barItem, countdown != null ? 'bg-[var(--site-accent-soft)] text-[var(--site-accent-text)]'
                    : waiting ? 'text-[var(--site-ok)]' : 'text-[var(--site-text)] hover:bg-[var(--site-alt)]', sending && 'opacity-60')}>
                <span aria-hidden="true" className={cn('relative flex h-[22px] items-center justify-center', (waiting || countdown != null) && 'w-[22px] rounded-full',
                    waiting && 'bg-[var(--site-ok)] text-[var(--site-ok-bg)]')}>
                    {countdown != null ? <CountdownRing value={countdown} total={COUNTDOWN_SECONDS} />
                        : waiting ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : icon}
                    {failed && <span className="absolute -right-1 -top-0.5 h-2.5 w-2.5 rounded-full bg-[var(--site-error)] ring-2 ring-[var(--site-card)]" />}
                </span>
                <span aria-hidden="true" className="max-w-full truncate">
                    {countdown != null ? countingLabel : sending ? busyLabel : waiting ? <>{doneLabel} <span className="tabular-nums">{formatClock(remainingSeconds)}</span></> : label}
                </span>
            </button>
            {/* Geri sayım okunmaz; yalnız sonuç bir kez bildirilir. */}
            <span className="sr-only" role="status" aria-live="polite">{status}</span>
        </>
    );
}

/** useDelayedAction'ın varsayılan süresi (Garson çağır). */
const COUNTDOWN_SECONDS = 3;

/** Geri sayım halkası: ortada kalan saniye, halka her saniye bir dilim azalır (azaltılmış harekette geçişsiz). */
function CountdownRing({ value, total }: { value: number; total: number }) {
    const r = 10;
    const length = 2 * Math.PI * r;
    return (
        <span className="relative flex h-[22px] w-[22px] items-center justify-center">
            <svg viewBox="0 0 24 24" className="absolute inset-0 h-full w-full -rotate-90">
                <circle cx="12" cy="12" r={r} fill="none" stroke="currentColor" strokeOpacity={0.2} strokeWidth={2.5} />
                <circle cx="12" cy="12" r={r} fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round"
                    strokeDasharray={length} strokeDashoffset={length * (1 - value / total)}
                    className="transition-[stroke-dashoffset] duration-1000 ease-linear motion-reduce:transition-none" />
            </svg>
            <span className="text-xs font-extrabold tabular-nums">{value}</span>
        </span>
    );
}

/** Menü boşken. */
export function EmptyMenu({ callWaiter }: { callWaiter: TableAction | null }) {
    return (
        <div className="mt-6">
            <EmptyState icon={<UtensilsCrossed className="h-6 w-6" />} title="Menü hazırlanıyor"
                text="Online menü henüz hazır değil. Garson basılı menüyü getirebilir."
                action={callWaiter && <WaiterCallButton action={callWaiter} className="mt-5 w-full" />} />
        </div>
    );
}

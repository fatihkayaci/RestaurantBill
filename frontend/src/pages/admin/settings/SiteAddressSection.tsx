import { useRef } from "react";
import { QRCodeCanvas } from "qrcode.react";
import { toast } from "sonner";
import { AlertTriangle, ChevronRight, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cardVariants, CardDescription, CardTitle } from "@/components/ui/card";
import { downloadCanvasPng, staffLoginHost, staffLoginUrl } from "@/lib/loginAddress";
import { slugify } from "@/lib/slug";
import { ROOT_DOMAIN } from "@/lib/tenant";
import { cn } from "@/lib/utils";

// Site adresi kartı: adres alanı (".alanadi" eki kutunun içinde), adres değişince "eski adres çalışmaz" uyarısı,
// "Siteyi aç" ve personel giriş QR'ı (kopyala/indir). Ayarlar → Restoranım ile "Tümü" modundaki
// "Marka ve site adresi" sayfası aynı kartı kullanır. Kaydetme sayfanın işi; kart yalnız taslağı değiştirir.
// QR ve bağlantılar kayıtlı adresi gösterir (taslak kaydedilmeden çalışmaz).
export default function SiteAddressSection({ value, savedSlug, editable, error, onChange, sharedAcrossBranches, onOpenCompanySettings }: {
    /** Taslaktaki adres (kullanıcının yazdığı, temizlenmemiş). */
    value: string;
    /** Sunucudaki kayıtlı adres. */
    savedSlug: string;
    /** false: yalnız okunur (yönetici). */
    editable: boolean;
    error?: string;
    onChange: (value: string) => void;
    /** Çok şubede açıklamaya "Bütün şubeler için ortak." eklenir. */
    sharedAcrossBranches: boolean;
    /** Çok şubeli sahip (şube seçiliyken): adres burada okunur; "Tümü → Marka ve site adresi"ne geçiş bağlantısı. */
    onOpenCompanySettings?: () => void;
}) {
    const qrRef = useRef<HTMLCanvasElement>(null);
    const cleanSlug = slugify(value);
    const slugChanged = editable && cleanSlug !== savedSlug;
    const staffUrl = savedSlug ? staffLoginUrl(savedSlug) : '';

    const copyLink = async () => {
        try {
            await navigator.clipboard.writeText(staffUrl);
            toast.success('Bağlantı kopyalandı.');
        } catch {
            toast.error('Bağlantı kopyalanamadı.');
        }
    };

    return (
        <section className={cn(cardVariants({ padding: 'none' }), "grid gap-5 p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_auto]")}>
            <div className="flex min-w-0 flex-col gap-3">
                <div>
                    <CardTitle>Site adresi</CardTitle>
                    <CardDescription className="mt-0.5">
                        Müşterilerin siteye, personelin girişe geldiği adres.{sharedAcrossBranches && ' Bütün şubeler için ortak.'}
                    </CardDescription>
                </div>
                {editable ? (
                    <SlugField value={value} error={error} onChange={onChange} />
                ) : (
                    <p className="text-body font-medium text-foreground">{savedSlug ? staffLoginHost(savedSlug) : '—'}</p>
                )}
                {!editable && onOpenCompanySettings && (
                    <p className="text-body text-muted-foreground">
                        Adresi ve marka adını{' '}
                        <button type="button" onClick={onOpenCompanySettings}
                            className="inline-flex items-center gap-0.5 rounded-sm font-semibold text-rb-gold outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">
                            Tümü → Marka ve site adresi <ChevronRight className="size-3.5" aria-hidden="true" />
                        </button>
                        {' '}sayfasından değiştirirsin.
                    </p>
                )}
                {slugChanged && cleanSlug && (
                    <div className="flex items-start gap-2 rounded-xl border border-rb-amber/30 bg-rb-amber-bg px-3 py-2.5 text-body text-foreground">
                        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-rb-amber" aria-hidden="true" />
                        <span>
                            Kaydedince adres <strong>{cleanSlug}.{ROOT_DOMAIN}</strong> olur.
                            {savedSlug && <> Eski adres ({savedSlug}.{ROOT_DOMAIN}) çalışmaz; basılı QR'ları yeniden basman gerekir.</>}
                        </span>
                    </div>
                )}
                {savedSlug && (
                    <a href={`https://${savedSlug}.${ROOT_DOMAIN}`} target="_blank" rel="noreferrer"
                        className="inline-flex w-fit items-center gap-1 rounded-sm text-body font-semibold text-rb-gold outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">
                        Siteyi aç <ExternalLink className="size-3.5" aria-hidden="true" />
                    </a>
                )}
            </div>

            <div className="flex flex-col items-center gap-2 lg:w-56">
                <span className="text-body font-semibold text-foreground">Personel giriş QR'ı</span>
                {staffUrl ? (
                    // QR her temada beyaz zeminde kalır (okutulabilsin diye).
                    <div className="rounded-lg bg-white p-2.5">
                        <QRCodeCanvas ref={qrRef} value={staffUrl} size={136} />
                    </div>
                ) : (
                    <div className="flex size-36 items-center justify-center rounded-lg border border-dashed border-border px-3 text-center text-xs text-muted-foreground">
                        Adres henüz belirlenmedi
                    </div>
                )}
                <p className="text-center text-xs text-muted-foreground">Çalışanlar bu QR'ı okutup giriş yapar.</p>
                <div className="grid w-full grid-cols-2 gap-2">
                    <Button variant="secondary" size="lg" onClick={copyLink} disabled={!staffUrl} className="font-semibold">
                        Kopyala
                    </Button>
                    <Button variant="secondary" size="lg" onClick={() => downloadCanvasPng(qrRef.current, `${savedSlug || 'restoran'}-qr.png`)} disabled={!staffUrl}
                        className="font-semibold">
                        İndir
                    </Button>
                </div>
            </div>
        </section>
    );
}

// Site adresi: alan + sabit ".alanadi" eki tek kutuda. Field tek denetim beklediği için etiket/hata burada elle bağlı.
function SlugField({ value, error, onChange }: { value: string; error?: string; onChange: (value: string) => void }) {
    const id = "slug";
    return (
        <div className="flex flex-col gap-1.5">
            <label htmlFor={id} className="text-xs font-semibold tracking-widest uppercase text-muted-foreground">Site adresi</label>
            <div className={cn(
                "flex items-stretch overflow-hidden rounded-lg border border-input bg-field transition-[box-shadow,border-color] focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/30",
                error && "border-destructive ring-3 ring-destructive/20",
            )}>
                <input id={id} value={value} onChange={e => onChange(e.target.value)} placeholder="restoran-adiniz"
                    aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-hata` : undefined}
                    className="h-10 min-w-0 flex-1 bg-transparent px-3 text-base text-foreground outline-none placeholder:text-muted-foreground md:text-body" />
                <span className="flex items-center border-l border-border bg-muted px-3 text-body text-muted-foreground">.{ROOT_DOMAIN}</span>
            </div>
            {error && <p id={`${id}-hata`} role="alert" className="text-label text-rb-red">{error}</p>}
        </div>
    );
}

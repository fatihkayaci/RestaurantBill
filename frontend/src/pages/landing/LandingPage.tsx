import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check, ChevronDown } from "lucide-react";
import PublicNav from "@/components/layout/PublicNav";
import PublicFooter from "@/components/layout/PublicFooter";
import ProductPreview from "./ProductPreview";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/chip";
import { formatPrice, formatTL } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
    BILLING_PERIODS,
    FAQ,
    FEATURES,
    FLOW_STEPS,
    HIGHLIGHTS,
    NAV_LINKS,
    PLAN_FEATURES,
    ROLES,
    TONE,
    type BillingPeriod,
} from "./content";

// Koyu bloklardaki altın parıltılar: renk token'dan, saydamlık color-mix ile.
const GOLD = "var(--rb-gold)";
const goldAlpha = (pct: number) => `color-mix(in srgb, var(--rb-gold) ${pct}%, transparent)`;
const SECTION_X = "px-5 sm:px-8 lg:px-15";
// Koyu bloktaki ikincil düğme (çerçeveli, açık yazı).
const ON_DARK_SECONDARY = "border-sidebar-foreground/20 text-sidebar-foreground/85 hover:bg-sidebar-foreground/5 hover:text-sidebar-foreground";

export default function LandingPage() {
    return (
        <div className="min-h-screen bg-background text-foreground font-sans">
            <PublicNav links={NAV_LINKS} />
            <main>
                <Hero />
                <Highlights />
                <OrderFlow />
                <Features />
                <Roles />
                <Pricing />
                <Faq />
                <FinalCta />
            </main>
            <PublicFooter />
        </div>
    );
}

function SectionHeading({ eyebrow, title, desc }: { eyebrow: string; title: ReactNode; desc?: string }) {
    return (
        <div className="text-center mb-10 md:mb-14 flex flex-col items-center gap-3">
            <Badge variant="brand" size="lg">{eyebrow}</Badge>
            <h2 className="font-serif text-display md:text-hero font-bold text-balance">{title}</h2>
            {desc && <p className="text-body max-w-xl text-muted-foreground text-balance">{desc}</p>}
        </div>
    );
}

function Hero() {
    return (
        <section
            className={`rb-on-dark ${SECTION_X} pt-14 md:pt-20 pb-16 md:pb-24 relative overflow-hidden bg-sidebar`}
            style={{ background: "linear-gradient(160deg, #120E0A 0%, #241A12 55%, #120E0A 100%)" }}
        >
            <div
                aria-hidden
                className="absolute -top-40 -right-40 w-120 h-120 rounded-full blur-3xl opacity-25 pointer-events-none"
                style={{ background: `radial-gradient(circle, ${GOLD} 0%, transparent 70%)` }}
            />
            <div className="max-w-300 mx-auto grid grid-cols-1 lg:grid-cols-[1fr_1.1fr] gap-12 lg:gap-14 items-center relative">
                <div className="flex flex-col gap-6 animate-in fade-in slide-in-from-bottom-4 duration-700">
                    <span className="inline-flex items-center gap-2 self-start rounded-full px-3.5 py-1.5 bg-rb-gold/12 border border-rb-gold/25 text-xs font-bold text-rb-gold">
                        <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-rb-gold animate-pulse" />
                        Restoran yönetim sistemi
                    </span>

                    <h1 className="font-serif text-hero font-bold tracking-tight text-sidebar-foreground">
                        Siparişten hesaba,
                        <br />
                        <em className="italic text-rb-gold">tek akışta.</em>
                    </h1>
                    <p className="text-body max-w-lg text-sidebar-foreground/70">
                        Sophram garsonu, mutfağı, kasayı ve yönetimi aynı anda çalışan tek bir sisteme bağlar. Sipariş mutfağa saniyesinde düşer,
                        hesap kasada tek dokunuşla kapanır. Kurulum yok — tarayıcıdan açın, başlayın.
                    </p>

                    <div className="flex flex-col sm:flex-row gap-3">
                        <Button asChild variant="primary" size="touch" className="px-6">
                            <Link to="/login?tab=register">
                                14 Gün Ücretsiz Dene <ArrowRight aria-hidden="true" />
                            </Link>
                        </Button>
                        <Button asChild variant="ghost" size="touch" className={cn("border px-6", ON_DARK_SECONDARY)}>
                            <a href="#flow">Nasıl çalışır?</a>
                        </Button>
                    </div>

                    <ul className="flex flex-wrap gap-x-5 gap-y-2 text-label text-sidebar-foreground/60">
                        {["Kredi kartı gerekmez", "Kurulum gerektirmez", "İstediğiniz zaman iptal"].map((t) => (
                            <li key={t} className="flex items-center gap-1.5">
                                <Check aria-hidden="true" className="size-3.5 text-rb-green" /> {t}
                            </li>
                        ))}
                    </ul>
                </div>

                <div className="relative animate-in fade-in duration-1000 delay-200">
                    <ProductPreview />
                </div>
            </div>
        </section>
    );
}

function Highlights() {
    return (
        <section className={`${SECTION_X} border-b border-border`}>
            <div className="max-w-300 mx-auto grid grid-cols-2 lg:grid-cols-4">
                {HIGHLIGHTS.map(({ icon: Icon, title, desc }, i) => (
                    <div
                        key={title}
                        className={`flex flex-col sm:flex-row gap-3 py-6 sm:py-8 px-2 sm:px-5 ${i % 2 === 1 ? "border-l" : ""} ${i >= 2 ? "border-t lg:border-t-0" : ""} ${i === 2 ? "lg:border-l" : ""} border-border`}
                    >
                        <span className="w-10 h-10 shrink-0 rounded-xl flex items-center justify-center bg-rb-gold-bg text-rb-gold">
                            <Icon size={19} aria-hidden="true" />
                        </span>
                        <div>
                            <div className="text-body font-bold">{title}</div>
                            <div className="text-label text-muted-foreground mt-0.5">{desc}</div>
                        </div>
                    </div>
                ))}
            </div>
        </section>
    );
}

function OrderFlow() {
    return (
        <section id="flow" className={`${SECTION_X} py-20 md:py-24 scroll-mt-16`}>
            <SectionHeading
                eyebrow="Nasıl Çalışır"
                title={<>Bir siparişin yolculuğu</>}
                desc="Kimse mutfağa koşmaz, kimse fiş taşımaz. Her adım ilgili ekrana anında düşer."
            />
            <ol className="max-w-300 mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-0">
                {FLOW_STEPS.map(({ icon: Icon, tone, who, title, desc }, i) => (
                    <li key={title} className="relative flex lg:flex-col gap-4 lg:items-center lg:text-center lg:px-5">
                        {i < FLOW_STEPS.length - 1 && (
                            <span
                                aria-hidden
                                className="hidden lg:block absolute top-7 h-px left-[calc(50%+36px)] right-[calc(-50%+36px)]"
                                style={{ background: `linear-gradient(to right, ${GOLD}, ${goldAlpha(15)})` }}
                            />
                        )}
                        <div className="relative shrink-0">
                            <span
                                className="w-14 h-14 rounded-2xl flex items-center justify-center bg-card border border-border"
                                style={{ color: TONE[tone].color }}
                            >
                                <Icon size={24} aria-hidden="true" />
                            </span>
                            <span className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-rb-gold text-rb-gold-foreground text-xs font-bold tabular-nums flex items-center justify-center">
                                {i + 1}
                            </span>
                        </div>
                        <div className="flex flex-col gap-1 lg:items-center">
                            <span className="text-xs font-bold" style={{ color: TONE[tone].text }}>{who}</span>
                            <span className="font-serif text-title font-bold">{title}</span>
                            <span className="text-label text-muted-foreground max-w-60">{desc}</span>
                        </div>
                    </li>
                ))}
            </ol>
        </section>
    );
}

function Features() {
    return (
        <section id="features" className={`${SECTION_X} py-20 md:py-24 bg-muted/40 border-y border-border scroll-mt-16`}>
            <SectionHeading
                eyebrow="Özellikler"
                title={<>Restoranın ihtiyacı olan her şey,<br className="hidden md:block" /> tek yerde</>}
                desc="Salondan mutfağa, kasadan rapora kadar ayrı ayrı programlara ihtiyaç duymadan."
            />
            <div className="max-w-300 mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {FEATURES.map(({ icon: Icon, tone, title, desc, points }) => (
                    <article
                        key={title}
                        className="rounded-2xl p-6 flex flex-col gap-3 border border-border bg-card"
                    >
                        <span className="w-11 h-11 rounded-xl flex items-center justify-center" style={{ background: TONE[tone].bg, color: TONE[tone].color }}>
                            <Icon size={21} aria-hidden="true" />
                        </span>
                        <h3 className="font-serif text-title font-bold">{title}</h3>
                        <p className="text-label text-muted-foreground flex-1">{desc}</p>
                        <ul className="flex flex-col gap-1.5 mt-1 pt-3 border-t border-border">
                            {points.map((p) => (
                                <li key={p} className="flex items-start gap-2 text-label">
                                    <Check size={14} aria-hidden="true" className="mt-0.5 shrink-0" style={{ color: TONE[tone].color }} />
                                    <span>{p}</span>
                                </li>
                            ))}
                        </ul>
                    </article>
                ))}
            </div>
        </section>
    );
}

function Roles() {
    const [activeKey, setActiveKey] = useState(ROLES[0].key);
    const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
    const role = ROLES.find((r) => r.key === activeKey)!;
    const tone = TONE[role.tone];
    const RoleIcon = role.icon;

    // Sekme listesi: ok tuşlarıyla rol değişir (WAI-ARIA tabs).
    const onTabKeyDown = (event: KeyboardEvent, index: number) => {
        const forward = event.key === "ArrowRight" || event.key === "ArrowDown";
        const back = event.key === "ArrowLeft" || event.key === "ArrowUp";
        if (!forward && !back) return;
        event.preventDefault();
        const next = (index + (forward ? 1 : -1) + ROLES.length) % ROLES.length;
        tabRefs.current[next]?.focus();
        setActiveKey(ROLES[next].key);
    };

    return (
        <section id="roles" className={`${SECTION_X} py-20 md:py-24 scroll-mt-16`}>
            <SectionHeading
                eyebrow="Roller"
                title={<>Herkese kendi ekranı</>}
                desc="Her çalışan yalnızca işi için gereken ekranı görür. Yetkiler role göre ayrılır, karışıklık olmaz."
            />
            <div className="max-w-250 mx-auto grid grid-cols-1 md:grid-cols-[260px_1fr] gap-4">
                <div className="flex flex-wrap md:flex-col md:flex-nowrap gap-2" role="tablist" aria-label="Roller" aria-orientation="vertical">
                    {ROLES.map((r, index) => {
                        const Icon = r.icon;
                        const selected = r.key === activeKey;
                        return (
                            <button
                                key={r.key}
                                ref={(el) => { tabRefs.current[index] = el; }}
                                id={`role-tab-${r.key}`}
                                type="button"
                                role="tab"
                                aria-selected={selected}
                                aria-controls="role-panel"
                                tabIndex={selected ? 0 : -1}
                                onClick={() => setActiveKey(r.key)}
                                onKeyDown={(e) => onTabKeyDown(e, index)}
                                className={cn(
                                    "flex min-h-11 items-center gap-2.5 md:gap-3 rounded-xl px-3 py-2 md:px-4 md:py-3 text-left border outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
                                    selected
                                        ? "bg-card border-selected ring-1 ring-selected"
                                        : "border-transparent hover:bg-muted",
                                )}
                            >
                                <span
                                    className="w-7 h-7 md:w-9 md:h-9 rounded-lg flex items-center justify-center shrink-0"
                                    style={{ background: TONE[r.tone].bg, color: TONE[r.tone].color }}
                                >
                                    <Icon size={18} aria-hidden="true" />
                                </span>
                                <span className="flex flex-col">
                                    <span className="text-body font-semibold whitespace-nowrap">{r.name}</span>
                                    <span className="hidden md:block text-xs text-muted-foreground">{r.tagline}</span>
                                </span>
                            </button>
                        );
                    })}
                </div>

                <div
                    key={role.key}
                    id="role-panel"
                    role="tabpanel"
                    aria-labelledby={`role-tab-${role.key}`}
                    className="rounded-2xl p-6 md:p-8 border border-border bg-card animate-in fade-in duration-300"
                >
                    <div className="flex items-center gap-4 mb-4">
                        <span className="w-14 h-14 rounded-2xl flex items-center justify-center shrink-0" style={{ background: tone.bg, color: tone.color }}>
                            <RoleIcon size={26} aria-hidden="true" />
                        </span>
                        <div>
                            <h3 className="font-serif text-display font-bold">{role.name}</h3>
                            <p className="text-label font-semibold" style={{ color: tone.text }}>{role.tagline}</p>
                        </div>
                    </div>
                    <p className="text-body text-muted-foreground mb-5">{role.desc}</p>
                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {role.points.map((p) => (
                            <li key={p} className="flex items-start gap-2.5 rounded-xl px-3.5 py-3 bg-background text-label">
                                <Check size={15} aria-hidden="true" className="mt-0.5 shrink-0" style={{ color: tone.color }} />
                                <span>{p}</span>
                            </li>
                        ))}
                    </ul>
                </div>
            </div>
        </section>
    );
}

function Pricing() {
    const [billingKey, setBillingKey] = useState<BillingPeriod["key"]>("monthly");
    const billing = BILLING_PERIODS.find((p) => p.key === billingKey)!;

    return (
        <section id="pricing" className={`${SECTION_X} py-20 md:py-24 bg-muted/40 border-y border-border scroll-mt-16`}>
            <SectionHeading
                eyebrow="Fiyatlandırma"
                title={<>Tek plan, tüm özellikler</>}
                desc="Gizli ücret yok, özellik kısıtlaması yok. 14 gün ücretsiz deneyin, beğenirseniz devam edin."
            />

            <div className="flex justify-center mb-8">
                <SegmentedControl
                    label="Faturalama dönemi"
                    value={billingKey}
                    onChange={setBillingKey}
                    size="touch"
                    className="justify-center"
                    options={BILLING_PERIODS.map((period) => ({
                        value: period.key,
                        label: (
                            <>
                                {period.label}
                                {period.discountLabel && (
                                    <span
                                        className={cn(
                                            "rounded-full px-1.5 py-0.5 text-xs font-bold",
                                            billingKey === period.key ? "bg-rb-green-strong text-rb-green-foreground" : "bg-rb-green-bg text-rb-green",
                                        )}
                                    >
                                        −{period.discountLabel}
                                    </span>
                                )}
                            </>
                        ),
                    }))}
                />
            </div>

            <div className="max-w-md mx-auto">
                <div className="rb-on-dark relative overflow-hidden rounded-2xl p-8 flex flex-col gap-5 bg-sidebar border border-rb-gold/40 shadow-xl">
                    <div
                        aria-hidden
                        className="absolute -top-24 -right-24 w-64 h-64 rounded-full blur-3xl opacity-20 pointer-events-none"
                        style={{ background: `radial-gradient(circle, ${GOLD} 0%, transparent 70%)` }}
                    />
                    <div>
                        <div className="font-serif text-heading font-bold leading-none text-sidebar-foreground">Sophram</div>
                        <div className="text-label mt-2 text-sidebar-foreground/60">Tüm özellikler dahil, kısıtlama yok</div>
                    </div>

                    <div>
                        <div className="flex items-baseline gap-1 text-sidebar-foreground">
                            <span className="font-serif text-hero font-bold leading-none tabular-nums">{formatPrice(billing.priceMonthlyEquivalent)}</span>
                            <span className="text-title font-semibold">₺</span>
                            <span className="text-label text-sidebar-foreground/60">/ ay</span>
                        </div>
                        <div className="text-xs mt-1.5 text-sidebar-foreground/60">
                            {billing.months === 1
                                ? "Her ay faturalandırılır"
                                : `${billing.label} peşin · toplam ${formatTL(billing.priceTotal)}`}
                        </div>
                    </div>

                    <ul className="flex flex-col gap-2.5 pt-5 border-t border-sidebar-foreground/10">
                        {PLAN_FEATURES.map((feat) => (
                            <li key={feat} className="flex items-center gap-2.5 text-body text-sidebar-foreground">
                                <span className="w-5 h-5 rounded-md shrink-0 flex items-center justify-center bg-rb-gold/15 text-rb-gold">
                                    <Check size={12} strokeWidth={3} aria-hidden="true" />
                                </span>
                                {feat}
                            </li>
                        ))}
                    </ul>

                    <Button asChild variant="primary" size="touch" className="w-full">
                        <Link to="/login?tab=register">
                            14 Gün Ücretsiz Dene <ArrowRight aria-hidden="true" />
                        </Link>
                    </Button>
                    <p className="text-center text-xs text-sidebar-foreground/60 -mt-2">Kredi kartı gerekmez</p>
                </div>
            </div>
        </section>
    );
}

function Faq() {
    return (
        <section id="faq" className={`${SECTION_X} py-20 md:py-24 scroll-mt-16`}>
            <SectionHeading eyebrow="SSS" title={<>Sıkça sorulan sorular</>} />
            <div className="max-w-3xl mx-auto flex flex-col gap-3">
                {FAQ.map((item) => (
                    <details
                        key={item.q}
                        className="group rounded-2xl border border-border bg-card"
                    >
                        <summary className="flex min-h-11 items-center justify-between gap-4 cursor-pointer list-none rounded-2xl px-5 py-4 text-body font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
                            {item.q}
                            <ChevronDown size={18} aria-hidden="true" className="shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
                        </summary>
                        <p className="px-5 pb-5 -mt-1 text-body text-muted-foreground">
                            {item.a}
                            {item.q.startsWith("İptal") && (
                                <>
                                    {" "}
                                    <Link to="/iptal-ve-iade" className="font-medium text-rb-gold underline underline-offset-2 rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                                        İptal & İade politikası
                                    </Link>
                                </>
                            )}
                        </p>
                    </details>
                ))}
            </div>
        </section>
    );
}

function FinalCta() {
    return (
        <section className={`rb-on-dark ${SECTION_X} py-20 md:py-24 text-center bg-sidebar relative overflow-hidden`}>
            <div
                aria-hidden
                className="absolute left-1/2 -translate-x-1/2 -bottom-60 w-160 h-120 rounded-full blur-3xl opacity-20 pointer-events-none"
                style={{ background: `radial-gradient(circle, ${GOLD} 0%, transparent 70%)` }}
            />
            <div className="max-w-xl mx-auto flex flex-col items-center gap-5 relative">
                <h2 className="font-serif text-hero font-bold text-sidebar-foreground text-balance">
                    Bu akşamki servisi Sophram ile yapın
                </h2>
                <p className="text-body text-sidebar-foreground/70 text-balance">
                    Hesabınızı oluşturun, menünüzü ve masalarınızı ekleyin, ekibinizi davet edin. 14 gün boyunca tüm özellikler ücretsiz.
                </p>
                <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
                    <Button asChild variant="primary" size="touch" className="px-7">
                        <Link to="/login?tab=register">
                            Ücretsiz Hesap Oluştur <ArrowRight aria-hidden="true" />
                        </Link>
                    </Button>
                    <Button asChild variant="ghost" size="touch" className={cn("border px-7", ON_DARK_SECONDARY)}>
                        <a href="#pricing">Fiyatları İncele</a>
                    </Button>
                </div>
                <p className="text-xs text-sidebar-foreground/60">Kredi kartı gerekmez · 14 gün ücretsiz · İstediğiniz zaman iptal</p>
            </div>
        </section>
    );
}

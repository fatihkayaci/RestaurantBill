import { useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { ArrowLeft, Eye, EyeOff } from "lucide-react";
import { useTheme } from "next-themes";
import { authService } from "@/features/auth/api/authService";
import { startSession, getHomePathFromToken } from "@/lib/auth";
import { getTenantSlug } from "@/lib/tenant";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import axios from "axios";
import sophramLogo from "@/assets/sophram-logo-yazisiz.svg";
import sophramMark from "@/assets/sophram-logo.svg";

type TabType = "login" | "register";

type LoginErrors = Partial<Record<"loginField" | "loginPassword", string>>;
type RegisterErrors = Partial<Record<
    "firstName" | "lastName" | "restaurantName" | "phone" | "email" | "password" | "confirm" | "consent",
    string
>>;

const SIDEBAR_FEATURES = [
    "Garson, mutfak ve kasa tek sistemde",
    "Gerçek zamanlı sipariş akışı",
    "Vardiya, gün sonu ve raporlar",
    "Çok şubeli yönetim",
];

// İlk hatalı alana odaklan: ekran okuyucu ve klavye kullanıcısı hatayı kaçırmasın.
function focusFirstInvalid(form: HTMLFormElement | null) {
    requestAnimationFrame(() => form?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
}

// Şifre alanı + göster/gizle düğmesi. Field'ın verdiği id/aria-* doğrudan input'a gider.
function PasswordInput({ visible, onToggle, className, ...props }: React.ComponentProps<typeof Input> & { visible: boolean; onToggle?: () => void }) {
    return (
        <div className="relative">
            <Input {...props} type={visible ? "text" : "password"} className={cn("h-11", onToggle && "pr-11", className)} />
            {onToggle && (
                <Button
                    variant="ghost"
                    size="icon"
                    onClick={onToggle}
                    aria-label={visible ? "Şifreyi gizle" : "Şifreyi göster"}
                    aria-pressed={visible}
                    className="absolute top-1/2 right-1 -translate-y-1/2 text-muted-foreground"
                >
                    {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                </Button>
            )}
        </div>
    );
}

export default function LoginPage() {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const { resolvedTheme, setTheme } = useTheme();
    const isDark = resolvedTheme === "dark";
    // Tanıtım sayfasındaki "Ücretsiz Dene" butonları (ve /register) doğrudan kayıt formunu açar.
    // Restoranın kendi alt alan adında (personel girişi) kayıt formu ve tanıtım sayfası bağlantısı gösterilmez.
    const isTenantHost = getTenantSlug() !== null;
    const [activeTab, setActiveTab] = useState<TabType>(!isTenantHost && searchParams.get("tab") === "register" ? "register" : "login");

    // Login state
    const loginFormRef = useRef<HTMLFormElement>(null);
    const [loginField, setLoginField] = useState("");
    const [loginPassword, setLoginPassword] = useState("");
    const [showLoginPassword, setShowLoginPassword] = useState(false);
    const [rememberMe, setRememberMe] = useState(false);
    const [loginLoading, setLoginLoading] = useState(false);
    const [loginErrors, setLoginErrors] = useState<LoginErrors>({});

    // Register state
    const registerFormRef = useRef<HTMLFormElement>(null);
    const [firstName, setFirstName] = useState("");
    const [lastName, setLastName] = useState("");
    const [restaurantName, setRestaurantName] = useState("");
    const [regPhoneNumber, setRegPhoneNumber] = useState("");
    const [regEmail, setRegEmail] = useState("");
    const [regPassword, setRegPassword] = useState("");
    const [regConfirm, setRegConfirm] = useState("");
    const [showRegPassword, setShowRegPassword] = useState(false);
    // Kullanım koşulları + KVKK onayı: yalnız ön yüzde zorunlu, API'ye gönderilmez (arka uç bu alanı beklemiyor).
    const [consent, setConsent] = useState(false);
    const [regLoading, setRegLoading] = useState(false);
    const [regErrors, setRegErrors] = useState<RegisterErrors>({});

    const clearLoginError = (key: keyof LoginErrors) => setLoginErrors((e) => (e[key] ? { ...e, [key]: undefined } : e));
    const clearRegError = (key: keyof RegisterErrors) => setRegErrors((e) => (e[key] ? { ...e, [key]: undefined } : e));

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        const errors: LoginErrors = {};
        if (!loginField) errors.loginField = "Kullanıcı adınızı ya da e-postanızı girin.";
        if (!loginPassword) errors.loginPassword = "Şifrenizi girin.";
        setLoginErrors(errors);
        if (Object.keys(errors).length > 0) {
            focusFirstInvalid(loginFormRef.current);
            return;
        }
        try {
            setLoginLoading(true);
            const response = await authService.login(loginField, loginPassword, rememberMe);
            if (!response.token) {
                toast.error("Bu hesap birden fazla restorana bağlı, bu ekran henüz desteklenmiyor.");
                return;
            }
            startSession(response.token);

            if (response.accountClosing) {
                navigate("/hesap-kapaniyor");
                return;
            }

            if (response.needsSlugSetup) {
                navigate("/setup-slug");
                return;
            }

            navigate(getHomePathFromToken(response.token));

        } catch (error) {
            if (axios.isAxiosError(error)) {
                toast.error(error.response?.data?.error ?? error.response?.data?.message ?? "Giriş başarısız.");
            } else {
                console.log('Beklenmeyen hata:', error);
            }
        } finally {
            setLoginLoading(false);
        }
    };

    const handleRegister = async (e: React.FormEvent) => {
        e.preventDefault();
        const errors: RegisterErrors = {};
        if (!firstName) errors.firstName = "Adınızı girin.";
        if (!lastName) errors.lastName = "Soyadınızı girin.";
        if (!restaurantName) errors.restaurantName = "Restoranınızın adını girin.";
        if (!regPhoneNumber) errors.phone = "Telefon numaranızı girin.";
        if (!regEmail) errors.email = "E-posta adresinizi girin.";
        if (!regPassword) errors.password = "Bir şifre belirleyin.";
        else if (regPassword.length < 6) errors.password = "Şifre en az 6 karakter olmalıdır.";
        if (!regConfirm) errors.confirm = "Şifrenizi tekrar girin.";
        else if (regPassword && regPassword !== regConfirm) errors.confirm = "Şifreler eşleşmiyor.";
        if (!consent) errors.consent = "Devam etmek için kullanım koşullarını ve gizlilik politikasını onaylayın.";
        setRegErrors(errors);
        if (Object.keys(errors).length > 0) {
            focusFirstInvalid(registerFormRef.current);
            return;
        }
        try {
            setRegLoading(true);
            const response = await authService.register({
                fullName: `${firstName} ${lastName}`,
                phoneNumber: regPhoneNumber,
                email: regEmail,
                password: regPassword,
                restaurantName,
            });
            toast.success("Hesap oluşturuldu.");
            if (!response.token) {
                toast.error("Bu hesap birden fazla restorana bağlı, bu ekran henüz desteklenmiyor.");
                return;
            }
            startSession(response.token);
            navigate(response.needsSlugSetup ? "/setup-slug" : getHomePathFromToken(response.token));

        } catch (error) {
            if (axios.isAxiosError(error)) {
                toast.error(error.response?.data?.error ?? error.response?.data?.message ?? "Kayıt başarısız.");
            } else {
                console.log('Beklenmeyen hata:', error);
            }
        } finally {
            setRegLoading(false);
        }
    };

    return (
        <div className="flex min-h-screen">
            {/* ── Sol Sidebar ── */}
            <aside className="rb-on-dark hidden lg:flex w-100 shrink-0 flex-col items-center text-center bg-sidebar text-sidebar-foreground px-10 pt-12 pb-8">
                <Link to="/" className="mb-6 flex items-center gap-3 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50" aria-label="Sophram ana sayfa">
                    <img src={sophramLogo} alt="" className="h-44 w-auto" />
                </Link>

                <ul className="space-y-1 flex-1">
                    {SIDEBAR_FEATURES.map((feature) => (
                        <li key={feature} className="flex items-center gap-2.5 py-1">
                            <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full shrink-0 bg-rb-gold/60" />
                            <span className="text-label text-sidebar-foreground/70">{feature}</span>
                        </li>
                    ))}
                </ul>

                <Switch
                    checked={isDark}
                    onCheckedChange={(on) => setTheme(on ? "dark" : "light")}
                    onClassName="bg-rb-gold"
                    offClassName="bg-sidebar-foreground/15"
                    label={<span className="text-label text-sidebar-foreground/70">Koyu tema</span>}
                    buttonClassName="min-h-11 rounded-lg px-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                />
            </aside>

            {/* ── Sağ Alan ── */}
            <main className="flex-1 bg-background flex flex-col items-center justify-center gap-6 p-4 sm:p-6 md:p-10">
                <div className="w-full max-w-115 flex items-center justify-between">
                    <Link to="/" className="lg:hidden flex items-center rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50" aria-label="Sophram ana sayfa">
                        <img src={sophramMark} alt="" className="h-12 w-auto" />
                        <span className="font-serif text-title font-bold text-foreground">Sophram</span>
                    </Link>
                    {!isTenantHost && (
                        <Link
                            to="/"
                            className="ml-auto inline-flex min-h-11 items-center gap-1.5 rounded-lg px-1 text-label font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
                        >
                            <ArrowLeft className="size-4" aria-hidden="true" /> Ana sayfa
                        </Link>
                    )}
                </div>

                <Card padding="none" className="w-full max-w-115 overflow-hidden">
                    <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as TabType)} className="gap-0">
                        <TabsList
                            variant="line"
                            aria-label="Giriş ya da kayıt"
                            className={cn(
                                "w-full border-b border-border px-3 pt-1 sm:px-6 group-data-horizontal/tabs:h-auto [&>[data-slot=tabs-trigger]]:h-11",
                                isTenantHost && "hidden",
                            )}
                        >
                            <TabsTrigger value="login" className="text-body font-semibold">Giriş Yap</TabsTrigger>
                            <TabsTrigger value="register" className="text-body font-semibold">Kayıt Ol</TabsTrigger>
                        </TabsList>

                        {/* ── GİRİŞ FORMU ── */}
                        <TabsContent value="login" className="px-4 pt-7 pb-6 sm:px-7">
                            <form ref={loginFormRef} onSubmit={handleLogin} noValidate className="space-y-4">
                                <div>
                                    <h1 className="font-serif text-heading font-bold text-foreground">Tekrar hoş geldiniz</h1>
                                    <p className="mt-1 text-label text-muted-foreground">Devam etmek için giriş yapın</p>
                                </div>

                                <Field label="Kullanıcı adı veya e-posta" error={loginErrors.loginField} required>
                                    <Input
                                        id="login-field"
                                        autoComplete="username"
                                        value={loginField}
                                        onChange={(e) => { setLoginField(e.target.value); clearLoginError("loginField"); }}
                                        placeholder="kullanici_adi veya e-posta"
                                        className="h-11"
                                    />
                                </Field>

                                <Field label="Şifre" error={loginErrors.loginPassword} required>
                                    <PasswordInput
                                        id="login-password"
                                        autoComplete="current-password"
                                        visible={showLoginPassword}
                                        onToggle={() => setShowLoginPassword((v) => !v)}
                                        value={loginPassword}
                                        onChange={(e) => { setLoginPassword(e.target.value); clearLoginError("loginPassword"); }}
                                        placeholder="Şifreniz"
                                    />
                                </Field>

                                <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2.5 rounded-lg text-body text-foreground select-none has-[input:focus-visible]:ring-3 has-[input:focus-visible]:ring-ring/50">
                                    <input
                                        type="checkbox"
                                        checked={rememberMe}
                                        onChange={(e) => setRememberMe(e.target.checked)}
                                        className="size-4 shrink-0 cursor-pointer accent-rb-gold"
                                    />
                                    Beni hatırla
                                </label>

                                <Button type="submit" variant="primary" size="touch" loading={loginLoading} className="w-full">
                                    {loginLoading ? "Giriş yapılıyor..." : "Giriş yap"}
                                </Button>

                                {!isTenantHost && (
                                    <p className="text-center text-label text-muted-foreground">
                                        Hesabınız yok mu?{" "}
                                        <Button variant="link" onClick={() => setActiveTab("register")} className="h-auto p-0 text-label font-semibold">
                                            Kayıt olun
                                        </Button>
                                    </p>
                                )}
                            </form>
                        </TabsContent>

                        {/* ── KAYIT FORMU ── */}
                        {!isTenantHost && (
                            <TabsContent value="register" className="px-4 pt-7 pb-6 sm:px-7">
                                <form ref={registerFormRef} onSubmit={handleRegister} noValidate className="space-y-4">
                                    <div>
                                        <h1 className="font-serif text-heading font-bold text-foreground">Hesap oluşturun</h1>
                                        <p className="mt-1 text-label text-muted-foreground">Sisteme katılmak için kayıt olun</p>
                                    </div>

                                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-3">
                                        <Field label="Ad" error={regErrors.firstName} required>
                                            <Input
                                                id="reg-first-name"
                                                autoComplete="given-name"
                                                value={firstName}
                                                onChange={(e) => { setFirstName(e.target.value); clearRegError("firstName"); }}
                                                placeholder="Adınız"
                                                className="h-11"
                                            />
                                        </Field>
                                        <Field label="Soyad" error={regErrors.lastName} required>
                                            <Input
                                                id="reg-last-name"
                                                autoComplete="family-name"
                                                value={lastName}
                                                onChange={(e) => { setLastName(e.target.value); clearRegError("lastName"); }}
                                                placeholder="Soyadınız"
                                                className="h-11"
                                            />
                                        </Field>
                                    </div>

                                    <Field label="Restoran adı" error={regErrors.restaurantName} required>
                                        <Input
                                            id="reg-restaurant"
                                            autoComplete="organization"
                                            value={restaurantName}
                                            onChange={(e) => { setRestaurantName(e.target.value); clearRegError("restaurantName"); }}
                                            placeholder="Restoranınızın adı"
                                            className="h-11"
                                        />
                                    </Field>

                                    <Field label="Telefon numarası" error={regErrors.phone} required>
                                        <Input
                                            id="reg-phone"
                                            autoComplete="tel"
                                            type="tel"
                                            value={regPhoneNumber}
                                            onChange={(e) => { setRegPhoneNumber(e.target.value); clearRegError("phone"); }}
                                            placeholder="05XX XXX XX XX"
                                            className="h-11"
                                        />
                                    </Field>

                                    <Field label="E-posta" error={regErrors.email} required>
                                        <Input
                                            id="reg-email"
                                            autoComplete="email"
                                            type="email"
                                            value={regEmail}
                                            onChange={(e) => { setRegEmail(e.target.value); clearRegError("email"); }}
                                            placeholder="ornek@restoran.com"
                                            className="h-11"
                                        />
                                    </Field>

                                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-3">
                                        <Field label="Şifre" error={regErrors.password} hint="En az 6 karakter" required>
                                            <PasswordInput
                                                id="reg-password"
                                                autoComplete="new-password"
                                                visible={showRegPassword}
                                                onToggle={() => setShowRegPassword((v) => !v)}
                                                value={regPassword}
                                                onChange={(e) => { setRegPassword(e.target.value); clearRegError("password"); }}
                                                placeholder="Şifreniz"
                                            />
                                        </Field>
                                        <Field label="Şifre tekrar" error={regErrors.confirm} required>
                                            <PasswordInput
                                                id="reg-password-confirm"
                                                autoComplete="new-password"
                                                visible={false}
                                                value={regConfirm}
                                                onChange={(e) => { setRegConfirm(e.target.value); clearRegError("confirm"); }}
                                                placeholder="Tekrar girin"
                                            />
                                        </Field>
                                    </div>

                                    <div className="flex flex-col gap-1.5">
                                        <div className="flex items-start gap-2.5">
                                            <input
                                                id="reg-consent"
                                                type="checkbox"
                                                checked={consent}
                                                onChange={(e) => { setConsent(e.target.checked); clearRegError("consent"); }}
                                                aria-invalid={regErrors.consent ? true : undefined}
                                                aria-describedby={regErrors.consent ? "reg-consent-error" : undefined}
                                                aria-required="true"
                                                className="mt-0.5 size-4 shrink-0 cursor-pointer accent-rb-gold"
                                            />
                                            <label htmlFor="reg-consent" className="cursor-pointer text-label text-foreground">
                                                <Link to="/kullanim-kosullari" target="_blank" rel="noopener" className="font-semibold text-rb-gold underline underline-offset-2 rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                                                    Kullanım koşullarını
                                                </Link>{" "}
                                                ve KVKK kapsamındaki{" "}
                                                <Link to="/gizlilik-politikasi" target="_blank" rel="noopener" className="font-semibold text-rb-gold underline underline-offset-2 rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                                                    gizlilik politikasını
                                                </Link>{" "}
                                                okudum, kabul ediyorum.
                                                <span className="ml-0.5 text-rb-red" aria-hidden="true">*</span>
                                            </label>
                                        </div>
                                        {regErrors.consent && (
                                            <p id="reg-consent-error" role="alert" className="text-label text-rb-red">{regErrors.consent}</p>
                                        )}
                                    </div>

                                    <Button type="submit" variant="primary" size="touch" loading={regLoading} className="w-full">
                                        {regLoading ? "Hesap oluşturuluyor..." : "Hesap oluştur"}
                                    </Button>

                                    <p className="text-center text-label text-muted-foreground">
                                        Zaten hesabınız var mı?{" "}
                                        <Button variant="link" onClick={() => setActiveTab("login")} className="h-auto p-0 text-label font-semibold">
                                            Giriş yapın
                                        </Button>
                                    </p>
                                </form>
                            </TabsContent>
                        )}
                    </Tabs>
                </Card>
            </main>
        </div>
    );
}

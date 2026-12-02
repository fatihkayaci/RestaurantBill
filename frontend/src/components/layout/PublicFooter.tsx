import { Link } from "react-router-dom";

const PRODUCT_LINKS = [
    { label: "Özellikler", href: "/#features" },
    { label: "Nasıl Çalışır", href: "/#flow" },
    { label: "Fiyatlandırma", href: "/#pricing" },
    { label: "SSS", href: "/#faq" },
];

const LEGAL_LINKS = [
    { label: "Gizlilik Politikası", to: "/gizlilik-politikasi" },
    { label: "Kullanım Koşulları", to: "/kullanim-kosullari" },
    { label: "Mesafeli Satış Sözleşmesi", to: "/mesafeli-satis-sozlesmesi" },
    { label: "İptal & İade", to: "/iptal-ve-iade" },
    { label: "İletişim", to: "/iletisim" },
];

const linkClass = "self-start rounded-sm text-label text-sidebar-foreground/70 outline-none transition-colors hover:text-sidebar-foreground focus-visible:ring-3 focus-visible:ring-ring/50";

export default function PublicFooter() {
    return (
        <footer className="rb-on-dark px-5 sm:px-8 lg:px-15 pt-12 pb-8 border-t border-sidebar-foreground/10 bg-sidebar text-sidebar-foreground">
            <div className="max-w-300 mx-auto grid grid-cols-1 sm:grid-cols-[1.5fr_1fr_1fr] gap-10">
                <div className="flex flex-col gap-3 max-w-xs">
                    <span className="font-serif text-heading font-bold">Sophram</span>
                    <p className="text-label text-sidebar-foreground/70">
                        Garson, mutfak, kasa ve yönetim için gerçek zamanlı restoran yönetim sistemi.
                    </p>
                    <Link to="/login" className="self-start mt-1 rounded-sm text-label font-semibold text-rb-gold underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">
                        Giriş Yap →
                    </Link>
                </div>

                <div className="flex flex-col gap-2.5">
                    <h2 className="text-label font-semibold text-sidebar-foreground/60 mb-1">Ürün</h2>
                    {PRODUCT_LINKS.map((link) => (
                        <a key={link.href} href={link.href} className={linkClass}>
                            {link.label}
                        </a>
                    ))}
                </div>

                <div className="flex flex-col gap-2.5">
                    <h2 className="text-label font-semibold text-sidebar-foreground/60 mb-1">Yasal</h2>
                    {LEGAL_LINKS.map((link) => (
                        <Link key={link.to} to={link.to} className={linkClass}>
                            {link.label}
                        </Link>
                    ))}
                </div>
            </div>

            <div className="max-w-300 mx-auto mt-10 pt-6 border-t border-sidebar-foreground/10 text-xs text-sidebar-foreground/60">
                © {new Date().getFullYear()} Sophram — Fatih Kayacı
            </div>
        </footer>
    );
}

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTheme } from "next-themes";
import { Menu, Moon, Sun, X } from "lucide-react";
import sophramLogo from "@/assets/sophram-logo.svg";
import { Button } from "@/components/ui/button";

export type PublicNavLink = { label: string; href: string };

interface PublicNavProps {
    links?: PublicNavLink[];
}

export default function PublicNav({ links = [] }: PublicNavProps) {
    const { resolvedTheme, setTheme } = useTheme();
    const isDark = resolvedTheme === "dark";
    const [menuOpen, setMenuOpen] = useState(false);

    useEffect(() => {
        if (!menuOpen) return;
        const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [menuOpen]);

    return (
        <nav className="sticky top-0 z-50 backdrop-blur-md bg-background/95 border-b border-border">
            <div className="px-5 sm:px-8 lg:px-15 py-1.5 flex items-center justify-between gap-6">
                <Link to="/" className="flex items-center shrink-0 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50" onClick={() => setMenuOpen(false)}>
                    <img src={sophramLogo} alt="" className="h-12 sm:h-14 w-auto" />
                    <span className="font-serif text-title font-bold">Sophram</span>
                </Link>

                {links.length > 0 && (
                    <div className="hidden lg:flex items-center gap-7 flex-1 justify-center">
                        {links.map((link) => (
                            <a
                                key={link.label}
                                href={link.href}
                                className="rounded-sm text-label font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
                            >
                                {link.label}
                            </a>
                        ))}
                    </div>
                )}

                <div className="flex items-center gap-2 shrink-0">
                    <Button
                        variant="ghost"
                        size="icon-touch"
                        onClick={() => setTheme(isDark ? "light" : "dark")}
                        aria-label={isDark ? "Açık temaya geç" : "Koyu temaya geç"}
                        className="text-muted-foreground"
                    >
                        {isDark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
                    </Button>
                    <Button asChild variant="primary" size="lg" className="px-4 font-semibold">
                        <Link to="/login">Giriş Yap</Link>
                    </Button>
                    {links.length > 0 && (
                        <Button
                            variant="ghost"
                            size="icon-touch"
                            onClick={() => setMenuOpen((o) => !o)}
                            aria-label={menuOpen ? "Menüyü kapat" : "Menüyü aç"}
                            aria-expanded={menuOpen}
                            aria-controls="public-nav-menu"
                            className="lg:hidden"
                        >
                            {menuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
                        </Button>
                    )}
                </div>
            </div>

            {links.length > 0 && menuOpen && (
                <div
                    id="public-nav-menu"
                    className="lg:hidden border-t border-border px-5 sm:px-8 py-3 flex flex-col animate-in fade-in slide-in-from-top-2 duration-200"
                >
                    {links.map((link) => (
                        <a
                            key={link.label}
                            href={link.href}
                            onClick={() => setMenuOpen(false)}
                            className="py-3 text-body font-medium border-b last:border-b-0 border-border outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                        >
                            {link.label}
                        </a>
                    ))}
                </div>
            )}
        </nav>
    );
}

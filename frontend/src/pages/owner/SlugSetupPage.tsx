import { useState } from "react";
import { getHomePathFromToken } from "@/lib/auth";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import axios from "axios";
import { companyService } from "@/features/companies/api/companyService";
import { ROOT_DOMAIN } from "@/lib/tenant";
import { slugify } from "@/lib/slug";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";

export default function SlugSetupPage() {
    const navigate = useNavigate();
    const [slug, setSlug] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const cleanSlug = slugify(slug);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!cleanSlug) {
            setError("Geçerli bir adres girin.");
            return;
        }
        setError(null);
        try {
            setLoading(true);
            const company = await companyService.getMyCompany();
            await companyService.setBranchSlug(company.id, cleanSlug);
            toast.success(`Restoran adresiniz ayarlandı: ${cleanSlug}.${ROOT_DOMAIN}`);
            navigate(getHomePathFromToken());
        } catch (error) {
            if (axios.isAxiosError(error)) {
                toast.error(error.response?.data?.error ?? "Adres ayarlanamadı.");
            } else {
                console.log("Beklenmeyen hata:", error);
            }
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="flex min-h-screen items-center justify-center bg-background p-6">
            <Card padding="lg" className="w-full max-w-md gap-0 rounded-2xl p-7">
                <h1 className="font-serif text-heading font-bold text-foreground">
                    Restoran Adresinizi Belirleyin
                </h1>
                <p className="mt-1.5 text-label text-muted-foreground">
                    Restoranınıza bu adresten erişilecek, dilediğiniz zaman kolayca hatırlayabileceğiniz bir adres seçin.
                </p>

                <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                    <Field
                        label="Adres"
                        error={error}
                        hint={<span className="block truncate">{cleanSlug ? `${cleanSlug}.${ROOT_DOMAIN}` : `—.${ROOT_DOMAIN}`}</span>}
                    >
                        <Input
                            value={slug}
                            onChange={(e) => { setSlug(e.target.value); setError(null); }}
                            placeholder="restoran-adiniz"
                        />
                    </Field>

                    <Button type="submit" variant="primary" size="touch" loading={loading} className="w-full">
                        Adresi Kaydet →
                    </Button>
                </form>
            </Card>
        </div>
    );
}

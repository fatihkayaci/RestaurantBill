import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import axios from "axios";
import { companyService } from "@/features/companies/api/companyService";
import { ROOT_DOMAIN } from "@/lib/tenant";
import { staffLoginUrl } from "@/lib/loginAddress";
import { slugify } from "@/lib/slug";
import { useLoader } from "@/lib/useLoader";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { QueryState } from "@/components/ui/query-state";
import { SkeletonCards } from "@/components/ui/skeleton";


export default function SettingsPage() {
    const [companyId, setCompanyId] = useState<string | null>(null);

    const [name, setName] = useState("");
    const [nameError, setNameError] = useState<string | null>(null);
    const [nameSaving, setNameSaving] = useState(false);

    const [slug, setSlug] = useState("");
    const [slugError, setSlugError] = useState<string | null>(null);
    const [slugSaving, setSlugSaving] = useState(false);

    // Yüklenemezse boş form değil hata + Tekrar dene görünür (boş adla kaydetme riski de kalkar).
    const load = useLoader(async () => {
        const company = await companyService.getMyCompany();
        setCompanyId(company.id);
        setName(company.name);
        setSlug(company.slug);
    });

    const cleanSlug = slugify(slug);

    const handleNameSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!name.trim()) {
            setNameError("Marka adı boş bırakılamaz.");
            return;
        }
        setNameError(null);
        setNameSaving(true);
        try {
            await companyService.updateCompany({ name: name.trim() });
            toast.success("Marka ayarları güncellendi.");
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                setNameError(err.response?.data?.error ?? err.response?.data?.message ?? "Marka ayarları güncellenirken bir hata oluştu.");
            }
        } finally {
            setNameSaving(false);
        }
    };

    const handleSlugSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!companyId) return;
        if (!cleanSlug) {
            setSlugError("Geçerli bir adres girin.");
            return;
        }
        setSlugError(null);
        setSlugSaving(true);
        try {
            await companyService.setBranchSlug(companyId, cleanSlug);
            setSlug(cleanSlug);
            toast.success("Adres güncellendi.");
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                setSlugError(err.response?.data?.error ?? err.response?.data?.message ?? "Adres ayarlanırken bir hata oluştu.");
            }
        } finally {
            setSlugSaving(false);
        }
    };

    return (
        <div className="space-y-5">
            <PageHeader title="Marka Ayarları" description="Marka kimliği ve adres" />

            <QueryState
                state={load}
                errorTitle="Marka ayarları yüklenemedi"
                loading={<SkeletonCards count={2} className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2" cardClassName="h-56" />}
            >
                <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
                    {/* Marka Kimliği */}
                    <Card padding="lg">
                        <CardTitle>Marka Kimliği</CardTitle>
                        <form onSubmit={handleNameSubmit} className="space-y-4">
                            <Field label="Marka Adı" error={nameError}>
                                <Input value={name} onChange={e => setName(e.target.value)} />
                            </Field>
                            <div className="flex justify-end">
                                <Button type="submit" variant="primary" size="lg" loading={nameSaving}>
                                    Marka Ayarlarını Kaydet
                                </Button>
                            </div>
                        </form>
                    </Card>

                    {/* Slug */}
                    <Card padding="lg">
                        <CardTitle>Adres</CardTitle>
                        <form onSubmit={handleSlugSubmit} className="space-y-4">
                            <Field
                                label="Adres"
                                error={slugError}
                                hint={<span className="block truncate">{cleanSlug ? `${cleanSlug}.${ROOT_DOMAIN}` : `—.${ROOT_DOMAIN}`}</span>}
                            >
                                <Input placeholder="restoran-adiniz" value={slug} onChange={e => setSlug(e.target.value)} />
                            </Field>

                            {cleanSlug && (
                                <div className="flex flex-col items-center gap-2 py-2">
                                    {/* QR her temada beyaz zeminde kalır: okuyucular koyu zeminde zorlanıyor. */}
                                    <div className="rounded-lg bg-white p-3">
                                        <QRCodeSVG value={staffLoginUrl(cleanSlug)} size={140} />
                                    </div>
                                </div>
                            )}

                            <div className="flex justify-end">
                                <Button type="submit" variant="secondary" size="lg" loading={slugSaving}>
                                    Adresi Kaydet
                                </Button>
                            </div>
                        </form>
                    </Card>
                </div>
            </QueryState>
        </div>
    );
}

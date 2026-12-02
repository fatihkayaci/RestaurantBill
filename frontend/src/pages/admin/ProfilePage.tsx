import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import axios from "axios";
import { userService } from "@/features/users/api/userService";
import type { UpdateUser } from "@/features/users/types";
import { authService } from "@/features/auth/api/authService";
import { VerificationCodeType } from "@/features/auth/types";
import { jwtDecode } from "jwt-decode";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { QueryState } from "@/components/ui/query-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useLoader } from "@/lib/useLoader";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
} from "@/components/ui/dialog";

const profileSchema = z.object({
    fullName: z.string().min(1, "Ad soyad zorunludur."),
    email: z.string().email("Geçerli bir e-posta girin.").or(z.literal("")),
    phoneNumber: z.string().optional(),
});

type ProfileForm = z.infer<typeof profileSchema>;

const roleLabel: Record<number, string> = {
    1: "Yönetici", 2: "Garson", 3: "Kasiyer", 4: "Mutfak", 5: "Sahibi", 6: "Kurye",
};


export default function Profile() {
    // Kullanıcı id'si token'dan bir kez okunur; sayfa açıkken değişmez, effect'te setState'e gerek yok.
    const [userId] = useState<string | null>(() => {
        const token = localStorage.getItem("token");
        if (!token) return null;
        const decoded: Record<string, string> = jwtDecode(token);
        return decoded["http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier"];
    });
    const [userCode, setUserCode] = useState("");
    const [role, setRole] = useState(1);
    const [userName, setUserName] = useState("");
    const [initials, setInitials] = useState("A");

    const [currentPassword, setCurrentPassword] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [passwordError, setPasswordError] = useState("");
    const [passwordLoading, setPasswordLoading] = useState(false);

    const [isEmailVerified, setIsEmailVerified] = useState(false);
    const [emailVerifyModalOpen, setEmailVerifyModalOpen] = useState(false);
    const [emailVerifySending, setEmailVerifySending] = useState(false);
    const [emailVerifyCode, setEmailVerifyCode] = useState("");
    const [emailVerifySubmitting, setEmailVerifySubmitting] = useState(false);

    const profileForm = useForm<ProfileForm>({
        resolver: zodResolver(profileSchema),
        defaultValues: { fullName: "", email: "", phoneNumber: "" },
    });
    // reset, useForm'un sabit referanslı metodu; effect bağımlılığına girmesi tekrar çalıştırmaz.
    const { reset: resetProfileForm } = profileForm;
    // watch() yerine useWatch: React Compiler ile uyumlu, sadece fullName değişince yeniden render eder.
    const watchedFullName = useWatch({ control: profileForm.control, name: "fullName" });

    // Hesap bilgisi gelmezse boş form değil hata kutusu + Tekrar dene görünür (boş formu kaydetmek bilgileri silerdi).
    const load = useLoader(async () => {
        const u = await userService.getCurrentUser();
        setUserCode(u.userCode);
        setRole(u.role);
        setUserName(u.userName);
        setInitials(u.fullName.split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase());
        setIsEmailVerified(u.isEmailVerified);
        resetProfileForm({ fullName: u.fullName, email: u.email ?? "", phoneNumber: u.phoneNumber ?? "" });
    });

    const handleSendEmailVerification = async () => {
        if (!userId) return;
        try {
            setEmailVerifySending(true);
            await authService.sendCode({ userId, verificationCodeType: VerificationCodeType.Email });
            setEmailVerifyCode("");
            setEmailVerifyModalOpen(true);
            toast.success("Doğrulama kodu e-posta adresinize gönderildi.");
        } catch (error) {
            if (axios.isAxiosError(error)) {
                toast.error(error.response?.data?.error ?? "Kod gönderilemedi.");
            } else {
                console.log('Beklenmeyen hata:', error);
            }
        } finally {
            setEmailVerifySending(false);
        }
    };

    const handleVerifyEmailCode = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!userId || emailVerifyCode.length !== 6) return;
        try {
            setEmailVerifySubmitting(true);
            await authService.verifyCode({ userId, Code: emailVerifyCode, type: VerificationCodeType.Email });
            setIsEmailVerified(true);
            setEmailVerifyModalOpen(false);
            toast.success("E-posta adresiniz doğrulandı.");
        } catch (error) {
            if (axios.isAxiosError(error)) {
                toast.error(error.response?.data?.error ?? "Doğrulama başarısız.");
            } else {
                console.log('Beklenmeyen hata:', error);
            }
        } finally {
            setEmailVerifySubmitting(false);
        }
    };

    const onProfileSubmit = async (data: ProfileForm) => {
        if (!userId) return;
        try {
            const payload: UpdateUser = {
                id: userId,
                fullName: data.fullName,
                userName: userName,
                email: data.email,
                phoneNumber: data.phoneNumber ?? "",
                userCode,
                role,
            };
            await userService.updateUser(payload);
            setInitials(data.fullName.split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase());
            toast.success("Profil güncellendi.");
        } catch {
            toast.error("Profil güncellenirken bir hata oluştu.");
        }
    };

    const onPasswordSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setPasswordError("");
        if (!newPassword || newPassword.length < 6) { setPasswordError("Yeni şifre en az 6 karakter olmalıdır."); return; }
        if (newPassword !== confirmPassword) { setPasswordError("Şifreler eşleşmiyor."); return; }
        if (!userId) return;
        setPasswordLoading(true);
        try {
            const payload: UpdateUser = {
                id: userId,
                fullName: profileForm.getValues("fullName"),
                userName,
                email: profileForm.getValues("email"),
                phoneNumber: profileForm.getValues("phoneNumber") ?? "",
                password: newPassword,
                userCode,
                role,
            };
            await userService.updateUser(payload);
            toast.success("Şifre güncellendi.");
            setCurrentPassword(""); setNewPassword(""); setConfirmPassword("");
        } catch {
            toast.error("Şifre güncellenirken bir hata oluştu.");
        } finally {
            setPasswordLoading(false);
        }
    };

    const { errors } = profileForm.formState;

    return (
        <div className="space-y-5">
            <PageHeader title="Profil" description="Hesap bilgileri" />

            <QueryState
                state={load}
                errorTitle="Hesap bilgileri yüklenemedi"
                loading={
                    <div role="status" aria-label="Yükleniyor" className="space-y-4">
                        <Skeleton className="h-24 rounded-xl" />
                        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                            <Skeleton className="h-80 rounded-xl" />
                            <Skeleton className="h-64 rounded-xl" />
                        </div>
                    </div>
                }
            >
                <div className="space-y-4">
                    {/* Kullanıcı başlığı */}
                    <Card padding="lg" className="flex-row items-center gap-4">
                        <div className="flex size-14 shrink-0 items-center justify-center rounded-full bg-rb-purple-bg text-title font-bold text-rb-purple" aria-hidden="true">
                            {initials}
                        </div>
                        <div className="min-w-0">
                            <p className="truncate text-title font-bold text-foreground">{watchedFullName || "—"}</p>
                            <p className="mt-0.5 text-label font-medium text-muted-foreground">{roleLabel[role] ?? "Yönetici"}</p>
                        </div>
                    </Card>

                    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
                        {/* Kişisel bilgiler */}
                        <Card padding="lg">
                            <CardTitle>Kişisel bilgiler</CardTitle>
                            <form onSubmit={profileForm.handleSubmit(onProfileSubmit)} className="space-y-4">
                                <Field label="Ad Soyad" error={errors.fullName?.message}>
                                    <Input {...profileForm.register("fullName")} />
                                </Field>
                                <div className="space-y-1.5">
                                    <div className="flex flex-wrap items-center justify-end gap-2">
                                        {isEmailVerified ? (
                                            <Badge variant="success">Doğrulandı</Badge>
                                        ) : (
                                            <>
                                                <Badge variant="danger">Doğrulanmadı</Badge>
                                                <Button variant="link" size="sm" onClick={handleSendEmailVerification} loading={emailVerifySending}>
                                                    E-postayı doğrula
                                                </Button>
                                            </>
                                        )}
                                    </div>
                                    <Field label="E-posta" error={errors.email?.message}>
                                        <Input type="email" {...profileForm.register("email")} />
                                    </Field>
                                </div>
                                <Field label="Telefon">
                                    <Input type="tel" placeholder="0532 000 00 00" {...profileForm.register("phoneNumber")} />
                                </Field>
                                <div className="flex justify-end">
                                    <Button variant="primary" size="lg" type="submit" loading={profileForm.formState.isSubmitting}>
                                        Bilgileri kaydet
                                    </Button>
                                </div>
                            </form>
                        </Card>

                        {/* Şifre değiştir */}
                        <Card padding="lg">
                            <CardTitle>Şifre değiştir</CardTitle>
                            <form onSubmit={onPasswordSubmit} className="space-y-4">
                                <Field label="Mevcut şifre">
                                    <Input
                                        type="password"
                                        autoComplete="current-password"
                                        placeholder="Mevcut şifreniz..."
                                        value={currentPassword}
                                        onChange={e => setCurrentPassword(e.target.value)}
                                    />
                                </Field>
                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                    <Field label="Yeni şifre">
                                        <Input
                                            type="password"
                                            autoComplete="new-password"
                                            aria-invalid={passwordError ? true : undefined}
                                            placeholder="Yeni şifre..."
                                            value={newPassword}
                                            onChange={e => setNewPassword(e.target.value)}
                                        />
                                    </Field>
                                    <Field label="Şifre tekrar">
                                        <Input
                                            type="password"
                                            autoComplete="new-password"
                                            aria-invalid={passwordError ? true : undefined}
                                            placeholder="Şifreyi tekrar girin..."
                                            value={confirmPassword}
                                            onChange={e => setConfirmPassword(e.target.value)}
                                        />
                                    </Field>
                                </div>
                                {passwordError && <p role="alert" className="text-label text-rb-red">{passwordError}</p>}
                                <div className="flex justify-end">
                                    <Button variant="secondary" size="lg" type="submit" loading={passwordLoading}>
                                        Şifreyi güncelle
                                    </Button>
                                </div>
                            </form>
                        </Card>
                    </div>
                </div>
            </QueryState>

            <Dialog open={emailVerifyModalOpen} onOpenChange={setEmailVerifyModalOpen}>
                <DialogContent dirty={emailVerifyCode !== ""}>
                    <DialogHeader>
                        <DialogTitle>E-posta doğrulama</DialogTitle>
                        <DialogDescription>
                            E-posta adresinize gönderilen 6 haneli kodu girin.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={handleVerifyEmailCode} className="space-y-4">
                        <Input
                            type="text"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            aria-label="Doğrulama kodu"
                            maxLength={6}
                            autoFocus
                            value={emailVerifyCode}
                            onChange={e => setEmailVerifyCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                            placeholder="123456"
                            className="text-center text-title tracking-[0.5em] tabular-nums md:text-title"
                        />
                        <DialogFooter>
                            <Button
                                variant="primary"
                                size="lg"
                                type="submit"
                                disabled={emailVerifyCode.length !== 6}
                                loading={emailVerifySubmitting}
                            >
                                Doğrula
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
}

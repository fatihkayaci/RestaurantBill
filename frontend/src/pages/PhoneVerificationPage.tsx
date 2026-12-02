import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { jwtDecode } from "jwt-decode";
import axios from "axios";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { authService } from "@/features/auth/api/authService";
import { VerificationCodeType } from "@/features/auth/types";
import { getHomePathFromToken, startSession } from "@/lib/auth";

const CODE_LENGTH = 6;
const RESEND_COOLDOWN_SECONDS = 60;

export default function PhoneVerificationPage() {
    const navigate = useNavigate();
    const [code, setCode] = useState<string[]>(Array(CODE_LENGTH).fill(""));
    const [verifyLoading, setVerifyLoading] = useState(false);
    const [resendLoading, setResendLoading] = useState(false);
    const [cooldown, setCooldown] = useState(0);
    const [codeError, setCodeError] = useState<string | null>(null);
    const inputsRef = useRef<(HTMLInputElement | null)[]>([]);
    const hasSentInitialCode = useRef(false);

    const sendCode = async () => {
        const token = localStorage.getItem("token");
        if (!token) return;

        const decoded: Record<string, string> = jwtDecode(token);
        const userId = decoded["http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier"];
        await authService.sendCode({ userId, verificationCodeType: VerificationCodeType.Phone });
    };

    useEffect(() => {
        if (hasSentInitialCode.current) return;
        hasSentInitialCode.current = true;

        sendCode()
            .then(() => setCooldown(RESEND_COOLDOWN_SECONDS))
            .catch((error) => {
                if (axios.isAxiosError(error)) {
                    toast.error(error.response?.data?.error ?? "Kod gönderilemedi.");
                } else {
                    console.log('Beklenmeyen hata:', error);
                }
            });
    }, []);

    useEffect(() => {
        if (cooldown <= 0) return;
        const timer = setTimeout(() => setCooldown(c => c - 1), 1000);
        return () => clearTimeout(timer);
    }, [cooldown]);

    const handleResend = async () => {
        if (cooldown > 0) return;
        try {
            setResendLoading(true);
            await sendCode();
            setCooldown(RESEND_COOLDOWN_SECONDS);
            toast.success("Kod tekrar gönderildi.");
        } catch (error) {
            if (axios.isAxiosError(error)) {
                toast.error(error.response?.data?.error ?? "Kod gönderilemedi.");
            } else {
                console.log('Beklenmeyen hata:', error);
            }
        } finally {
            setResendLoading(false);
        }
    };

    const isComplete = code.every(digit => digit !== "");

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!isComplete) {
            setCodeError("Kodun 6 hanesini de girin.");
            inputsRef.current[code.findIndex(d => d === "")]?.focus();
            return;
        }
        try {
            setVerifyLoading(true);
            const token = localStorage.getItem("token");
            if (!token) return;

            const decoded: Record<string, string> = jwtDecode(token);
            const userId = decoded["http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier"];

            const response = await authService.verifyCode({ userId, Code: code.join(""), type: VerificationCodeType.Phone });
            startSession(response.token);

            toast.success("Telefon numaranız doğrulandı.");

            navigate(response.needsSlugSetup ? "/setup-slug" : getHomePathFromToken(response.token));
        } catch (error) {
            if (axios.isAxiosError(error)) {
                toast.error(error.response?.data?.error ?? "Doğrulama başarısız.");
            } else {
                console.log('Beklenmeyen hata:', error);
            }
        } finally {
            setVerifyLoading(false);
        }
    };

    const handleChange = (index: number, value: string) => {
        const digit = value.replace(/\D/g, "").slice(-1);
        const next = [...code];
        next[index] = digit;
        setCode(next);
        setCodeError(null);

        if (digit && index < CODE_LENGTH - 1) {
            inputsRef.current[index + 1]?.focus();
        }
    };

    const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === "Backspace" && !code[index] && index > 0) {
            inputsRef.current[index - 1]?.focus();
        }
    };

    const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
        const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, CODE_LENGTH);
        if (!pasted) return;
        e.preventDefault();
        const next = Array(CODE_LENGTH).fill("");
        pasted.split("").forEach((digit, i) => { next[i] = digit; });
        setCode(next);
        setCodeError(null);
        inputsRef.current[Math.min(pasted.length, CODE_LENGTH - 1)]?.focus();
    };

    return (
        <main className="flex min-h-screen items-center justify-center bg-background p-4 sm:p-6">
            <Card padding="none" className="w-full max-w-md p-6 sm:p-7">
                <h1 className="font-serif text-heading font-bold text-foreground">
                    Telefon numaranızı doğrulayın
                </h1>
                <p id="code-hint" className="mt-1.5 text-label text-muted-foreground">
                    Kayıtlı telefon numaranıza gönderilen 6 haneli kodu girin.
                </p>

                <form onSubmit={handleSubmit} noValidate>
                    <fieldset
                        className="mt-6 min-w-0"
                        aria-describedby={codeError ? "code-error" : "code-hint"}
                        aria-invalid={codeError ? true : undefined}
                    >
                        <legend className="sr-only">Doğrulama kodu</legend>
                        <div className="flex justify-between gap-2">
                            {code.map((digit, index) => (
                                <Input
                                    key={index}
                                    ref={el => { inputsRef.current[index] = el; }}
                                    type="text"
                                    inputMode="numeric"
                                    autoComplete={index === 0 ? "one-time-code" : "off"}
                                    aria-label={`Doğrulama kodu ${index + 1}. hane`}
                                    aria-invalid={codeError && !digit ? true : undefined}
                                    maxLength={1}
                                    value={digit}
                                    onChange={e => handleChange(index, e.target.value)}
                                    onKeyDown={e => handleKeyDown(index, e)}
                                    onPaste={handlePaste}
                                    className="h-13 max-w-11 flex-1 rounded-xl px-0 text-center text-title font-semibold tabular-nums md:text-title"
                                />
                            ))}
                        </div>
                        {codeError && (
                            <p id="code-error" role="alert" className="mt-2 text-label text-rb-red">{codeError}</p>
                        )}
                    </fieldset>

                    <Button type="submit" variant="primary" size="touch" loading={verifyLoading} className="mt-6 w-full">
                        {verifyLoading ? "Doğrulanıyor..." : "Doğrula"}
                    </Button>
                </form>

                <p className="mt-4 text-center text-label text-muted-foreground">
                    Kod gelmedi mi?{" "}
                    <Button
                        variant="link"
                        onClick={handleResend}
                        disabled={cooldown > 0}
                        loading={resendLoading}
                        className="h-auto p-0 text-label font-semibold tabular-nums"
                    >
                        {resendLoading ? "Gönderiliyor..." : cooldown > 0 ? `Tekrar gönder (${cooldown} sn)` : "Tekrar gönder"}
                    </Button>
                </p>
            </Card>
        </main>
    );
}

using OtpNet;

namespace RestaurantBill.Application.Common.Platform;

/// <summary>TOTP (RFC 6238, 30 sn, 6 hane). Saat kayması için bir önceki ve bir sonraki adım da kabul edilir.</summary>
public static class PlatformTotp
{
    public static string GenerateSecret() => Base32Encoding.ToString(KeyGeneration.GenerateRandomKey(20));

    public static string BuildUri(string base32Secret, string accountEmail, string issuer)
    {
        string label = Uri.EscapeDataString($"{issuer}:{accountEmail}");
        return $"otpauth://totp/{label}?secret={base32Secret}&issuer={Uri.EscapeDataString(issuer)}&algorithm=SHA1&digits=6&period=30";
    }

    /// <summary>Kod geçerliyse eşleşen zaman adımını döner (tekrar kullanımı engellemek için), değilse null.</summary>
    public static long? Verify(string base32Secret, string? code, DateTime? nowUtc = null)
    {
        string digits = new((code ?? string.Empty).Where(char.IsDigit).ToArray());
        if (digits.Length != 6)
            return null;

        Totp totp = new(Base32Encoding.ToBytes(base32Secret));
        bool ok = nowUtc is { } now
            ? totp.VerifyTotp(now, digits, out long stepAt, new VerificationWindow(previous: 1, future: 1))
            : totp.VerifyTotp(digits, out stepAt, new VerificationWindow(previous: 1, future: 1));
        return ok ? stepAt : null;
    }

    /// <summary>Test ve araçlar için: verilen anda geçerli kod.</summary>
    public static string ComputeCode(string base32Secret, DateTime nowUtc)
        => new Totp(Base32Encoding.ToBytes(base32Secret)).ComputeTotp(nowUtc);
}

using Microsoft.Extensions.Configuration;

namespace RestaurantBill.Application.Common.Platform;

/// <summary>
/// "PlatformAuth" bölümü: platform yöneticisi kimliği restoran JWT'sinden tamamen ayrıdır (ayrı imza anahtarı,
/// issuer/audience). EncryptionKey TOTP anahtarlarını şifreler; değişirse kurulu 2FA'lar çözülemez.
/// </summary>
public sealed class PlatformAuthOptions
{
    public const string SectionName = "PlatformAuth";
    public const string Scheme = "Platform";

    public string JwtSecret { get; set; } = string.Empty;
    public string Issuer { get; set; } = "SophramPlatform";
    public string Audience { get; set; } = "SophramPlatformPanel";
    /// <summary>Base64, 32 bayt (openssl rand -base64 32).</summary>
    public string EncryptionKey { get; set; } = string.Empty;
    public int AccessTokenMinutes { get; set; } = 15;
    public int SessionDays { get; set; } = 7;
    /// <summary>Doğrulayıcı uygulamada görünen ad.</summary>
    public string TotpIssuer { get; set; } = "Sophram Platform";

    public static PlatformAuthOptions FromConfiguration(IConfiguration configuration)
    {
        PlatformAuthOptions options = new();
        configuration.GetSection(SectionName).Bind(options);
        return options;
    }
}

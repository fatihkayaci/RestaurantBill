namespace RestaurantBill.Domain.Entities.Platform;

/// <summary>
/// Platform yöneticisinin bir cihazdaki oturumu. Refresh token'ın yalnızca SHA-256 karması tutulur ve her yenilemede
/// değişir (rotation). Access token'daki oturum kimliği her istekte bu satıra bakılarak doğrulanır.
/// </summary>
public class PlatformAdminSession : BaseEntity
{
    public Guid AdminId { get; private set; }
    public string RefreshTokenHash { get; private set; } = string.Empty;
    public string? UserAgent { get; private set; }
    public string? Ip { get; private set; }
    public DateTime LastUsedAt { get; private set; }
    public DateTime ExpiresAt { get; private set; }
    public DateTime? RevokedAt { get; private set; }

    protected PlatformAdminSession() { }

    public static PlatformAdminSession Create(Guid adminId, string refreshTokenHash, string? userAgent, string? ip, DateTime nowUtc, DateTime expiresAtUtc)
    {
        return new PlatformAdminSession
        {
            AdminId = adminId,
            RefreshTokenHash = refreshTokenHash,
            UserAgent = Trim(userAgent, 512),
            Ip = Trim(ip, 64),
            LastUsedAt = nowUtc,
            ExpiresAt = expiresAtUtc
        };
    }

    public bool IsActive(DateTime nowUtc) => RevokedAt is null && ExpiresAt > nowUtc;

    public void Rotate(string newRefreshTokenHash, DateTime nowUtc, string? ip, string? userAgent)
    {
        RefreshTokenHash = newRefreshTokenHash;
        LastUsedAt = nowUtc;
        if (!string.IsNullOrWhiteSpace(ip)) Ip = Trim(ip, 64);
        if (!string.IsNullOrWhiteSpace(userAgent)) UserAgent = Trim(userAgent, 512);
    }

    public void Revoke(DateTime nowUtc)
    {
        RevokedAt ??= nowUtc;
    }

    private static string? Trim(string? value, int max)
        => string.IsNullOrEmpty(value) ? value : value.Length > max ? value[..max] : value;
}

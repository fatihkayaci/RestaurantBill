using System.Security.Cryptography;
using Microsoft.Extensions.Caching.Memory;

namespace RestaurantBill.Application.Common.Platform;

/// <summary>
/// Şifre doğrulandıktan sonra 2FA adımına geçiş bileti: 5 dakika geçerli, başarılı doğrulamada silinir (tek kullanımlık),
/// 5 hatalı kodda da geçersiz olur. Bellekte tutulur (tek örnek); uygulama yeniden başlarsa yeniden giriş gerekir.
/// </summary>
public sealed class PlatformChallengeStore
{
    public static readonly TimeSpan Lifetime = TimeSpan.FromMinutes(5);
    public const int MaxFailures = 5;

    private readonly IMemoryCache _cache;

    public PlatformChallengeStore(IMemoryCache cache)
    {
        _cache = cache;
    }

    public sealed class Challenge
    {
        public Guid AdminId { get; init; }
        public int Failures { get; set; }
    }

    public string Create(Guid adminId)
    {
        string token = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32))
            .Replace('+', '-').Replace('/', '_').TrimEnd('=');
        _cache.Set(Key(token), new Challenge { AdminId = adminId }, Lifetime);
        return token;
    }

    public Challenge? Get(string? token)
        => string.IsNullOrWhiteSpace(token) ? null : _cache.Get<Challenge>(Key(token));

    public void Remove(string token) => _cache.Remove(Key(token));

    /// <summary>Hatalı kodu sayar; sınır aşılınca bileti siler.</summary>
    public void RegisterFailure(string token, Challenge challenge)
    {
        challenge.Failures++;
        if (challenge.Failures >= MaxFailures)
            Remove(token);
    }

    private static string Key(string token) => $"platform-challenge:{token}";
}

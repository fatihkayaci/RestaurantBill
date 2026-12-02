using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Microsoft.IdentityModel.Tokens;
using RestaurantBill.Application.Common.Platform;
using RestaurantBill.Domain.Entities.Platform;

namespace RestaurantBill.WebAPI.Services;

/// <summary>Platform şeması access token'ı: ayrı anahtar (PlatformAuth:JwtSecret), ayrı issuer/audience, oturum kimliği (sid).</summary>
public class PlatformTokenService : IPlatformTokenService
{
    public const string SessionClaim = "platform_sid";
    public const string KindClaim = "kind";
    public const string KindValue = "platform";

    private readonly PlatformAuthOptions _options;
    private readonly TimeProvider _clock;

    public PlatformTokenService(PlatformAuthOptions options, TimeProvider clock)
    {
        _options = options;
        _clock = clock;
    }

    public (string Token, DateTime ExpiresAt) CreateAccessToken(PlatformAdmin admin, Guid sessionId)
    {
        if (string.IsNullOrWhiteSpace(_options.JwtSecret) || Encoding.UTF8.GetByteCount(_options.JwtSecret) < 32)
            throw new InvalidOperationException("PlatformAuth:JwtSecret ayarlı değil ya da 32 bayttan kısa.");

        DateTime now = _clock.GetUtcNow().UtcDateTime;
        DateTime expires = now.AddMinutes(Math.Clamp(_options.AccessTokenMinutes, 1, 60));
        List<Claim> claims =
        [
            new(ClaimTypes.NameIdentifier, admin.Id.ToString()),
            new(ClaimTypes.Name, admin.Name),
            new(ClaimTypes.Email, admin.Email),
            new(SessionClaim, sessionId.ToString()),
            new(KindClaim, KindValue)
        ];

        SigningCredentials credentials = new(PlatformAuthExtensionsKey.Create(_options.JwtSecret), SecurityAlgorithms.HmacSha256);
        JwtSecurityToken token = new(_options.Issuer, _options.Audience, claims, notBefore: now, expires: expires, signingCredentials: credentials);
        return (new JwtSecurityTokenHandler().WriteToken(token), expires);
    }
}

internal static class PlatformAuthExtensionsKey
{
    public static SymmetricSecurityKey Create(string secret) => new(Encoding.UTF8.GetBytes(secret));
}

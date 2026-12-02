using System.Security.Claims;
using System.Security.Cryptography;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using RestaurantBill.Application.Common.Platform;
using RestaurantBill.Application.Features.Platform.Auth;
using RestaurantBill.Application.Interfaces;
using RestaurantBill.Domain.Entities.Platform;
using RestaurantBill.WebAPI.Services;

namespace RestaurantBill.WebAPI.Extensions;

/// <summary>
/// Platform yöneticisi kimliği: "Platform" adlı ayrı JWT şeması. Restoran şeması varsayılan kalır; platform
/// controller'ları [Authorize(AuthenticationSchemes = "Platform")] kullanır. Anahtar, issuer ve audience farklı olduğu
/// için iki taraftaki token'lar birbirinin uçlarında geçmez. Her istekte oturum satırı (iptal/pasif yönetici) kontrol edilir.
/// </summary>
public static class PlatformAuthExtensions
{
    public static IServiceCollection AddPlatformAuth(this IServiceCollection services, IConfiguration configuration)
    {
        PlatformAuthOptions options = PlatformAuthOptions.FromConfiguration(configuration);
        services.AddSingleton(options);
        services.AddScoped<IPasswordHasher<PlatformAdmin>, PasswordHasher<PlatformAdmin>>();
        services.AddSingleton<IPlatformTokenService, PlatformTokenService>();
        services.AddSingleton<PlatformChallengeStore>();
        services.AddScoped<PlatformSessionIssuer>();
        // Anahtar ilk kullanımda okunur: eksikse uygulama yine açılır, yalnızca 2FA işlemleri hata verir.
        services.AddSingleton(sp => new SecretProtector(sp.GetRequiredService<PlatformAuthOptions>().EncryptionKey));

        // Sır ayarlı değilse rastgele anahtar: hiçbir platform token'ı doğrulanamaz (restoran tarafı etkilenmez).
        SymmetricSecurityKey signingKey = string.IsNullOrWhiteSpace(options.JwtSecret)
            ? new SymmetricSecurityKey(RandomNumberGenerator.GetBytes(64))
            : PlatformAuthExtensionsKey.Create(options.JwtSecret);

        services.AddAuthentication()
            .AddJwtBearer(PlatformAuthOptions.Scheme, jwt =>
            {
                jwt.TokenValidationParameters = new TokenValidationParameters
                {
                    ValidateIssuer = true,
                    ValidateAudience = true,
                    ValidateLifetime = true,
                    ValidateIssuerSigningKey = true,
                    ValidIssuer = options.Issuer,
                    ValidAudience = options.Audience,
                    IssuerSigningKey = signingKey,
                    ClockSkew = TimeSpan.Zero,
                    NameClaimType = ClaimTypes.Name
                };
                jwt.Events = new JwtBearerEvents
                {
                    OnTokenValidated = ValidateSessionAsync
                };
            });

        return services;
    }

    private static async Task ValidateSessionAsync(TokenValidatedContext context)
    {
        ClaimsPrincipal? principal = context.Principal;
        if (principal?.FindFirst(PlatformTokenService.KindClaim)?.Value != PlatformTokenService.KindValue
            || !Guid.TryParse(principal.FindFirst(PlatformTokenService.SessionClaim)?.Value, out Guid sessionId)
            || !Guid.TryParse(principal.FindFirst(ClaimTypes.NameIdentifier)?.Value, out Guid adminId))
        {
            context.Fail("Geçersiz platform token'ı.");
            return;
        }

        IAppDbContext db = context.HttpContext.RequestServices.GetRequiredService<IAppDbContext>();
        DateTime now = DateTime.UtcNow;
        bool valid = await db.PlatformAdminSessions.AsNoTracking()
            .AnyAsync(s => s.Id == sessionId && s.AdminId == adminId && s.RevokedAt == null && s.ExpiresAt > now
                && db.PlatformAdmins.Any(a => a.Id == adminId && a.IsActive), context.HttpContext.RequestAborted);
        if (!valid)
            context.Fail("Platform oturumu kapatılmış.");
    }
}

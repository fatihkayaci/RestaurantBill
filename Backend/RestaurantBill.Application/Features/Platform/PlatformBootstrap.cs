using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using RestaurantBill.Application.Interfaces;
using RestaurantBill.Domain.Entities.Platform;

namespace RestaurantBill.Application.Features.Platform;

/// <summary>
/// İlk platform yöneticisi: hiç yönetici yoksa ve PlatformBootstrap:Email/Name/Password ayarlıysa açılışta oluşturulur.
/// Yönetici varsa bu ayarlar yok sayılır. Hesap ilk girişte 2FA kurar.
/// </summary>
public static class PlatformBootstrap
{
    public static async Task EnsureInitialAdminAsync(IAppDbContext db, IPasswordHasher<PlatformAdmin> hasher, IConfiguration configuration,
        ILogger logger, CancellationToken cancellationToken = default)
    {
        string? email = configuration["PlatformBootstrap:Email"];
        string? name = configuration["PlatformBootstrap:Name"];
        string? password = configuration["PlatformBootstrap:Password"];
        bool configured = !string.IsNullOrWhiteSpace(email) && !string.IsNullOrWhiteSpace(name) && !string.IsNullOrWhiteSpace(password);

        if (await db.PlatformAdmins.AnyAsync(cancellationToken))
        {
            if (configured)
                logger.LogWarning("PlatformBootstrap ayarları yok sayıldı: zaten platform yöneticisi var. Bu ayarları artık kaldırın.");
            return;
        }

        if (!configured)
        {
            logger.LogWarning("Hiç platform yöneticisi yok. İlk hesabı açmak için PlatformBootstrap:Email, :Name ve :Password ayarlayın.");
            return;
        }

        PlatformAdmin admin = PlatformAdmin.Create(name!, email!);
        PlatformAdmin.EnsurePasswordPolicy(password);
        admin.SetPasswordHash(hasher.HashPassword(admin, password!));
        db.PlatformAdmins.Add(admin);
        db.PlatformAuditEntries.Add(PlatformAuditEntry.Create(null, "system", "admin.create", "admin", admin.Id.ToString(), admin.Email,
            after: "{\"bootstrap\":true}"));
        await db.SaveChangesAsync(cancellationToken);

        logger.LogWarning("İlk platform yöneticisi oluşturuldu ({Email}). PlatformBootstrap ayarlarını (özellikle şifreyi) artık kaldırın.", admin.Email);
    }
}

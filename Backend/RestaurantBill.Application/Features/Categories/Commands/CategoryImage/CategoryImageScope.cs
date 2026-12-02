using Microsoft.EntityFrameworkCore;
using RestaurantBill.Application.Common;
using RestaurantBill.Application.Interfaces;
using RestaurantBill.Domain.Entities;
using RestaurantBill.Domain.Enums;

namespace RestaurantBill.Application.Features.Categories.Commands.CategoryImage;

/// <summary>Kategori görseli komutlarının ortak adımları: kategoriyi bulma (yetki) ve denetim kaydı.</summary>
internal static class CategoryImageScope
{
    /// <summary>
    /// Ürün görseliyle aynı kural: erişilebilen şubelerde aranır, ama yalnız aktif şubenin kategorisine görsel verilir
    /// (yüklenen dosya o şubenin klasörüne gider). Hata mesajı ya da kategori döner.
    /// </summary>
    public static async Task<(Category? Category, string? Error)> FindAsync(
        IAppDbContext db, ICurrentUserService currentUser, Guid categoryId, CancellationToken cancellationToken)
    {
        List<Guid> branchIds = await db.GetAccessibleBranchIdsAsync(currentUser, cancellationToken);
        Category? category = await db.Categories
            .InBranches(branchIds).FirstOrDefaultAsync(c => c.Id == categoryId, cancellationToken);
        if (category is null)
            return (null, "Böyle bir kategori bulunamadı.");
        if (category.BranchId != currentUser.BranchId)
            return (null, "Bu kategoriye erişim yetkiniz yok.");
        return (category, null);
    }

    public static async Task AddAuditLogAsync(
        IAppDbContext db, ICurrentUserService currentUser, Category category, string action, string message, CancellationToken cancellationToken)
    {
        User? actor = await db.Users.FirstOrDefaultAsync(u => u.Id == currentUser.UserId, cancellationToken);
        db.AuditLogs.Add(AuditLog.Create(
            currentUser.BranchId,
            actor?.FullName ?? string.Empty,
            AuditLogCategory.Product,
            AuditLogSeverity.Info,
            action,
            $"{actor?.FullName} {message}",
            nameof(Category),
            category.Id));
    }
}

using Microsoft.EntityFrameworkCore;
using RestaurantBill.Application.Common;
using RestaurantBill.Application.Interfaces;
using RestaurantBill.Domain.Entities;

namespace RestaurantBill.Application.Features.Finance;

// Gelir & Gider'in şube kapsamı. Liste ve rapor IReportScopeResolver ile (admin: kendi şubesi; sahip: seçili şube ya da
// "Tümü"nde bütün şubeler). Kayıt/kategori ekleme tek bir şubede yapılır: sahip "Tümü" modundaysa önce şube seçmeli.
// Id ile gelen kayıt ve kategori, kullanıcının erişebildiği şubelerle sınırlıdır: başka şubeninki "bulunamadı" döner.
internal static class FinanceScope
{
    public const string EntryNotFoundMessage = "Kayıt bulunamadı.";
    public const string CategoryNotFoundMessage = "Kategori bulunamadı.";
    public const string SelectBranchMessage = "Önce bir şube seçin.";

    /// <summary>
    /// İstekte şube verildiyse (erişilebilir olmalı) o, yoksa kullanıcının çalışma kapsamında tek şube varsa o
    /// (DeliveryOrderQueries'teki ResolveSingleBranchAsync ile aynı kural).
    /// </summary>
    public static async Task<(Guid BranchId, string? Error)> ResolveSingleBranchAsync(
        IAppDbContext db, ICurrentUserService currentUser, Guid? branchId, CancellationToken cancellationToken)
    {
        if (branchId is Guid requested && requested != Guid.Empty)
        {
            List<Guid> accessible = await db.GetAccessibleBranchIdsAsync(currentUser, cancellationToken);
            return accessible.Contains(requested) ? (requested, null) : (Guid.Empty, "Şube bulunamadı.");
        }

        List<Guid> working = await db.GetWorkingBranchIdsAsync(currentUser, cancellationToken);
        return working.Count == 1 ? (working[0], null) : (Guid.Empty, SelectBranchMessage);
    }

    public static async Task<FinanceEntry?> FindEntryAsync(IAppDbContext db, ICurrentUserService currentUser, Guid id, CancellationToken cancellationToken)
    {
        List<Guid> branchIds = await db.GetAccessibleBranchIdsAsync(currentUser, cancellationToken);
        return await db.FinanceEntries
            .FirstOrDefaultAsync(e => e.Id == id && branchIds.Contains(e.BranchId) && !e.IsDeleted, cancellationToken);
    }

    public static async Task<FinanceCategory?> FindCategoryAsync(IAppDbContext db, ICurrentUserService currentUser, Guid id, CancellationToken cancellationToken)
    {
        List<Guid> branchIds = await db.GetAccessibleBranchIdsAsync(currentUser, cancellationToken);
        return await db.FinanceCategories
            .FirstOrDefaultAsync(c => c.Id == id && branchIds.Contains(c.BranchId) && !c.IsDeleted, cancellationToken);
    }

    /// <summary>
    /// Şubede hiç kategori yoksa (silinmişler dahil) hazır varsayılanları ekler; kullanıcı hepsini silse de geri gelmez.
    /// </summary>
    public static async Task EnsureDefaultCategoriesAsync(IAppDbContext db, Guid branchId, CancellationToken cancellationToken)
    {
        bool any = await db.FinanceCategories.AnyAsync(c => c.BranchId == branchId, cancellationToken);
        if (any)
            return;

        int order = 0;
        List<FinanceCategory> defaults = FinanceCategory.DefaultNames
            .Select(d => FinanceCategory.Create(branchId, d.Type, d.Name, order++))
            .ToList();
        db.FinanceCategories.AddRange(defaults);

        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            // Aynı anda açılan iki sayfa ikisi birden eklemeye çalıştı; benzersiz indeks ikincisini reddetti.
            // Diğer istek varsayılanları eklediği için bizimkileri bırakmak yeterli.
            foreach (var entry in db.ChangeTracker.Entries<FinanceCategory>().Where(e => defaults.Contains(e.Entity)).ToList())
                entry.State = EntityState.Detached;
        }
    }

    public static async Task<string> ActorNameAsync(IAppDbContext db, ICurrentUserService currentUser, CancellationToken cancellationToken)
        => await db.Users.AsNoTracking().Where(u => u.Id == currentUser.UserId).Select(u => u.FullName).FirstOrDefaultAsync(cancellationToken)
           ?? string.Empty;
}

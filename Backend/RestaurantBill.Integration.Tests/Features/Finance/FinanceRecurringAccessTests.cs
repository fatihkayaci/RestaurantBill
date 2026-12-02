using System.Reflection;
using Microsoft.AspNetCore.Mvc.Routing;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata;
using RestaurantBill.Application.Features.Finance;
using RestaurantBill.Domain.Entities;
using RestaurantBill.Domain.Enums;
using RestaurantBill.Infrastructure.Services;
using RestaurantBill.Integration.Tests.Infrastructure;
using RestaurantBill.WebAPI.Controllers;

namespace RestaurantBill.Integration.Tests.Features.Finance;

// Tekrarlayan gelir/gider: uçlar FinanceController'da (Owner/Admin; FinanceAccessTests yetkiyi bütün uçlar için
// denetler); admin yalnız kendi şubesinin tanımlarını ve bekleyenlerini görür/değiştirir; aynı vade veritabanında
// (RecurringId, DueDate) benzersiz indeksiyle iki kez üretilemez.
public class FinanceRecurringAccessTests : IntegrationTestBase
{
    private ReportScopeResolver Scope() => new(AppDb, CurrentUser);
    private FinanceRecurringGenerator Generator() => new(AppDb, new BusinessDayResolver(), TimeProvider.System);

    private async Task<(FinanceRecurring Own, FinanceRecurring Other)> SeedAsync()
    {
        FinanceCategory ownCategory = FinanceCategory.Create(RestaurantId, FinanceEntryType.Gider, "Elektrik");
        FinanceCategory otherCategory = FinanceCategory.Create(OtherRestaurantId, FinanceEntryType.Gider, "Elektrik");
        DbContext.FinanceCategories.AddRange(ownCategory, otherCategory);
        DateOnly start = DateOnly.FromDateTime(DateTime.UtcNow).AddMonths(-2);
        FinanceRecurring own = FinanceRecurring.Create(RestaurantId, ownCategory, 3200m, false, FinancePaymentMethod.Havale, "Elektrik",
            FinanceRecurrenceFrequency.Aylik, null, 1, null, start, null);
        FinanceRecurring other = FinanceRecurring.Create(OtherRestaurantId, otherCategory, 9999m, false, FinancePaymentMethod.Nakit, "Diğer şube",
            FinanceRecurrenceFrequency.Aylik, null, 1, null, start, null);
        DbContext.FinanceRecurrings.AddRange(own, other);
        await DbContext.SaveChangesAsync();
        return (own, other);
    }

    [Fact]
    public void RecurringEndpoints_LiveUnderFinanceController()
    {
        string[] routes = typeof(FinanceController).GetMethods(BindingFlags.Public | BindingFlags.Instance | BindingFlags.DeclaredOnly)
            .SelectMany(m => m.GetCustomAttributes<HttpMethodAttribute>())
            .Select(a => $"{a.HttpMethods.Single()} {a.Template}")
            .ToArray();

        Assert.Contains("GET recurring", routes);
        Assert.Contains("POST recurring", routes);
        Assert.Contains("PUT recurring/{id:guid}", routes);
        Assert.Contains("PUT recurring/{id:guid}/active", routes);
        Assert.Contains("DELETE recurring/{id:guid}", routes);
        Assert.Contains("GET pending", routes);
        Assert.Contains("POST pending/{id:guid}/confirm", routes);
        Assert.Contains("POST pending/{id:guid}/skip", routes);
    }

    [Fact]
    public async Task Admin_SeesAndGeneratesOnlyOwnBranch()
    {
        var (own, _) = await SeedAsync();

        var pending = await new GetFinancePendingQueryHandler(AppDb, Scope(), Generator())
            .Handle(new GetFinancePendingQuery(), CancellationToken.None);
        var list = await new GetFinanceRecurringsQueryHandler(AppDb, Scope(), Generator())
            .Handle(new GetFinanceRecurringsQuery(), CancellationToken.None);

        Assert.True(pending.IsSuccess, pending.Error);
        Assert.NotEmpty(pending.Value!);
        Assert.All(pending.Value!, p => Assert.Equal(RestaurantId, p.BranchId));
        Assert.Equal(own.Id, Assert.Single(list.Value!).Id);
        // Diğer şubenin vadeleri bu sayfa açılışında üretilmedi.
        Assert.False(await DbContext.FinanceRecurringOccurrences.AnyAsync(o => o.BranchId == OtherRestaurantId));
    }

    [Fact]
    public async Task Admin_CannotTouchOtherBranchRecurringOrPending()
    {
        var (_, other) = await SeedAsync();
        await Generator().GenerateAllAsync(CancellationToken.None);
        FinanceRecurringOccurrence otherPending = await DbContext.FinanceRecurringOccurrences.FirstAsync(o => o.BranchId == OtherRestaurantId);

        var delete = await new DeleteFinanceRecurringCommandHandler(AppDb, CurrentUser)
            .Handle(new DeleteFinanceRecurringCommand { Id = other.Id }, CancellationToken.None);
        var confirm = await new ConfirmFinancePendingCommandHandler(AppDb, CurrentUser).Handle(new ConfirmFinancePendingCommand
        {
            Id = otherPending.Id, Amount = 1m, Date = otherPending.DueDate, PaymentMethod = FinancePaymentMethod.Nakit,
        }, CancellationToken.None);
        var skip = await new SkipFinancePendingCommandHandler(AppDb, CurrentUser)
            .Handle(new SkipFinancePendingCommand { Id = otherPending.Id }, CancellationToken.None);

        Assert.True(delete.IsFailure);
        Assert.True(confirm.IsFailure);
        Assert.True(skip.IsFailure);
        Assert.False(DbContext.FinanceRecurrings.Single(r => r.Id == other.Id).IsDeleted);
        Assert.False(await DbContext.FinanceEntries.AnyAsync(e => e.BranchId == OtherRestaurantId));
    }

    [Fact]
    public void Occurrence_HasUniqueIndexOnRecurringAndDueDate()
    {
        IEntityType type = DbContext.Model.FindEntityType(typeof(FinanceRecurringOccurrence))!;

        IIndex index = Assert.Single(type.GetIndexes(), i =>
            i.Properties.Select(p => p.Name).SequenceEqual([nameof(FinanceRecurringOccurrence.RecurringId), nameof(FinanceRecurringOccurrence.DueDate)]));
        Assert.True(index.IsUnique);
        Assert.Null(index.GetFilter());
        // Aynı bekleyeni iki istek aynı anda onaylayamaz (Postgres xmin satır sürümü).
        Assert.True(type.FindProperty("xmin")!.IsConcurrencyToken);
    }

    [Fact]
    public async Task RepeatedGeneration_FromServiceAndPage_DoesNotDuplicate()
    {
        await SeedAsync();

        await Generator().GenerateAllAsync(CancellationToken.None);
        int countAfterService = await DbContext.FinanceRecurringOccurrences.CountAsync();
        await new GetFinancePendingQueryHandler(AppDb, Scope(), Generator()).Handle(new GetFinancePendingQuery(), CancellationToken.None);
        await Generator().GenerateAllAsync(CancellationToken.None);

        Assert.True(countAfterService > 0);
        Assert.Equal(countAfterService, await DbContext.FinanceRecurringOccurrences.CountAsync());
        Assert.Equal(
            await DbContext.FinanceRecurringOccurrences.Select(o => new { o.RecurringId, o.DueDate }).Distinct().CountAsync(),
            countAfterService);
    }
}

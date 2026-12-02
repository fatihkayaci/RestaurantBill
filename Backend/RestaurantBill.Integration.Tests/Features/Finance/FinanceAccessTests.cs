using System.Reflection;
using Microsoft.AspNetCore.Authorization;
using RestaurantBill.Application.Features.Finance;
using RestaurantBill.Application.Features.Reports.Queries.GetSalesReport;
using RestaurantBill.Domain.Entities;
using RestaurantBill.Domain.Enums;
using RestaurantBill.Infrastructure.Services;
using RestaurantBill.Integration.Tests.Infrastructure;
using RestaurantBill.WebAPI.Controllers;

namespace RestaurantBill.Integration.Tests.Features.Finance;

// Gelir & Gider: yalnız yönetim (Owner/Admin) erişir; admin yalnız kendi şubesinin kayıtlarını görür ve değiştirir;
// raporun satış geliri Satış raporuyla aynı kaynaktan gelir.
public class FinanceAccessTests : IntegrationTestBase
{
    private static readonly DateOnly Today = DateOnly.FromDateTime(DateTime.UtcNow);

    private ReportScopeResolver Scope() => new(AppDb, CurrentUser);

    private async Task<(FinanceEntry Own, FinanceEntry Other)> SeedAsync()
    {
        FinanceCategory ownCategory = FinanceCategory.Create(RestaurantId, FinanceEntryType.Gider, "Kira");
        FinanceCategory otherCategory = FinanceCategory.Create(OtherRestaurantId, FinanceEntryType.Gider, "Kira");
        DbContext.FinanceCategories.AddRange(ownCategory, otherCategory);
        await DbContext.SaveChangesAsync();

        FinanceEntry own = FinanceEntry.Create(RestaurantId, ownCategory, 1000m, Today, FinancePaymentMethod.Havale, "Kira");
        FinanceEntry other = FinanceEntry.Create(OtherRestaurantId, otherCategory, 5000m, Today, FinancePaymentMethod.Nakit, "Diğer şube kirası");
        DbContext.FinanceEntries.AddRange(own, other);
        await DbContext.SaveChangesAsync();
        return (own, other);
    }

    [Fact]
    public void Controller_IsLimitedToOwnerAndAdmin()
    {
        AuthorizeAttribute authorize = typeof(FinanceController).GetCustomAttribute<AuthorizeAttribute>()!;
        string[] roles = authorize.Roles!.Split(',', StringSplitOptions.TrimEntries);

        Assert.Equal(["Owner", "Admin"], roles);
        Assert.DoesNotContain("Cashier", roles);
        Assert.DoesNotContain("Waiter", roles);
        // Hiçbir uç kendi başına yetkiyi gevşetmez.
        Assert.All(typeof(FinanceController).GetMethods(BindingFlags.Public | BindingFlags.Instance | BindingFlags.DeclaredOnly), m =>
        {
            Assert.Null(m.GetCustomAttribute<AllowAnonymousAttribute>());
            Assert.Null(m.GetCustomAttribute<AuthorizeAttribute>());
        });
    }

    [Fact]
    public async Task Admin_SeesOnlyOwnBranchEntries()
    {
        var (own, _) = await SeedAsync();

        var result = await new GetFinanceEntriesQueryHandler(AppDb, Scope())
            .Handle(new GetFinanceEntriesQuery(), CancellationToken.None);

        Assert.True(result.IsSuccess, result.Error);
        Assert.Equal(own.Id, Assert.Single(result.Value!.Items).Id);
    }

    [Fact]
    public async Task Admin_CannotUpdateOrDeleteOtherBranchEntry()
    {
        var (_, other) = await SeedAsync();

        var update = await new UpdateFinanceEntryCommandHandler(AppDb, CurrentUser).Handle(new UpdateFinanceEntryCommand
        {
            Id = other.Id, CategoryId = other.CategoryId, Amount = 1m, Date = Today, PaymentMethod = FinancePaymentMethod.Nakit,
        }, CancellationToken.None);
        var delete = await new DeleteFinanceEntryCommandHandler(AppDb, CurrentUser)
            .Handle(new DeleteFinanceEntryCommand { Id = other.Id }, CancellationToken.None);

        Assert.True(update.IsFailure);
        Assert.True(delete.IsFailure);
        FinanceEntry stored = DbContext.FinanceEntries.Single(e => e.Id == other.Id);
        Assert.Equal(5000m, stored.Amount);
        Assert.False(stored.IsDeleted);
    }

    [Fact]
    public async Task Report_SalesRevenueMatchesSalesReport_AndIgnoresOtherBranch()
    {
        await SeedAsync();
        CashRegister register = CashRegister.Create("Ana Kasa", 0m, RestaurantId);
        CashRegister otherRegister = CashRegister.Create("Diğer Kasa", 0m, OtherRestaurantId);
        DbContext.CashRegisters.AddRange(register, otherRegister);
        Table table = Table.Create("Masa 1", "", DefaultRegionId);
        Table otherTable = Table.Create("Masa 1", "", OtherDefaultRegionId);
        DbContext.Tables.AddRange(table, otherTable);
        await DbContext.SaveChangesAsync();
        Order order = CreateOrder(table);
        Order otherOrder = CreateOrder(otherTable);
        DbContext.Orders.AddRange(order, otherOrder);
        await DbContext.SaveChangesAsync();
        DbContext.Payments.AddRange(
            Payment.Create(order.Id, register.Id, 2400m, 2000m, 400m, PaymentMethod.Kart, 2),
            Payment.Create(order.Id, register.Id, 600m, 500m, 100m, PaymentMethod.Iban, 1),
            Payment.Create(otherOrder.Id, otherRegister.Id, 9999m, 9999m, 0m, PaymentMethod.Nakit, 1));
        await DbContext.SaveChangesAsync();

        var sales = await new GetSalesReportQueryHandler(AppDb, Scope(), new BusinessDayResolver())
            .Handle(new GetSalesReportQuery { From = Today.AddDays(-1), To = Today.AddDays(1) }, CancellationToken.None);
        var finance = await new GetFinanceReportQueryHandler(AppDb, Scope(), new BusinessDayResolver())
            .Handle(new GetFinanceReportQuery { From = Today.AddDays(-1), To = Today.AddDays(1) }, CancellationToken.None);

        Assert.True(finance.IsSuccess, finance.Error);
        Assert.Equal(sales.Value!.TotalRevenue, finance.Value!.SalesRevenue);
        Assert.Equal(3000m, finance.Value.SalesRevenue);
        Assert.Equal(1000m, finance.Value.TotalExpense);
        Assert.Equal(2000m, finance.Value.Net);
    }
}

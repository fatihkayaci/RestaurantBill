using Microsoft.EntityFrameworkCore;
using RestaurantBill.Application.DTOs.Finance;
using RestaurantBill.Application.Features.Finance;
using RestaurantBill.Application.Interfaces;
using RestaurantBill.Application.Tests.Infrastructure;
using RestaurantBill.Domain.Entities;
using RestaurantBill.Domain.Enums;

namespace RestaurantBill.Application.Tests.Features.Finance;

// Gelir & Gider: varsayılan kategoriler, kayıt ekle/düzenle/sil, süzgeçli liste, şube izolasyonu ve rapor hesabı
// (satış geliri ödemelerden, diğer gelir ve giderler kayıtlardan).
public class FinanceHandlerTests : ApplicationTestBase
{
    private static readonly DateOnly Today = DateOnly.FromDateTime(DateTime.UtcNow);
    private readonly Guid _otherBranchId = Guid.NewGuid();

    // Admin: her zaman kendi şubesi (ReportScopeResolver ile aynı kural, sahip senaryosu yok).
    private sealed class AdminScope(IAppDbContext db, ICurrentUserService currentUser) : IReportScopeResolver
    {
        public Task<List<Branch>> ResolveAsync(Guid? requestedBranchId, CancellationToken cancellationToken)
            => db.Branches.Where(b => b.Id == currentUser.BranchId).ToListAsync(cancellationToken);
    }

    // Takvim günü = iş günü (UTC); ödemeler bugün kaydedildiği için yeterli.
    private sealed class UtcDays : IBusinessDayResolver
    {
        public DateOnly ResolveBusinessDay(Branch branch, DateTime utcMoment) => DateOnly.FromDateTime(utcMoment);
        public (DateTime FromUtc, DateTime ToUtc) ToUtcRange(Branch branch, DateOnly from, DateOnly to)
            => (from.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc), to.AddDays(1).ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc));
    }

    private async Task SeedBranchesAsync()
    {
        await SeedActorAsync("Şube Yöneticisi");
        Branch own = Branch.Create("Merkez");
        Branch other = Branch.Create("Kadıköy");
        typeof(BaseEntity).GetProperty(nameof(BaseEntity.Id))!.SetValue(own, CurrentUser.BranchId);
        typeof(BaseEntity).GetProperty(nameof(BaseEntity.Id))!.SetValue(other, _otherBranchId);
        DbContext.Branches.AddRange(own, other);
        await DbContext.SaveChangesAsync();
    }

    private async Task<List<FinanceCategoryDto>> CategoriesAsync()
    {
        var result = await new GetFinanceCategoriesQueryHandler(Db, CurrentUser).Handle(new GetFinanceCategoriesQuery(), CancellationToken.None);
        Assert.True(result.IsSuccess, result.Error);
        return result.Value!;
    }

    private async Task<Guid> CategoryIdAsync(string name)
        => (await CategoriesAsync()).Single(c => c.Name == name).Id;

    private async Task<FinanceEntryDto> AddAsync(string category, decimal amount, DateOnly? date = null,
        FinancePaymentMethod method = FinancePaymentMethod.Nakit, string? description = null)
    {
        var result = await new CreateFinanceEntryCommandHandler(Db, CurrentUser).Handle(new CreateFinanceEntryCommand
        {
            CategoryId = await CategoryIdAsync(category),
            Amount = amount,
            Date = date ?? Today,
            PaymentMethod = method,
            Description = description,
        }, CancellationToken.None);
        Assert.True(result.IsSuccess, result.Error);
        return result.Value!;
    }

    private async Task<FinanceEntry> SeedOtherBranchEntryAsync()
    {
        FinanceCategory category = FinanceCategory.Create(_otherBranchId, FinanceEntryType.Gider, "Kira");
        DbContext.FinanceCategories.Add(category);
        await DbContext.SaveChangesAsync();
        FinanceEntry entry = FinanceEntry.Create(_otherBranchId, category, 999m, Today, FinancePaymentMethod.Nakit, "Başka şube");
        DbContext.FinanceEntries.Add(entry);
        await DbContext.SaveChangesAsync();
        return entry;
    }

    private async Task<List<FinanceEntryDto>> ListAsync(GetFinanceEntriesQuery? query = null)
    {
        var result = await new GetFinanceEntriesQueryHandler(Db, new AdminScope(Db, CurrentUser))
            .Handle(query ?? new GetFinanceEntriesQuery(), CancellationToken.None);
        Assert.True(result.IsSuccess, result.Error);
        return result.Value!.Items;
    }

    private async Task<FinanceReportDto> ReportAsync(DateOnly from, DateOnly to)
    {
        var result = await new GetFinanceReportQueryHandler(Db, new AdminScope(Db, CurrentUser), new UtcDays())
            .Handle(new GetFinanceReportQuery { From = from, To = to }, CancellationToken.None);
        Assert.True(result.IsSuccess, result.Error);
        return result.Value!;
    }

    private async Task SeedPaymentAsync(Guid branchId, decimal amount, PaymentMethod method = PaymentMethod.Kart)
    {
        CashRegister register = CashRegister.Create($"Kasa {Guid.NewGuid():N}"[..12], 0m, branchId);
        DbContext.CashRegisters.Add(register);
        await DbContext.SaveChangesAsync();
        DbContext.Payments.Add(Payment.Create(Guid.NewGuid(), register.Id, amount, amount, 0m, method, 1));
        await DbContext.SaveChangesAsync();
    }

    // ── Kategoriler ─────────────────────────────────────────────────────────────────────────────

    [Fact]
    public async Task Categories_FirstOpen_SeedsDefaults_Once()
    {
        await SeedBranchesAsync();

        List<FinanceCategoryDto> first = await CategoriesAsync();
        List<FinanceCategoryDto> second = await CategoriesAsync();

        Assert.Equal(FinanceCategory.DefaultNames.Count, first.Count);
        Assert.Equal(first.Count, second.Count);
        Assert.Contains(first, c => c is { Name: "Kira", Type: FinanceEntryType.Gider });
        Assert.Contains(first, c => c is { Name: "Diğer gelir", Type: FinanceEntryType.Gelir });
        Assert.All(await DbContext.FinanceCategories.ToListAsync(), c => Assert.Equal(CurrentUser.BranchId, c.BranchId));
    }

    [Fact]
    public async Task Categories_Create_RejectsDuplicateName_CaseInsensitive()
    {
        await SeedBranchesAsync();
        var handler = new CreateFinanceCategoryCommandHandler(Db, CurrentUser);

        var ok = await handler.Handle(new CreateFinanceCategoryCommand { Type = FinanceEntryType.Gider, Name = "Muhasebe" }, CancellationToken.None);
        var duplicate = await handler.Handle(new CreateFinanceCategoryCommand { Type = FinanceEntryType.Gider, Name = "muhasebe" }, CancellationToken.None);
        // Aynı ad diğer türde serbest.
        var otherType = await handler.Handle(new CreateFinanceCategoryCommand { Type = FinanceEntryType.Gelir, Name = "Muhasebe" }, CancellationToken.None);

        Assert.True(ok.IsSuccess, ok.Error);
        Assert.True(duplicate.IsFailure);
        Assert.True(otherType.IsSuccess, otherType.Error);
    }

    [Fact]
    public async Task Categories_Delete_KeepsEntriesWithCategoryName()
    {
        await SeedBranchesAsync();
        FinanceEntryDto entry = await AddAsync("Reklam", 500m);

        var deleted = await new DeleteFinanceCategoryCommandHandler(Db, CurrentUser)
            .Handle(new DeleteFinanceCategoryCommand { Id = entry.CategoryId }, CancellationToken.None);

        Assert.True(deleted.IsSuccess, deleted.Error);
        Assert.DoesNotContain(await CategoriesAsync(), c => c.Id == entry.CategoryId);
        FinanceEntryDto listed = Assert.Single(await ListAsync());
        Assert.Equal("Reklam", listed.CategoryName);
        Assert.True(listed.CategoryDeleted);
        Assert.Equal(500m, (await ReportAsync(Today, Today)).TotalExpense);
    }

    [Fact]
    public async Task Categories_OtherBranch_CannotBeRenamedOrDeleted()
    {
        await SeedBranchesAsync();
        FinanceEntry foreign = await SeedOtherBranchEntryAsync();

        var rename = await new RenameFinanceCategoryCommandHandler(Db, CurrentUser)
            .Handle(new RenameFinanceCategoryCommand { Id = foreign.CategoryId, Name = "Değişti" }, CancellationToken.None);
        var delete = await new DeleteFinanceCategoryCommandHandler(Db, CurrentUser)
            .Handle(new DeleteFinanceCategoryCommand { Id = foreign.CategoryId }, CancellationToken.None);

        Assert.True(rename.IsFailure);
        Assert.True(delete.IsFailure);
        FinanceCategory category = await DbContext.FinanceCategories.SingleAsync(c => c.Id == foreign.CategoryId);
        Assert.Equal("Kira", category.Name);
        Assert.False(category.IsDeleted);
    }

    // ── Kayıtlar ────────────────────────────────────────────────────────────────────────────────

    [Fact]
    public async Task Create_StoresEntry_WithTypeFromCategory_AndAuditLog()
    {
        await SeedBranchesAsync();

        FinanceEntryDto dto = await AddAsync("Kira", 25000m, Today, FinancePaymentMethod.Havale, "Aralık kirası");

        Assert.Equal(FinanceEntryType.Gider, dto.Type);
        Assert.Equal("Kira", dto.CategoryName);
        Assert.Equal(25000m, dto.Amount);
        Assert.Equal("Şube Yöneticisi", dto.CreatedByName);
        Assert.Equal("Merkez", dto.BranchName);
        Assert.Contains(DbContext.AuditLogs, a => a.Action == "FinanceEntryCreated");
        // Kasaya hareket yazılmaz.
        Assert.Empty(DbContext.CashTransactions);
    }

    [Fact]
    public async Task Create_WithOtherBranchCategory_Fails()
    {
        await SeedBranchesAsync();
        FinanceEntry foreign = await SeedOtherBranchEntryAsync();

        var result = await new CreateFinanceEntryCommandHandler(Db, CurrentUser).Handle(new CreateFinanceEntryCommand
        {
            CategoryId = foreign.CategoryId,
            Amount = 10m,
            Date = Today,
            PaymentMethod = FinancePaymentMethod.Nakit,
        }, CancellationToken.None);

        Assert.True(result.IsFailure);
        Assert.Single(DbContext.FinanceEntries);
    }

    [Fact]
    public async Task Validator_RejectsZeroAmount_AndLongDescription()
    {
        var validator = new CreateFinanceEntryCommandValidator();
        CreateFinanceEntryCommand Command(decimal amount, string? description = null) => new()
        {
            CategoryId = Guid.NewGuid(), Amount = amount, Date = Today, PaymentMethod = FinancePaymentMethod.Nakit, Description = description,
        };

        Assert.True((await validator.ValidateAsync(Command(1m))).IsValid);
        Assert.False((await validator.ValidateAsync(Command(0m))).IsValid);
        Assert.False((await validator.ValidateAsync(Command(1.001m))).IsValid);
        Assert.False((await validator.ValidateAsync(Command(1m, new string('a', FinanceEntry.DescriptionMaxLength + 1)))).IsValid);
    }

    [Fact]
    public async Task Update_ChangesEntry_ButNotItsType()
    {
        await SeedBranchesAsync();
        FinanceEntryDto entry = await AddAsync("Kira", 100m);
        var handler = new UpdateFinanceEntryCommandHandler(Db, CurrentUser);

        var ok = await handler.Handle(new UpdateFinanceEntryCommand
        {
            Id = entry.Id, CategoryId = await CategoryIdAsync("Reklam"), Amount = 150m, Date = Today.AddDays(-1),
            PaymentMethod = FinancePaymentMethod.Kart, Description = "Afiş",
        }, CancellationToken.None);
        var typeChange = await handler.Handle(new UpdateFinanceEntryCommand
        {
            Id = entry.Id, CategoryId = await CategoryIdAsync("Diğer gelir"), Amount = 150m, Date = Today,
            PaymentMethod = FinancePaymentMethod.Kart,
        }, CancellationToken.None);

        Assert.True(ok.IsSuccess, ok.Error);
        Assert.Equal("Reklam", ok.Value!.CategoryName);
        Assert.Equal(150m, ok.Value.Amount);
        Assert.Equal(FinancePaymentMethod.Kart, ok.Value.PaymentMethod);
        Assert.True(typeChange.IsFailure);
        Assert.Equal(FinanceEntryType.Gider, (await DbContext.FinanceEntries.SingleAsync()).Type);
    }

    [Fact]
    public async Task OtherBranchEntry_IsNotListed_NorUpdatable_NorDeletable()
    {
        await SeedBranchesAsync();
        FinanceEntryDto own = await AddAsync("Kira", 100m);
        FinanceEntry foreign = await SeedOtherBranchEntryAsync();

        var update = await new UpdateFinanceEntryCommandHandler(Db, CurrentUser).Handle(new UpdateFinanceEntryCommand
        {
            Id = foreign.Id, CategoryId = foreign.CategoryId, Amount = 1m, Date = Today, PaymentMethod = FinancePaymentMethod.Nakit,
        }, CancellationToken.None);
        var delete = await new DeleteFinanceEntryCommandHandler(Db, CurrentUser)
            .Handle(new DeleteFinanceEntryCommand { Id = foreign.Id }, CancellationToken.None);

        FinanceEntryDto listed = Assert.Single(await ListAsync());
        Assert.Equal(own.Id, listed.Id);
        Assert.True(update.IsFailure);
        Assert.True(delete.IsFailure);
        FinanceEntry stored = await DbContext.FinanceEntries.SingleAsync(e => e.Id == foreign.Id);
        Assert.Equal(999m, stored.Amount);
        Assert.False(stored.IsDeleted);
    }

    [Fact]
    public async Task Delete_IsSoft_AndHidesFromListAndReport()
    {
        await SeedBranchesAsync();
        FinanceEntryDto entry = await AddAsync("Kira", 100m);

        var result = await new DeleteFinanceEntryCommandHandler(Db, CurrentUser)
            .Handle(new DeleteFinanceEntryCommand { Id = entry.Id }, CancellationToken.None);

        Assert.True(result.IsSuccess, result.Error);
        Assert.Empty(await ListAsync());
        Assert.True((await DbContext.FinanceEntries.SingleAsync()).IsDeleted);
        Assert.Equal(0m, (await ReportAsync(Today, Today)).TotalExpense);
    }

    [Fact]
    public async Task List_FiltersByDateTypeCategory_AndPages()
    {
        await SeedBranchesAsync();
        await AddAsync("Kira", 100m, Today.AddDays(-40));
        await AddAsync("Reklam", 50m, Today.AddDays(-1));
        await AddAsync("Reklam", 60m, Today);
        await AddAsync("Diğer gelir", 70m, Today);

        Assert.Equal(3, (await ListAsync(new GetFinanceEntriesQuery { From = Today.AddDays(-7), To = Today })).Count);
        Assert.Single(await ListAsync(new GetFinanceEntriesQuery { Type = FinanceEntryType.Gelir }));
        Assert.Equal(2, (await ListAsync(new GetFinanceEntriesQuery { CategoryId = await CategoryIdAsync("Reklam") })).Count);

        var page = await new GetFinanceEntriesQueryHandler(Db, new AdminScope(Db, CurrentUser))
            .Handle(new GetFinanceEntriesQuery { PageNumber = 2, PageSize = 3 }, CancellationToken.None);
        Assert.Equal(4, page.Value!.TotalCount);
        Assert.Equal(2, page.Value.TotalPages);
        // En eski kayıt (40 gün önce) son sayfada.
        Assert.Equal(100m, Assert.Single(page.Value.Items).Amount);
    }

    // ── Rapor ───────────────────────────────────────────────────────────────────────────────────

    [Fact]
    public async Task Report_CombinesSalesFromPayments_WithEntries()
    {
        await SeedBranchesAsync();
        await SeedPaymentAsync(CurrentUser.BranchId, 1000m, PaymentMethod.Kart);
        await SeedPaymentAsync(CurrentUser.BranchId, 500m, PaymentMethod.Nakit);
        await SeedPaymentAsync(_otherBranchId, 7777m); // başka şubenin satışı sayılmaz
        await SeedOtherBranchEntryAsync();             // başka şubenin gideri sayılmaz

        await AddAsync("Kira", 600m, Today, FinancePaymentMethod.Havale);
        await AddAsync("Reklam", 300m, Today, FinancePaymentMethod.Nakit);
        await AddAsync("Reklam", 100m, Today, FinancePaymentMethod.Nakit);
        await AddAsync("Diğer gelir", 250m, Today, FinancePaymentMethod.Nakit);
        await AddAsync("Kira", 5000m, Today.AddMonths(-2)); // dönem dışı

        FinanceReportDto report = await ReportAsync(Today, Today);

        Assert.Equal(1500m, report.SalesRevenue);
        Assert.Equal(250m, report.OtherIncome);
        Assert.Equal(1750m, report.TotalIncome);
        Assert.Equal(1000m, report.TotalExpense);
        Assert.Equal(750m, report.Net);
        Assert.Equal(3, report.ExpenseCount);
        Assert.Equal(1, report.IncomeCount);

        Assert.Collection(report.ExpenseByCategory,
            c => { Assert.Equal("Kira", c.CategoryName); Assert.Equal(600m, c.Amount); Assert.Equal(60m, c.Percent); },
            c => { Assert.Equal("Reklam", c.CategoryName); Assert.Equal(400m, c.Amount); Assert.Equal(2, c.Count); Assert.Equal(40m, c.Percent); });
        Assert.Collection(report.ExpenseByPaymentMethod,
            m => { Assert.Equal(FinancePaymentMethod.Havale, m.Method); Assert.Equal(600m, m.Amount); },
            m => { Assert.Equal(FinancePaymentMethod.Nakit, m.Method); Assert.Equal(400m, m.Amount); });
        Assert.Equal("Diğer gelir", Assert.Single(report.IncomeByCategory).CategoryName);
    }

    [Fact]
    public async Task Report_NetCanBeNegative_AndEmptyPeriodIsZero()
    {
        await SeedBranchesAsync();
        await AddAsync("Kira", 800m);

        FinanceReportDto report = await ReportAsync(Today, Today);
        FinanceReportDto empty = await ReportAsync(Today.AddYears(-1), Today.AddYears(-1));

        Assert.Equal(-800m, report.Net);
        Assert.Equal(0m, empty.TotalIncome);
        Assert.Equal(0m, empty.TotalExpense);
        Assert.Empty(empty.ExpenseByCategory);
    }
}

using Microsoft.EntityFrameworkCore;
using RestaurantBill.Application.DTOs.Finance;
using RestaurantBill.Application.Features.Finance;
using RestaurantBill.Application.Interfaces;
using RestaurantBill.Application.Tests.Infrastructure;
using RestaurantBill.Domain.Entities;
using RestaurantBill.Domain.Enums;
using RestaurantBill.Persistence.Context;

namespace RestaurantBill.Application.Tests.Features.Finance;

// Tekrarlayan gelir/gider: üretim idempotent; sabit → kayıt, değişken → bekleyen (rapora girmez); onay → kayıt + rapor;
// atla → kayıt yok; 12 ay sınırı; pasif/silinmiş tanım üretmez; düzenleme geçmişi değiştirmez; şube izolasyonu;
// eşzamanlı üretimde benzersiz indeks çakışması sessizce atlanır.
public class FinanceRecurringHandlerTests : ApplicationTestBase
{
    private static readonly DateOnly Today = new(2026, 12, 15);
    private readonly Guid _otherBranchId = Guid.NewGuid();
    private readonly ManualClock _clock = new(Today);

    private sealed class ManualClock(DateOnly day) : TimeProvider
    {
        public DateOnly Day { get; set; } = day;
        public override DateTimeOffset GetUtcNow() => new(Day.ToDateTime(new TimeOnly(12, 0)), TimeSpan.Zero);
    }

    private sealed class AdminScope(IAppDbContext db, ICurrentUserService currentUser) : IReportScopeResolver
    {
        public Task<List<Branch>> ResolveAsync(Guid? requestedBranchId, CancellationToken cancellationToken)
            => db.Branches.Where(b => b.Id == currentUser.BranchId).ToListAsync(cancellationToken);
    }

    private sealed class UtcDays : IBusinessDayResolver
    {
        public DateOnly ResolveBusinessDay(Branch branch, DateTime utcMoment) => DateOnly.FromDateTime(utcMoment);
        public (DateTime FromUtc, DateTime ToUtc) ToUtcRange(Branch branch, DateOnly from, DateOnly to)
            => (from.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc), to.AddDays(1).ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc));
    }

    private FinanceRecurringGenerator Generator(IAppDbContext? db = null) => new(db ?? Db, new UtcDays(), _clock);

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

    private async Task<Guid> CategoryIdAsync(string name)
    {
        var result = await new GetFinanceCategoriesQueryHandler(Db, CurrentUser).Handle(new GetFinanceCategoriesQuery(), CancellationToken.None);
        Assert.True(result.IsSuccess, result.Error);
        return result.Value!.Single(c => c.Name == name).Id;
    }

    private async Task<FinanceRecurringDto> CreateMonthlyAsync(string category, decimal amount, int day, DateOnly start,
        bool isFixed = true, string? description = null, DateOnly? end = null)
    {
        var result = await new CreateFinanceRecurringCommandHandler(Db, CurrentUser, Generator()).Handle(new CreateFinanceRecurringCommand
        {
            CategoryId = await CategoryIdAsync(category),
            Amount = amount,
            IsFixedAmount = isFixed,
            PaymentMethod = FinancePaymentMethod.Havale,
            Description = description,
            Frequency = FinanceRecurrenceFrequency.Aylik,
            MonthDay = day,
            StartDate = start,
            EndDate = end,
        }, CancellationToken.None);
        Assert.True(result.IsSuccess, result.Error);
        return result.Value!;
    }

    private async Task<List<FinancePendingDto>> PendingAsync()
    {
        var result = await new GetFinancePendingQueryHandler(Db, new AdminScope(Db, CurrentUser), Generator())
            .Handle(new GetFinancePendingQuery(), CancellationToken.None);
        Assert.True(result.IsSuccess, result.Error);
        return result.Value!;
    }

    private async Task<FinanceReportDto> ReportAsync(DateOnly from, DateOnly to)
    {
        var result = await new GetFinanceReportQueryHandler(Db, new AdminScope(Db, CurrentUser), new UtcDays())
            .Handle(new GetFinanceReportQuery { From = from, To = to }, CancellationToken.None);
        Assert.True(result.IsSuccess, result.Error);
        return result.Value!;
    }

    private Task<List<FinanceEntry>> EntriesAsync() => DbContext.FinanceEntries.AsNoTracking().Where(e => !e.IsDeleted).OrderBy(e => e.Date).ToListAsync();

    private async Task<FinanceRecurring> SeedOtherBranchRecurringAsync(bool isFixed)
    {
        FinanceCategory category = FinanceCategory.Create(_otherBranchId, FinanceEntryType.Gider, "Elektrik");
        DbContext.FinanceCategories.Add(category);
        FinanceRecurring recurring = FinanceRecurring.Create(_otherBranchId, category, 750m, isFixed, FinancePaymentMethod.Nakit, "Başka şube",
            FinanceRecurrenceFrequency.Aylik, null, 1, null, new DateOnly(2026, 12, 1), null);
        DbContext.FinanceRecurrings.Add(recurring);
        await DbContext.SaveChangesAsync();
        return recurring;
    }

    // ── Üretim ──────────────────────────────────────────────────────────────────────────────────

    [Fact]
    public async Task Fixed_WritesEntriesUpToToday_WithRecurringLink()
    {
        await SeedBranchesAsync();

        FinanceRecurringDto rent = await CreateMonthlyAsync("Kira", 25_000m, 5, new DateOnly(2026, 10, 1), description: "Dükkan kirası");

        List<FinanceEntry> entries = await EntriesAsync();
        Assert.Equal([new(2026, 10, 5), new(2026, 11, 5), new(2026, 12, 5)], entries.Select(e => e.Date));
        Assert.All(entries, e =>
        {
            Assert.Equal(rent.Id, e.RecurringId);
            Assert.Equal(25_000m, e.Amount);
            Assert.Equal("Dükkan kirası", e.Description);
            Assert.Equal(FinancePaymentMethod.Havale, e.PaymentMethod);
        });
        Assert.Equal(3, await DbContext.FinanceRecurringOccurrences.CountAsync(o => o.Status == FinanceOccurrenceStatus.Yazildi));
        Assert.Equal(new DateOnly(2027, 1, 5), rent.NextDueDate);
        Assert.Contains(await DbContext.AuditLogs.ToListAsync(), a => a.Action == "FinanceRecurringGenerated");
    }

    [Fact]
    public async Task Generation_IsIdempotent()
    {
        await SeedBranchesAsync();
        await CreateMonthlyAsync("Kira", 1000m, 1, new DateOnly(2026, 6, 1));
        await CreateMonthlyAsync("Elektrik/Su/Doğalgaz", 3200m, 1, new DateOnly(2026, 6, 1), isFixed: false);

        int again = await Generator().GenerateAllAsync(CancellationToken.None);
        await PendingAsync();
        await PendingAsync();

        Assert.Equal(0, again);
        Assert.Equal(7, (await EntriesAsync()).Count);
        Assert.Equal(7, (await PendingAsync()).Count);
        Assert.Equal(14, await DbContext.FinanceRecurringOccurrences.CountAsync());
    }

    [Fact]
    public async Task NextDay_GeneratesOnlyNewDueDates()
    {
        await SeedBranchesAsync();
        await CreateMonthlyAsync("Kira", 1000m, 16, new DateOnly(2026, 12, 1));
        Assert.Empty(await EntriesAsync());

        _clock.Day = Today.AddDays(1);
        int created = await Generator().GenerateAllAsync(CancellationToken.None);

        Assert.Equal(1, created);
        Assert.Equal(new DateOnly(2026, 12, 16), Assert.Single(await EntriesAsync()).Date);
    }

    [Fact]
    public async Task Backfill_IsLimitedTo12Months()
    {
        await SeedBranchesAsync();

        await CreateMonthlyAsync("Kira", 1000m, 1, new DateOnly(2020, 1, 1));

        List<FinanceEntry> entries = await EntriesAsync();
        Assert.Equal(12, entries.Count);
        Assert.Equal(new DateOnly(2026, 1, 1), entries[0].Date);
        Assert.Equal(new DateOnly(2026, 12, 1), entries[^1].Date);
    }

    [Fact]
    public async Task EndDate_StopsGeneration()
    {
        await SeedBranchesAsync();

        await CreateMonthlyAsync("Kira", 1000m, 1, new DateOnly(2026, 9, 1), end: new DateOnly(2026, 10, 31));

        Assert.Equal([new(2026, 9, 1), new(2026, 10, 1)], (await EntriesAsync()).Select(e => e.Date));
    }

    [Fact]
    public async Task Variable_CreatesPending_NotInReport()
    {
        await SeedBranchesAsync();

        await CreateMonthlyAsync("Elektrik/Su/Doğalgaz", 3200m, 10, new DateOnly(2026, 12, 1), isFixed: false, description: "Elektrik");

        FinancePendingDto pending = Assert.Single(await PendingAsync());
        Assert.Equal(new DateOnly(2026, 12, 10), pending.DueDate);
        Assert.Equal(3200m, pending.EstimatedAmount);
        Assert.Equal("Elektrik", pending.Description);
        Assert.Empty(await EntriesAsync());
        Assert.Equal(0m, (await ReportAsync(new DateOnly(2026, 12, 1), new DateOnly(2026, 12, 31))).TotalExpense);
    }

    [Fact]
    public async Task Confirm_WritesEntryWithCorrectedValues_AndEntersReport()
    {
        await SeedBranchesAsync();
        FinanceRecurringDto bill = await CreateMonthlyAsync("Elektrik/Su/Doğalgaz", 3200m, 10, new DateOnly(2026, 12, 1), isFixed: false);
        FinancePendingDto pending = Assert.Single(await PendingAsync());

        var result = await new ConfirmFinancePendingCommandHandler(Db, CurrentUser).Handle(new ConfirmFinancePendingCommand
        {
            Id = pending.Id, Amount = 3456.78m, Date = new DateOnly(2026, 12, 12), PaymentMethod = FinancePaymentMethod.Kart,
        }, CancellationToken.None);

        Assert.True(result.IsSuccess, result.Error);
        Assert.Equal(bill.Id, result.Value!.RecurringId);
        FinanceEntry entry = Assert.Single(await EntriesAsync());
        Assert.Equal(3456.78m, entry.Amount);
        Assert.Equal(new DateOnly(2026, 12, 12), entry.Date);
        Assert.Equal(FinancePaymentMethod.Kart, entry.PaymentMethod);
        Assert.Empty(await PendingAsync());
        Assert.Equal(3456.78m, (await ReportAsync(new DateOnly(2026, 12, 1), new DateOnly(2026, 12, 31))).TotalExpense);
        Assert.Contains(await DbContext.AuditLogs.ToListAsync(), a => a.Action == "FinanceRecurringConfirmed");

        // İkinci onay reddedilir: çift kayıt yok.
        var again = await new ConfirmFinancePendingCommandHandler(Db, CurrentUser).Handle(new ConfirmFinancePendingCommand
        {
            Id = pending.Id, Amount = 1m, Date = Today, PaymentMethod = FinancePaymentMethod.Nakit,
        }, CancellationToken.None);
        Assert.True(again.IsFailure);
        Assert.Single(await EntriesAsync());
    }

    [Fact]
    public async Task Skip_WritesNothing_AndIsNotRegenerated()
    {
        await SeedBranchesAsync();
        await CreateMonthlyAsync("Elektrik/Su/Doğalgaz", 3200m, 10, new DateOnly(2026, 12, 1), isFixed: false);
        FinancePendingDto pending = Assert.Single(await PendingAsync());

        var result = await new SkipFinancePendingCommandHandler(Db, CurrentUser)
            .Handle(new SkipFinancePendingCommand { Id = pending.Id }, CancellationToken.None);

        Assert.True(result.IsSuccess, result.Error);
        Assert.Empty(await PendingAsync());
        Assert.Empty(await EntriesAsync());
        Assert.Equal(FinanceOccurrenceStatus.Atlandi, (await DbContext.FinanceRecurringOccurrences.SingleAsync()).Status);
        Assert.Contains(await DbContext.AuditLogs.ToListAsync(), a => a.Action == "FinanceRecurringSkipped");
    }

    [Fact]
    public async Task Inactive_DoesNotGenerate_AndReactivationDoesNotBackfill()
    {
        await SeedBranchesAsync();
        FinanceRecurringDto rent = await CreateMonthlyAsync("Kira", 1000m, 20, new DateOnly(2026, 12, 1));
        var toggle = new SetFinanceRecurringActiveCommandHandler(Db, CurrentUser, Generator());

        Assert.True((await toggle.Handle(new SetFinanceRecurringActiveCommand { Id = rent.Id, IsActive = false }, CancellationToken.None)).IsSuccess);
        _clock.Day = new DateOnly(2027, 2, 10);
        await Generator().GenerateAllAsync(CancellationToken.None);
        Assert.Empty(await EntriesAsync());

        var reactivated = await toggle.Handle(new SetFinanceRecurringActiveCommand { Id = rent.Id, IsActive = true }, CancellationToken.None);
        Assert.True(reactivated.IsSuccess, reactivated.Error);
        Assert.Empty(await EntriesAsync());
        Assert.Equal(new DateOnly(2027, 2, 20), reactivated.Value!.NextDueDate);

        _clock.Day = new DateOnly(2027, 2, 20);
        await Generator().GenerateAllAsync(CancellationToken.None);
        Assert.Equal(new DateOnly(2027, 2, 20), Assert.Single(await EntriesAsync()).Date);
    }

    [Fact]
    public async Task Deleted_StopsGeneration_KeepsHistoryAndPending()
    {
        await SeedBranchesAsync();
        FinanceRecurringDto rent = await CreateMonthlyAsync("Kira", 1000m, 1, new DateOnly(2026, 12, 1));
        FinanceRecurringDto bill = await CreateMonthlyAsync("Elektrik/Su/Doğalgaz", 3200m, 1, new DateOnly(2026, 12, 1), isFixed: false);
        var delete = new DeleteFinanceRecurringCommandHandler(Db, CurrentUser);

        Assert.True((await delete.Handle(new DeleteFinanceRecurringCommand { Id = rent.Id }, CancellationToken.None)).IsSuccess);
        Assert.True((await delete.Handle(new DeleteFinanceRecurringCommand { Id = bill.Id }, CancellationToken.None)).IsSuccess);
        _clock.Day = new DateOnly(2027, 3, 1);
        await Generator().GenerateAllAsync(CancellationToken.None);

        Assert.Equal(new DateOnly(2026, 12, 1), Assert.Single(await EntriesAsync()).Date);
        FinancePendingDto pending = Assert.Single(await PendingAsync());
        var list = await new GetFinanceRecurringsQueryHandler(Db, new AdminScope(Db, CurrentUser), Generator())
            .Handle(new GetFinanceRecurringsQuery(), CancellationToken.None);
        Assert.Empty(list.Value!);

        // Silinmiş tanımın bekleyeni yine onaylanabilir.
        var confirmed = await new ConfirmFinancePendingCommandHandler(Db, CurrentUser).Handle(new ConfirmFinancePendingCommand
        {
            Id = pending.Id, Amount = 3000m, Date = pending.DueDate, PaymentMethod = FinancePaymentMethod.Havale,
        }, CancellationToken.None);
        Assert.True(confirmed.IsSuccess, confirmed.Error);
    }

    [Fact]
    public async Task Update_AffectsOnlyFutureDueDates()
    {
        await SeedBranchesAsync();
        FinanceRecurringDto rent = await CreateMonthlyAsync("Kira", 1000m, 5, new DateOnly(2026, 10, 1));

        var updated = await new UpdateFinanceRecurringCommandHandler(Db, CurrentUser, Generator()).Handle(new UpdateFinanceRecurringCommand
        {
            Id = rent.Id,
            CategoryId = rent.CategoryId,
            Amount = 2000m,
            IsFixedAmount = true,
            PaymentMethod = FinancePaymentMethod.Nakit,
            Frequency = FinanceRecurrenceFrequency.Aylik,
            MonthDay = 10,
            // Başlangıç geçmişe çekilse de geçmiş vadeler yeniden üretilmez.
            StartDate = new DateOnly(2026, 1, 1),
        }, CancellationToken.None);

        Assert.True(updated.IsSuccess, updated.Error);
        List<FinanceEntry> entries = await EntriesAsync();
        Assert.Equal([new(2026, 10, 5), new(2026, 11, 5), new(2026, 12, 5)], entries.Select(e => e.Date));
        Assert.All(entries, e => Assert.Equal(1000m, e.Amount));
        Assert.Equal(new DateOnly(2027, 1, 10), updated.Value!.NextDueDate);

        _clock.Day = new DateOnly(2027, 1, 10);
        await Generator().GenerateAllAsync(CancellationToken.None);
        FinanceEntry next = (await EntriesAsync())[^1];
        Assert.Equal(new DateOnly(2027, 1, 10), next.Date);
        Assert.Equal(2000m, next.Amount);
        Assert.Equal(FinancePaymentMethod.Nakit, next.PaymentMethod);
    }

    [Fact]
    public async Task AutoWrittenEntry_CanBeEditedAndDeleted_WithoutRegeneration()
    {
        await SeedBranchesAsync();
        await CreateMonthlyAsync("Kira", 1000m, 1, new DateOnly(2026, 12, 1));
        FinanceEntry entry = Assert.Single(await EntriesAsync());

        var deleted = await new DeleteFinanceEntryCommandHandler(Db, CurrentUser).Handle(new DeleteFinanceEntryCommand { Id = entry.Id }, CancellationToken.None);
        await Generator().GenerateAllAsync(CancellationToken.None);
        await PendingAsync();

        Assert.True(deleted.IsSuccess, deleted.Error);
        Assert.Empty(await EntriesAsync());
    }

    [Fact]
    public async Task Create_RejectsCategoryOfOtherBranch_AndUpdateRejectsTypeChange()
    {
        await SeedBranchesAsync();
        FinanceCategory foreign = FinanceCategory.Create(_otherBranchId, FinanceEntryType.Gider, "Kira");
        DbContext.FinanceCategories.Add(foreign);
        await DbContext.SaveChangesAsync();

        var create = await new CreateFinanceRecurringCommandHandler(Db, CurrentUser, Generator()).Handle(new CreateFinanceRecurringCommand
        {
            CategoryId = foreign.Id, Amount = 1m, IsFixedAmount = true, PaymentMethod = FinancePaymentMethod.Nakit,
            Frequency = FinanceRecurrenceFrequency.Aylik, MonthDay = 1, StartDate = Today,
        }, CancellationToken.None);
        Assert.True(create.IsFailure);

        FinanceRecurringDto rent = await CreateMonthlyAsync("Kira", 1000m, 1, new DateOnly(2027, 1, 1));
        var update = await new UpdateFinanceRecurringCommandHandler(Db, CurrentUser, Generator()).Handle(new UpdateFinanceRecurringCommand
        {
            Id = rent.Id, CategoryId = await CategoryIdAsync("Diğer gelir"), Amount = 1m, IsFixedAmount = true,
            PaymentMethod = FinancePaymentMethod.Nakit, Frequency = FinanceRecurrenceFrequency.Aylik, MonthDay = 1, StartDate = Today,
        }, CancellationToken.None);
        Assert.True(update.IsFailure);
    }

    // ── Şube izolasyonu ─────────────────────────────────────────────────────────────────────────

    [Fact]
    public async Task OtherBranch_IsInvisible_AndCannotBeChanged()
    {
        await SeedBranchesAsync();
        FinanceRecurring foreign = await SeedOtherBranchRecurringAsync(isFixed: false);
        // Sayfa açılışındaki catch-up yalnız kendi şubesini üretir.
        Assert.Empty(await PendingAsync());
        Assert.Empty(await DbContext.FinanceRecurringOccurrences.ToListAsync());

        await Generator().GenerateAllAsync(CancellationToken.None);
        FinanceRecurringOccurrence foreignPending = await DbContext.FinanceRecurringOccurrences.SingleAsync();
        Assert.Empty(await PendingAsync());

        var list = await new GetFinanceRecurringsQueryHandler(Db, new AdminScope(Db, CurrentUser), Generator())
            .Handle(new GetFinanceRecurringsQuery(), CancellationToken.None);
        var update = await new UpdateFinanceRecurringCommandHandler(Db, CurrentUser, Generator()).Handle(new UpdateFinanceRecurringCommand
        {
            Id = foreign.Id, CategoryId = foreign.CategoryId, Amount = 1m, PaymentMethod = FinancePaymentMethod.Nakit,
            Frequency = FinanceRecurrenceFrequency.Aylik, MonthDay = 1, StartDate = Today,
        }, CancellationToken.None);
        var toggle = await new SetFinanceRecurringActiveCommandHandler(Db, CurrentUser, Generator())
            .Handle(new SetFinanceRecurringActiveCommand { Id = foreign.Id, IsActive = false }, CancellationToken.None);
        var delete = await new DeleteFinanceRecurringCommandHandler(Db, CurrentUser)
            .Handle(new DeleteFinanceRecurringCommand { Id = foreign.Id }, CancellationToken.None);
        var confirm = await new ConfirmFinancePendingCommandHandler(Db, CurrentUser).Handle(new ConfirmFinancePendingCommand
        {
            Id = foreignPending.Id, Amount = 1m, Date = Today, PaymentMethod = FinancePaymentMethod.Nakit,
        }, CancellationToken.None);
        var skip = await new SkipFinancePendingCommandHandler(Db, CurrentUser)
            .Handle(new SkipFinancePendingCommand { Id = foreignPending.Id }, CancellationToken.None);

        Assert.Empty(list.Value!);
        Assert.True(update.IsFailure);
        Assert.True(toggle.IsFailure);
        Assert.True(delete.IsFailure);
        Assert.True(confirm.IsFailure);
        Assert.True(skip.IsFailure);
        FinanceRecurring stored = await DbContext.FinanceRecurrings.AsNoTracking().SingleAsync(r => r.Id == foreign.Id);
        Assert.True(stored.IsActive);
        Assert.False(stored.IsDeleted);
        Assert.Equal(750m, stored.Amount);
        Assert.Equal(FinanceOccurrenceStatus.Bekliyor, (await DbContext.FinanceRecurringOccurrences.AsNoTracking().SingleAsync()).Status);
    }

    // ── Eşzamanlı üretim ────────────────────────────────────────────────────────────────────────

    // Postgres'teki (RecurringId, DueDate) benzersiz indeks çakışmasını taklit eder: oluşum eklenirken bir kez
    // DbUpdateException fırlatır (aynı vadeyi başka bir çalışma az önce yazdı).
    private sealed class ConflictOnceContext(DbContextOptions<RestaurantBillDbContext> options, ICurrentUserService user)
        : RestaurantBillDbContext(options, user)
    {
        public bool Armed { get; set; }

        public override Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
        {
            if (Armed && ChangeTracker.Entries<FinanceRecurringOccurrence>().Any(e => e.State == EntityState.Added))
            {
                Armed = false;
                throw new DbUpdateException("duplicate key value violates unique constraint \"IX_FinanceRecurringOccurrences_RecurringId_DueDate\"");
            }
            return base.SaveChangesAsync(cancellationToken);
        }
    }

    [Fact]
    public async Task UniqueConflict_IsSwallowed_AndNothingHalfWrittenIsSaved()
    {
        string dbName = Guid.NewGuid().ToString();
        DbContextOptions<RestaurantBillDbContext> options = new DbContextOptionsBuilder<RestaurantBillDbContext>().UseInMemoryDatabase(dbName).Options;
        await using var seed = new RestaurantBillDbContext(options, CurrentUser);
        Branch branch = Branch.Create("Merkez");
        typeof(BaseEntity).GetProperty(nameof(BaseEntity.Id))!.SetValue(branch, CurrentUser.BranchId);
        seed.Branches.Add(branch);
        FinanceCategory category = FinanceCategory.Create(CurrentUser.BranchId, FinanceEntryType.Gider, "Kira");
        seed.FinanceCategories.Add(category);
        seed.FinanceRecurrings.Add(FinanceRecurring.Create(CurrentUser.BranchId, category, 1000m, true, FinancePaymentMethod.Nakit, null,
            FinanceRecurrenceFrequency.Aylik, null, 1, null, new DateOnly(2026, 11, 1), null));
        await seed.SaveChangesAsync();

        await using var racing = new ConflictOnceContext(options, CurrentUser) { Armed = true };
        int first = await Generator(racing).GenerateAllAsync(CancellationToken.None);

        Assert.Equal(0, first);
        Assert.Empty(racing.ChangeTracker.Entries().Where(e => e.State != EntityState.Unchanged));
        await using (var check = new RestaurantBillDbContext(options, CurrentUser))
        {
            Assert.Empty(await check.FinanceEntries.ToListAsync());
            Assert.Empty(await check.FinanceRecurringOccurrences.ToListAsync());
        }

        // Sonraki çalışma kaldığı yerden tamamlar; çift yok.
        await using var next = new RestaurantBillDbContext(options, CurrentUser);
        Assert.Equal(2, await Generator(next).GenerateAllAsync(CancellationToken.None));
        Assert.Equal(0, await Generator(next).GenerateAllAsync(CancellationToken.None));
        Assert.Equal(2, await next.FinanceEntries.CountAsync());
    }
}

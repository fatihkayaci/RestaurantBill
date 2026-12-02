using RestaurantBill.Domain.Entities;
using RestaurantBill.Domain.Enums;
using RestaurantBill.Domain.Exceptions;

namespace RestaurantBill.Domain.Tests.Entities;

// Tekrarlayan gelir/gider: vade hesabı (aylık 31 → ayın son günü, yıllık 29 Şubat, haftalık), başlangıç/bitiş ve 12 ay
// sınırı, GeneratedThrough ile yalnız işlenmemiş vadeler, pasif tanım, tutar ve sıklık kuralları, oluşum durumu.
public class FinanceRecurringTests
{
    private static readonly Guid BranchId = Guid.NewGuid();

    private static FinanceCategory Category(FinanceEntryType type = FinanceEntryType.Gider, Guid? branchId = null)
    {
        FinanceCategory category = FinanceCategory.Create(branchId ?? BranchId, type, "Kira");
        typeof(BaseEntity).GetProperty(nameof(BaseEntity.Id))!.SetValue(category, Guid.NewGuid());
        return category;
    }

    private static FinanceRecurring Monthly(int day, DateOnly start, DateOnly? end = null, bool isFixed = true, decimal amount = 1000m)
        => FinanceRecurring.Create(BranchId, Category(), amount, isFixed, FinancePaymentMethod.Havale, "Kira",
            FinanceRecurrenceFrequency.Aylik, null, day, null, start, end);

    private static FinanceRecurring Yearly(int month, int day, DateOnly start)
        => FinanceRecurring.Create(BranchId, Category(), 1000m, true, FinancePaymentMethod.Havale, null,
            FinanceRecurrenceFrequency.Yillik, null, day, month, start, null);

    private static FinanceRecurring Weekly(DayOfWeek day, DateOnly start)
        => FinanceRecurring.Create(BranchId, Category(), 1000m, true, FinancePaymentMethod.Nakit, null,
            FinanceRecurrenceFrequency.Haftalik, day, null, null, start, null);

    private static FinanceRecurring WithId(FinanceRecurring r)
    {
        typeof(BaseEntity).GetProperty(nameof(BaseEntity.Id))!.SetValue(r, Guid.NewGuid());
        return r;
    }

    // ── Vade hesabı ─────────────────────────────────────────────────────────────────────────────

    [Fact]
    public void Monthly_Day31_FallsToLastDayOfShortMonths()
    {
        FinanceRecurring r = Monthly(31, new DateOnly(2026, 1, 1));

        List<DateOnly> dates = r.DueDatesBetween(new DateOnly(2026, 1, 1), new DateOnly(2026, 5, 31)).ToList();

        Assert.Equal([new(2026, 1, 31), new(2026, 2, 28), new(2026, 3, 31), new(2026, 4, 30), new(2026, 5, 31)], dates);
    }

    [Fact]
    public void Monthly_Day31_InLeapYearFebruary_Is29th()
    {
        FinanceRecurring r = Monthly(31, new DateOnly(2028, 1, 1));

        Assert.Contains(new DateOnly(2028, 2, 29), r.DueDatesBetween(new DateOnly(2028, 2, 1), new DateOnly(2028, 2, 29)));
    }

    [Fact]
    public void Monthly_Day5_OncePerMonth()
    {
        FinanceRecurring r = Monthly(5, new DateOnly(2026, 1, 1));

        Assert.Equal([new(2026, 3, 5), new(2026, 4, 5)], r.DueDatesBetween(new DateOnly(2026, 3, 1), new DateOnly(2026, 4, 30)));
    }

    [Fact]
    public void Yearly_Feb29_IsFeb28InNonLeapYears()
    {
        FinanceRecurring r = Yearly(2, 29, new DateOnly(2027, 1, 1));

        List<DateOnly> dates = r.DueDatesBetween(new DateOnly(2027, 1, 1), new DateOnly(2029, 12, 31)).ToList();

        Assert.Equal([new(2027, 2, 28), new(2028, 2, 29), new(2029, 2, 28)], dates);
    }

    [Fact]
    public void Yearly_March12_OncePerYear()
    {
        FinanceRecurring r = Yearly(3, 12, new DateOnly(2026, 1, 1));

        Assert.Equal([new(2026, 3, 12), new(2027, 3, 12)], r.DueDatesBetween(new DateOnly(2026, 1, 1), new DateOnly(2027, 12, 31)));
    }

    [Fact]
    public void Weekly_EveryMonday()
    {
        // 2 Aralık 2026 Çarşamba.
        FinanceRecurring r = Weekly(DayOfWeek.Monday, new DateOnly(2026, 12, 2));

        List<DateOnly> dates = r.DueDatesBetween(new DateOnly(2026, 12, 1), new DateOnly(2026, 12, 31)).ToList();

        Assert.Equal([new(2026, 12, 7), new(2026, 12, 14), new(2026, 12, 21), new(2026, 12, 28)], dates);
        Assert.All(dates, d => Assert.Equal(DayOfWeek.Monday, d.DayOfWeek));
    }

    [Fact]
    public void DueDates_RespectStartAndEndDate()
    {
        FinanceRecurring r = Monthly(10, new DateOnly(2026, 3, 15), end: new DateOnly(2026, 6, 9));

        // 10 Mart başlangıçtan önce, 10 Haziran bitişten sonra.
        Assert.Equal([new(2026, 4, 10), new(2026, 5, 10)], r.DueDatesBetween(new DateOnly(2026, 1, 1), new DateOnly(2026, 12, 31)));
    }

    // ── Üretilecek vadeler ──────────────────────────────────────────────────────────────────────

    [Fact]
    public void DueDatesToGenerate_IncludesToday_NotFuture()
    {
        FinanceRecurring r = Monthly(2, new DateOnly(2026, 10, 1));

        Assert.Equal([new(2026, 10, 2), new(2026, 11, 2), new(2026, 12, 2)], r.DueDatesToGenerate(new DateOnly(2026, 12, 2)));
        Assert.Equal([new(2026, 10, 2), new(2026, 11, 2)], r.DueDatesToGenerate(new DateOnly(2026, 12, 1)));
    }

    [Fact]
    public void DueDatesToGenerate_BackfillsAtMost12Months()
    {
        FinanceRecurring r = Monthly(1, new DateOnly(2020, 1, 1));

        IReadOnlyList<DateOnly> dates = r.DueDatesToGenerate(new DateOnly(2026, 12, 2));

        Assert.Equal(12, dates.Count);
        Assert.Equal(new DateOnly(2026, 1, 1), dates[0]);
        Assert.Equal(new DateOnly(2026, 12, 1), dates[^1]);
    }

    [Fact]
    public void DueDatesToGenerate_SkipsAlreadyGenerated()
    {
        FinanceRecurring r = Monthly(5, new DateOnly(2026, 1, 1));
        r.MarkGeneratedThrough(new DateOnly(2026, 11, 30));

        Assert.Equal([new DateOnly(2026, 12, 5)], r.DueDatesToGenerate(new DateOnly(2026, 12, 20)));
    }

    [Fact]
    public void DueDatesToGenerate_StopsAtEndDate()
    {
        FinanceRecurring r = Monthly(5, new DateOnly(2026, 9, 1), end: new DateOnly(2026, 10, 31));

        Assert.Equal([new(2026, 9, 5), new(2026, 10, 5)], r.DueDatesToGenerate(new DateOnly(2026, 12, 20)));
    }

    [Fact]
    public void Inactive_GeneratesNothing_AndReactivationDoesNotBackfill()
    {
        FinanceRecurring r = Monthly(5, new DateOnly(2026, 1, 1));
        r.MarkGeneratedThrough(new DateOnly(2026, 8, 31));

        r.SetActive(false, new DateOnly(2026, 9, 1));
        Assert.Empty(r.DueDatesToGenerate(new DateOnly(2026, 11, 20)));

        r.SetActive(true, new DateOnly(2026, 11, 20));
        Assert.Empty(r.DueDatesToGenerate(new DateOnly(2026, 11, 20)));
        Assert.Equal([new DateOnly(2026, 12, 5)], r.DueDatesToGenerate(new DateOnly(2026, 12, 5)));
    }

    [Fact]
    public void Deleted_GeneratesNothing()
    {
        FinanceRecurring r = Monthly(1, new DateOnly(2026, 1, 1));
        r.MarkAsDeleted();

        Assert.Empty(r.DueDatesToGenerate(new DateOnly(2026, 12, 2)));
        Assert.Null(r.NextDueDate(new DateOnly(2026, 12, 2)));
    }

    [Fact]
    public void NextDueDate_IsFirstUnprocessedDate()
    {
        FinanceRecurring r = Monthly(5, new DateOnly(2026, 1, 1));
        r.MarkGeneratedThrough(new DateOnly(2026, 12, 5));

        Assert.Equal(new DateOnly(2027, 1, 5), r.NextDueDate(new DateOnly(2026, 12, 5)));
        Assert.Null(Monthly(5, new DateOnly(2026, 1, 1), end: new DateOnly(2026, 12, 4)).NextDueDate(new DateOnly(2026, 12, 5)));
    }

    // ── Kurallar ────────────────────────────────────────────────────────────────────────────────

    [Theory]
    [InlineData(0)]
    [InlineData(-5)]
    [InlineData(100_000_000.01)]
    [InlineData(10.555)]
    public void Create_RejectsInvalidAmount(decimal amount)
    {
        Assert.Throws<DomainException>(() => Monthly(1, new DateOnly(2026, 1, 1), amount: amount));
    }

    [Fact]
    public void Create_TakesTypeFromCategory_AndRejectsOtherBranchCategory()
    {
        FinanceRecurring income = FinanceRecurring.Create(BranchId, Category(FinanceEntryType.Gelir), 500m, false, FinancePaymentMethod.Kart,
            null, FinanceRecurrenceFrequency.Aylik, null, 1, null, new DateOnly(2026, 1, 1), null);
        Assert.Equal(FinanceEntryType.Gelir, income.Type);

        Assert.Throws<DomainException>(() => FinanceRecurring.Create(BranchId, Category(branchId: Guid.NewGuid()), 500m, true,
            FinancePaymentMethod.Kart, null, FinanceRecurrenceFrequency.Aylik, null, 1, null, new DateOnly(2026, 1, 1), null));
    }

    [Fact]
    public void Create_RejectsEndBeforeStart()
    {
        Assert.Throws<DomainException>(() => Monthly(1, new DateOnly(2026, 5, 1), end: new DateOnly(2026, 4, 30)));
    }

    [Fact]
    public void Create_RequiresDayForFrequency()
    {
        DateOnly start = new(2026, 1, 1);
        Assert.Throws<DomainException>(() => FinanceRecurring.Create(BranchId, Category(), 1m, true, FinancePaymentMethod.Nakit, null,
            FinanceRecurrenceFrequency.Haftalik, null, null, null, start, null));
        Assert.Throws<DomainException>(() => FinanceRecurring.Create(BranchId, Category(), 1m, true, FinancePaymentMethod.Nakit, null,
            FinanceRecurrenceFrequency.Aylik, null, 32, null, start, null));
        // 30 Şubat ve 31 Nisan yok; 29 Şubat var.
        Assert.Throws<DomainException>(() => Yearly(2, 30, start));
        Assert.Throws<DomainException>(() => Yearly(4, 31, start));
        Assert.Equal(29, Yearly(2, 29, start).MonthDay);
    }

    [Fact]
    public void Update_CannotChangeType()
    {
        FinanceRecurring r = Monthly(1, new DateOnly(2026, 1, 1));

        Assert.Throws<DomainException>(() => r.Update(Category(FinanceEntryType.Gelir), 1m, true, FinancePaymentMethod.Nakit, null,
            FinanceRecurrenceFrequency.Aylik, null, 1, null, new DateOnly(2026, 1, 1), null));
    }

    // ── Oluşum ──────────────────────────────────────────────────────────────────────────────────

    [Fact]
    public void Occurrence_PendingCanBeConfirmedOrSkippedOnce()
    {
        FinanceRecurring r = WithId(Monthly(5, new DateOnly(2026, 1, 1), isFixed: false, amount: 3200m));
        FinanceRecurringOccurrence pending = FinanceRecurringOccurrence.CreatePending(r, new DateOnly(2026, 12, 5));
        Assert.Equal(FinanceOccurrenceStatus.Bekliyor, pending.Status);
        Assert.Equal(3200m, pending.EstimatedAmount);

        FinanceEntry entry = FinanceEntry.CreateFromRecurring(r, r.Category, 3350.40m, new DateOnly(2026, 12, 7), FinancePaymentMethod.Havale, r.Description);
        pending.Confirm(entry);

        Assert.Equal(FinanceOccurrenceStatus.Yazildi, pending.Status);
        Assert.Equal(r.Id, entry.RecurringId);
        Assert.Throws<DomainException>(() => pending.Skip());

        FinanceRecurringOccurrence other = FinanceRecurringOccurrence.CreatePending(r, new DateOnly(2027, 1, 5));
        other.Skip();
        Assert.Equal(FinanceOccurrenceStatus.Atlandi, other.Status);
        Assert.Throws<DomainException>(() => other.Confirm(entry));
    }
}

using RestaurantBill.Domain.Entities;
using RestaurantBill.Domain.Enums;
using RestaurantBill.Domain.Exceptions;

namespace RestaurantBill.Domain.Tests.Entities;

// Gelir & Gider: kayıt tutarı > 0, en fazla 2 ondalık; tür kategoriden gelir; kategori aynı şubeden ve canlı olmalı;
// uzunluk kuralları.
public class FinanceEntryTests
{
    private static readonly Guid BranchId = Guid.NewGuid();
    private static readonly DateOnly Day = new(2026, 12, 1);

    private static FinanceCategory Category(FinanceEntryType type = FinanceEntryType.Gider, Guid? branchId = null)
    {
        FinanceCategory category = FinanceCategory.Create(branchId ?? BranchId, type, "Kira");
        typeof(BaseEntity).GetProperty(nameof(BaseEntity.Id))!.SetValue(category, Guid.NewGuid());
        return category;
    }

    [Fact]
    public void Create_TakesTypeFromCategory_AndTrimsDescription()
    {
        FinanceCategory income = Category(FinanceEntryType.Gelir);

        FinanceEntry entry = FinanceEntry.Create(BranchId, income, 1250.50m, Day, FinancePaymentMethod.Havale, "  Etkinlik  ");

        Assert.Equal(FinanceEntryType.Gelir, entry.Type);
        Assert.Equal(income.Id, entry.CategoryId);
        Assert.Equal(1250.50m, entry.Amount);
        Assert.Equal(Day, entry.Date);
        Assert.Equal(FinancePaymentMethod.Havale, entry.PaymentMethod);
        Assert.Equal("Etkinlik", entry.Description);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    [InlineData(-0.01)]
    public void Create_AmountMustBePositive(decimal amount)
    {
        Assert.Throws<DomainException>(() => FinanceEntry.Create(BranchId, Category(), amount, Day, FinancePaymentMethod.Nakit, null));
    }

    [Fact]
    public void Create_RejectsMoreThanTwoDecimals_AndAbsurdAmounts()
    {
        Assert.Throws<DomainException>(() => FinanceEntry.Create(BranchId, Category(), 10.005m, Day, FinancePaymentMethod.Nakit, null));
        Assert.Throws<DomainException>(() => FinanceEntry.Create(BranchId, Category(), FinanceEntry.MaxAmount + 1, Day, FinancePaymentMethod.Nakit, null));
        FinanceEntry.Create(BranchId, Category(), FinanceEntry.MaxAmount, Day, FinancePaymentMethod.Nakit, null);
    }

    [Fact]
    public void Create_DescriptionLengthLimit()
    {
        FinanceEntry.Create(BranchId, Category(), 1m, Day, FinancePaymentMethod.Nakit, new string('a', FinanceEntry.DescriptionMaxLength));
        Assert.Throws<DomainException>(() =>
            FinanceEntry.Create(BranchId, Category(), 1m, Day, FinancePaymentMethod.Nakit, new string('a', FinanceEntry.DescriptionMaxLength + 1)));
    }

    [Fact]
    public void Create_RequiresDateAndKnownMethod()
    {
        Assert.Throws<DomainException>(() => FinanceEntry.Create(BranchId, Category(), 1m, default, FinancePaymentMethod.Nakit, null));
        Assert.Throws<DomainException>(() => FinanceEntry.Create(BranchId, Category(), 1m, Day, (FinancePaymentMethod)99, null));
    }

    [Fact]
    public void Create_CategoryFromAnotherBranchOrDeleted_Throws()
    {
        Assert.Throws<DomainException>(() => FinanceEntry.Create(BranchId, Category(branchId: Guid.NewGuid()), 1m, Day, FinancePaymentMethod.Nakit, null));

        FinanceCategory deleted = Category();
        deleted.MarkAsDeleted();
        Assert.Throws<DomainException>(() => FinanceEntry.Create(BranchId, deleted, 1m, Day, FinancePaymentMethod.Nakit, null));
    }

    [Fact]
    public void Update_ChangesValues_AndValidatesAgain()
    {
        FinanceEntry entry = FinanceEntry.Create(BranchId, Category(), 100m, Day, FinancePaymentMethod.Nakit, "Ocak kirası");
        FinanceCategory other = Category();

        entry.Update(other, 150m, Day.AddDays(1), FinancePaymentMethod.Kart, "");

        Assert.Equal(other.Id, entry.CategoryId);
        Assert.Equal(150m, entry.Amount);
        Assert.Equal(Day.AddDays(1), entry.Date);
        Assert.Equal(FinancePaymentMethod.Kart, entry.PaymentMethod);
        Assert.Equal(string.Empty, entry.Description);
        Assert.Throws<DomainException>(() => entry.Update(other, 0m, Day, FinancePaymentMethod.Kart, null));
    }

    // ── Kategori ───────────────────────────────────────────────────────────────────────────────

    [Fact]
    public void Category_NameRequired_AndLimited()
    {
        Assert.Throws<DomainException>(() => FinanceCategory.Create(BranchId, FinanceEntryType.Gider, "  "));
        Assert.Throws<DomainException>(() => FinanceCategory.Create(BranchId, FinanceEntryType.Gider, new string('a', FinanceCategory.NameMaxLength + 1)));
        Assert.Equal("Kira", FinanceCategory.Create(BranchId, FinanceEntryType.Gider, "  Kira ").Name);
    }

    [Fact]
    public void Category_RequiresBranchAndKnownType()
    {
        Assert.Throws<DomainException>(() => FinanceCategory.Create(Guid.Empty, FinanceEntryType.Gider, "Kira"));
        Assert.Throws<DomainException>(() => FinanceCategory.Create(BranchId, (FinanceEntryType)9, "Kira"));
    }

    [Fact]
    public void Category_Rename_KeepsType()
    {
        FinanceCategory category = FinanceCategory.Create(BranchId, FinanceEntryType.Gelir, "Etkinlik");
        category.Rename("Kira geliri");
        Assert.Equal("Kira geliri", category.Name);
        Assert.Equal(FinanceEntryType.Gelir, category.Type);
        Assert.Throws<DomainException>(() => category.Rename(""));
    }

    [Fact]
    public void Defaults_HaveExpenseAndIncomeCategories()
    {
        Assert.Contains(FinanceCategory.DefaultNames, d => d is { Type: FinanceEntryType.Gider, Name: "Kira" });
        Assert.Contains(FinanceCategory.DefaultNames, d => d is { Type: FinanceEntryType.Gelir, Name: "Diğer gelir" });
        Assert.Equal(FinanceCategory.DefaultNames.Count, FinanceCategory.DefaultNames.Select(d => (d.Type, d.Name)).Distinct().Count());
    }
}

using RestaurantBill.Domain.Enums;

namespace RestaurantBill.Application.DTOs.Finance;

// Admin "Gelir & Gider": kategorili gider/gelir kayıtları ve dönem raporu. Satış geliri elle girilmez, ödemelerden
// hesaplanır (Satış raporuyla aynı kaynak).

public class FinanceCategoryDto
{
    public Guid Id { get; set; }
    public FinanceEntryType Type { get; set; }
    public string Name { get; set; } = string.Empty;
    /// <summary>Bu kategoriye bağlı (silinmemiş) kayıt sayısı; silme onayında gösterilir.</summary>
    public int EntryCount { get; set; }
}

public class FinanceEntryDto
{
    public Guid Id { get; set; }
    public Guid BranchId { get; set; }
    /// <summary>Sahibin "Tümü" listesinde her kaydın yanında gösterilir.</summary>
    public string BranchName { get; set; } = string.Empty;
    public FinanceEntryType Type { get; set; }
    public Guid CategoryId { get; set; }
    public string CategoryName { get; set; } = string.Empty;
    /// <summary>Kategori sonradan silindiyse true; kayıt eski adıyla görünür.</summary>
    public bool CategoryDeleted { get; set; }
    public decimal Amount { get; set; }
    /// <summary>"yyyy-MM-dd": işlemin tarihi.</summary>
    public DateOnly Date { get; set; }
    public FinancePaymentMethod PaymentMethod { get; set; }
    public string Description { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; }
    /// <summary>Kaydı giren kullanıcının adı; bulunamazsa boş.</summary>
    public string CreatedByName { get; set; } = string.Empty;
    /// <summary>Tekrarlayan bir kalemden yazıldıysa o kalem (listede "Tekrarlayan" rozeti).</summary>
    public Guid? RecurringId { get; set; }
}

public class FinanceReportDto
{
    public DateOnly From { get; set; }
    public DateOnly To { get; set; }
    /// <summary>Dönemdeki ödemelerin toplamı (Satış raporundaki ciro ile aynı).</summary>
    public decimal SalesRevenue { get; set; }
    /// <summary>Elle girilen gelir kayıtları.</summary>
    public decimal OtherIncome { get; set; }
    public decimal TotalIncome { get; set; }
    public decimal TotalExpense { get; set; }
    /// <summary>Toplam gelir − toplam gider.</summary>
    public decimal Net { get; set; }
    public int ExpenseCount { get; set; }
    public int IncomeCount { get; set; }
    /// <summary>Gider dağılımı, büyükten küçüğe.</summary>
    public List<FinanceCategoryTotalDto> ExpenseByCategory { get; set; } = [];
    /// <summary>Diğer gelir dağılımı, büyükten küçüğe.</summary>
    public List<FinanceCategoryTotalDto> IncomeByCategory { get; set; } = [];
    /// <summary>Giderin ödeme şekline göre dağılımı, büyükten küçüğe.</summary>
    public List<FinanceMethodTotalDto> ExpenseByPaymentMethod { get; set; } = [];
}

public class FinanceCategoryTotalDto
{
    public string CategoryName { get; set; } = string.Empty;
    public decimal Amount { get; set; }
    public int Count { get; set; }
    /// <summary>Kendi türünün (gider ya da gelir) toplamı içindeki payı, bir ondalık.</summary>
    public decimal Percent { get; set; }
}

public class FinanceMethodTotalDto
{
    public FinancePaymentMethod Method { get; set; }
    public decimal Amount { get; set; }
    public int Count { get; set; }
    public decimal Percent { get; set; }
}

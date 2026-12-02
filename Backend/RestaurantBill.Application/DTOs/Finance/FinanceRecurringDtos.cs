using RestaurantBill.Domain.Enums;

namespace RestaurantBill.Application.DTOs.Finance;

// Gelir & Gider "tekrarlayan kalemler": kira, maaş gibi sabit tutarlılar vadesinde otomatik kayda yazılır; elektrik, su
// gibi değişkenler "bekleyen" olur ve yönetici tutarı onaylayınca kayda dönüşür.

public class FinanceRecurringDto
{
    public Guid Id { get; set; }
    public Guid BranchId { get; set; }
    public string BranchName { get; set; } = string.Empty;
    public FinanceEntryType Type { get; set; }
    public Guid CategoryId { get; set; }
    public string CategoryName { get; set; } = string.Empty;
    /// <summary>Kategori silindiyse üretim durur; tanım düzenlenip yeni kategori seçilmeli.</summary>
    public bool CategoryDeleted { get; set; }
    /// <summary>Sabitte yazılacak tutar; değişkende tahmini tutar.</summary>
    public decimal Amount { get; set; }
    public bool IsFixedAmount { get; set; }
    public FinancePaymentMethod PaymentMethod { get; set; }
    public string Description { get; set; } = string.Empty;
    public FinanceRecurrenceFrequency Frequency { get; set; }
    /// <summary>Haftalık: 0 = Pazar … 6 = Cumartesi (.NET DayOfWeek).</summary>
    public DayOfWeek? WeekDay { get; set; }
    public int? MonthDay { get; set; }
    public int? Month { get; set; }
    public DateOnly StartDate { get; set; }
    public DateOnly? EndDate { get; set; }
    public bool IsActive { get; set; }
    /// <summary>Henüz işlenmemiş ilk vade; pasif ya da bitmişse boş.</summary>
    public DateOnly? NextDueDate { get; set; }
    /// <summary>Onay bekleyen vade sayısı.</summary>
    public int PendingCount { get; set; }
}

public class FinancePendingDto
{
    /// <summary>Vade (oluşum) kimliği: onay/atla bu id ile.</summary>
    public Guid Id { get; set; }
    public Guid RecurringId { get; set; }
    public Guid BranchId { get; set; }
    public string BranchName { get; set; } = string.Empty;
    public FinanceEntryType Type { get; set; }
    public Guid CategoryId { get; set; }
    public string CategoryName { get; set; } = string.Empty;
    /// <summary>Tanımın kategorisi silindiyse onayda yeni kategori seçilmeli.</summary>
    public bool CategoryDeleted { get; set; }
    public string Description { get; set; } = string.Empty;
    public DateOnly DueDate { get; set; }
    public decimal EstimatedAmount { get; set; }
    public FinancePaymentMethod PaymentMethod { get; set; }
}

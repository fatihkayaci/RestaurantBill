using RestaurantBill.Domain.Entities;

namespace RestaurantBill.Application.Features.Reports;

// Satış gelirinin tek kaynağı: şubenin kasalarına [fromUtc, toUtc) aralığında kaydedilen ödemeler (TotalAmount;
// indirim/ikram zaten düşülmüş tutar). Satış raporu ve Gelir & Gider raporu aynı süzgeci kullanır, iki rapor aynı
// dönem için aynı satış toplamını verir. Aralık, şubenin iş günü ayarıyla IBusinessDayResolver.ToUtcRange'den gelir.
public static class ReportPayments
{
    public static IQueryable<Payment> InBranchRange(this IQueryable<Payment> payments, Guid branchId, DateTime fromUtc, DateTime toUtc)
        => payments.Where(p => p.CashRegister.BranchId == branchId && p.CreatedAt >= fromUtc && p.CreatedAt < toUtc);
}

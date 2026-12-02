using RestaurantBill.Domain.Enums;
using RestaurantBill.Domain.Exceptions;

namespace RestaurantBill.Domain.Entities
{
    // Tekrarlayan tanımın tek bir vadesi. (RecurringId, DueDate) veritabanında benzersizdir: aynı vade, eşzamanlı iki
    // üretimde bile, iki kez üretilmez. Sabit tutarlıda Yazildi (FinanceEntryId dolu); değişkende Bekliyor → onayla
    // Yazildi ya da atla ile Atlandi. Bekleyen vade rapora girmez (henüz kayıt yoktur).
    public class FinanceRecurringOccurrence : BaseEntity
    {
        public Guid RecurringId { get; private set; }
        public FinanceRecurring Recurring { get; private set; } = default!;
        /// <summary>Şube kapsamı sorguları için tanımın şubesi.</summary>
        public Guid BranchId { get; private set; }
        public DateOnly DueDate { get; private set; }
        public FinanceOccurrenceStatus Status { get; private set; }
        /// <summary>Üretildiği andaki tanım tutarı (değişkende tahmini; onayda varsayılan).</summary>
        public decimal EstimatedAmount { get; private set; }
        /// <summary>Yazıldıysa oluşan kayıt.</summary>
        public Guid? FinanceEntryId { get; private set; }
        public FinanceEntry? FinanceEntry { get; private set; }
        /// <summary>Onaylandığı ya da atlandığı an (sabit tutarlıda üretim anı).</summary>
        public DateTime? ResolvedAt { get; private set; }

        protected FinanceRecurringOccurrence() { }

        public static FinanceRecurringOccurrence CreateWritten(FinanceRecurring recurring, DateOnly dueDate, FinanceEntry entry)
        {
            if (entry is null || entry.BranchId != recurring.BranchId)
                throw new DomainException("Kayıt bulunamadı.");
            FinanceRecurringOccurrence occurrence = New(recurring, dueDate);
            occurrence.Status = FinanceOccurrenceStatus.Yazildi;
            occurrence.FinanceEntryId = entry.Id;
            occurrence.FinanceEntry = entry;
            occurrence.ResolvedAt = DateTime.UtcNow;
            return occurrence;
        }

        public static FinanceRecurringOccurrence CreatePending(FinanceRecurring recurring, DateOnly dueDate)
        {
            FinanceRecurringOccurrence occurrence = New(recurring, dueDate);
            occurrence.Status = FinanceOccurrenceStatus.Bekliyor;
            return occurrence;
        }

        /// <summary>Bekleyen vade, yöneticinin onayladığı tutarla kayda dönüştü.</summary>
        public void Confirm(FinanceEntry entry)
        {
            EnsurePending();
            if (entry is null || entry.BranchId != BranchId)
                throw new DomainException("Kayıt bulunamadı.");
            Status = FinanceOccurrenceStatus.Yazildi;
            FinanceEntryId = entry.Id;
            FinanceEntry = entry;
            ResolvedAt = DateTime.UtcNow;
        }

        /// <summary>"Bu dönem yok": kayıt yazılmaz, vade bir daha üretilmez.</summary>
        public void Skip()
        {
            EnsurePending();
            Status = FinanceOccurrenceStatus.Atlandi;
            ResolvedAt = DateTime.UtcNow;
        }

        private void EnsurePending()
        {
            if (Status != FinanceOccurrenceStatus.Bekliyor)
                throw new DomainException("Bu vade zaten işlenmiş.");
        }

        private static FinanceRecurringOccurrence New(FinanceRecurring recurring, DateOnly dueDate)
        {
            if (recurring is null)
                throw new DomainException("Tekrarlayan kalem bulunamadı.");
            if (dueDate == default)
                throw new DomainException("Geçersiz vade.");
            return new FinanceRecurringOccurrence
            {
                RecurringId = recurring.Id,
                Recurring = recurring,
                BranchId = recurring.BranchId,
                DueDate = dueDate,
                EstimatedAmount = recurring.Amount,
            };
        }
    }
}

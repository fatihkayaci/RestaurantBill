using RestaurantBill.Domain.Enums;
using RestaurantBill.Domain.Exceptions;

namespace RestaurantBill.Domain.Entities
{
    // Gelir & Gider kaydı: kira, maaş, fatura gibi giderler ve satış dışı gelirler. Kasaya hareket yazmaz; yalnız
    // kayıt + rapor. Türü kategorisinden gelir (gider kategorisine gelir yazılamaz). Kaydı giren: BaseEntity.CreatedUser.
    public class FinanceEntry : BaseEntity
    {
        public const int DescriptionMaxLength = 500;
        /// <summary>Tek kayıtta makul üst sınır (yanlışlıkla fazladan sıfır yazılmasına karşı).</summary>
        public const decimal MaxAmount = 100_000_000m;

        public Guid BranchId { get; private set; }
        public FinanceEntryType Type { get; private set; }
        public Guid CategoryId { get; private set; }
        public FinanceCategory Category { get; private set; } = default!;
        public decimal Amount { get; private set; }
        /// <summary>İşlemin tarihi (şubenin yerel günü); kaydın girildiği an CreatedAt'tir.</summary>
        public DateOnly Date { get; private set; }
        public FinancePaymentMethod PaymentMethod { get; private set; }
        public string Description { get; private set; } = string.Empty;
        /// <summary>Tekrarlayan bir tanımdan yazıldıysa o tanım (listede "Tekrarlayan" rozeti). Kayıt sonradan normal kayıt
        /// gibi düzenlenip silinebilir; bağ değişmez.</summary>
        public Guid? RecurringId { get; private set; }

        protected FinanceEntry() { }

        public static FinanceEntry Create(Guid branchId, FinanceCategory category, decimal amount, DateOnly date,
            FinancePaymentMethod paymentMethod, string? description)
        {
            if (branchId == Guid.Empty)
                throw new DomainException("Geçersiz şube.");

            var entry = new FinanceEntry { BranchId = branchId };
            entry.Apply(category, amount, date, paymentMethod, description);
            return entry;
        }

        /// <summary>Tekrarlayan tanımın bir vadesinden yazılan kayıt (otomatik ya da bekleyenin onayıyla).</summary>
        public static FinanceEntry CreateFromRecurring(FinanceRecurring recurring, FinanceCategory category, decimal amount, DateOnly date,
            FinancePaymentMethod paymentMethod, string? description)
        {
            if (recurring is null || recurring.Id == Guid.Empty)
                throw new DomainException("Tekrarlayan kalem bulunamadı.");
            if (category is not null && category.Type != recurring.Type)
                throw new DomainException("Kategori, tekrarlayan kalemin türüyle uyumlu değil.");

            FinanceEntry entry = Create(recurring.BranchId, category!, amount, date, paymentMethod, description);
            entry.RecurringId = recurring.Id;
            return entry;
        }

        public void Update(FinanceCategory category, decimal amount, DateOnly date, FinancePaymentMethod paymentMethod, string? description)
            => Apply(category, amount, date, paymentMethod, description);

        private void Apply(FinanceCategory category, decimal amount, DateOnly date, FinancePaymentMethod paymentMethod, string? description)
        {
            if (category is null || category.IsDeleted || category.BranchId != BranchId)
                throw new DomainException("Kategori bulunamadı.");
            if (amount <= 0)
                throw new DomainException("Tutar sıfırdan büyük olmalı.");
            if (amount > MaxAmount)
                throw new DomainException("Tutar çok büyük.");
            if (decimal.Round(amount, 2) != amount)
                throw new DomainException("Tutar en fazla 2 ondalık basamak olabilir.");
            if (date == default)
                throw new DomainException("Tarihi girin.");
            if (!Enum.IsDefined(paymentMethod))
                throw new DomainException("Ödeme şeklini seçin.");

            string trimmed = description?.Trim() ?? string.Empty;
            if (trimmed.Length > DescriptionMaxLength)
                throw new DomainException($"Açıklama en fazla {DescriptionMaxLength} karakter olabilir.");

            Type = category.Type;
            CategoryId = category.Id;
            Category = category;
            Amount = amount;
            Date = date;
            PaymentMethod = paymentMethod;
            Description = trimmed;
        }
    }
}

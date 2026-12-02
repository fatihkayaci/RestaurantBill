using RestaurantBill.Domain.Enums;
using RestaurantBill.Domain.Exceptions;

namespace RestaurantBill.Domain.Entities
{
    // Tekrarlayan gelir/gider tanımı (kira, maaş, elektrik…). Her vade için bir FinanceRecurringOccurrence üretilir:
    // tutarı sabitse (IsFixedAmount) vade gelince FinanceEntry otomatik yazılır; değilse vade "bekleyen" olur ve yönetici
    // tutarı onaylayınca kayda dönüşür (Amount o zaman tahmini tutardır).
    //
    // GeneratedThrough: üretimin işlendiği son gün. Vadeler bu günden sonrası için hesaplanır; böylece tanım düzenlenince
    // (sıklık, gün, başlangıç) yalnız gelecek vadeler etkilenir, geçmiş vadeler yeni kurala göre yeniden üretilmez.
    // Pasifken geçen vadeler de sonradan üretilmez (yeniden açılınca GeneratedThrough dünden başlar).
    public class FinanceRecurring : BaseEntity
    {
        /// <summary>Başlangıç tarihi geçmişteyse en fazla bu kadar ay geriye vade üretilir.</summary>
        public const int MaxBackfillMonths = 12;

        public Guid BranchId { get; private set; }
        public FinanceEntryType Type { get; private set; }
        public Guid CategoryId { get; private set; }
        public FinanceCategory Category { get; private set; } = default!;
        /// <summary>Sabit tutarlı tanımda yazılacak tutar; değişkende tahmini tutar (onay ekranına varsayılan gelir).</summary>
        public decimal Amount { get; private set; }
        public bool IsFixedAmount { get; private set; }
        public FinancePaymentMethod PaymentMethod { get; private set; }
        public string Description { get; private set; } = string.Empty;

        public FinanceRecurrenceFrequency Frequency { get; private set; }
        /// <summary>Haftalık: haftanın günü.</summary>
        public DayOfWeek? WeekDay { get; private set; }
        /// <summary>Aylık ve yıllık: ayın günü (1–31).</summary>
        public int? MonthDay { get; private set; }
        /// <summary>Yıllık: ay (1–12).</summary>
        public int? Month { get; private set; }

        public DateOnly StartDate { get; private set; }
        public DateOnly? EndDate { get; private set; }
        public bool IsActive { get; private set; } = true;
        /// <summary>Vadelerin üretildiği son gün (şubenin iş günü); hiç üretilmediyse boş.</summary>
        public DateOnly? GeneratedThrough { get; private set; }

        protected FinanceRecurring() { }

        public static FinanceRecurring Create(Guid branchId, FinanceCategory category, decimal amount, bool isFixedAmount,
            FinancePaymentMethod paymentMethod, string? description, FinanceRecurrenceFrequency frequency,
            DayOfWeek? weekDay, int? monthDay, int? month, DateOnly startDate, DateOnly? endDate)
        {
            if (branchId == Guid.Empty)
                throw new DomainException("Geçersiz şube.");

            var recurring = new FinanceRecurring { BranchId = branchId };
            recurring.Apply(category, amount, isFixedAmount, paymentMethod, description, frequency, weekDay, monthDay, month, startDate, endDate);
            return recurring;
        }

        /// <summary>Tür (gider/gelir) değişmez: kategori aynı türden olmalı.</summary>
        public void Update(FinanceCategory category, decimal amount, bool isFixedAmount, FinancePaymentMethod paymentMethod,
            string? description, FinanceRecurrenceFrequency frequency, DayOfWeek? weekDay, int? monthDay, int? month,
            DateOnly startDate, DateOnly? endDate)
        {
            if (category is not null && category.Type != Type)
                throw new DomainException("Tanımın türü değiştirilemez; gider bir gider kategorisinde, gelir bir gelir kategorisinde kalır.");
            Apply(category!, amount, isFixedAmount, paymentMethod, description, frequency, weekDay, monthDay, month, startDate, endDate);
        }

        /// <summary>
        /// Pasife alınınca üretim durur. Yeniden aktif olunca pasifken geçen vadeler üretilmez: üretim bugünden başlar.
        /// </summary>
        public void SetActive(bool active, DateOnly today)
        {
            if (active == IsActive)
                return;
            IsActive = active;
            if (active)
            {
                DateOnly yesterday = today.AddDays(-1);
                if (GeneratedThrough is null || GeneratedThrough < yesterday)
                    GeneratedThrough = yesterday;
            }
        }

        /// <summary>
        /// Bugüne kadar vadesi gelmiş ve henüz işlenmemiş vadeler: GeneratedThrough'dan sonrası, başlangıçtan önce değil,
        /// en fazla MaxBackfillMonths ay geriye, bitiş tarihinden sonra değil. Pasif ya da silinmiş tanımda boş.
        /// </summary>
        public IReadOnlyList<DateOnly> DueDatesToGenerate(DateOnly today)
        {
            if (!IsActive || IsDeleted)
                return [];

            DateOnly from = StartDate;
            DateOnly backfillLimit = today.AddMonths(-MaxBackfillMonths).AddDays(1);
            if (from < backfillLimit)
                from = backfillLimit;
            if (GeneratedThrough is DateOnly done && from <= done)
                from = done.AddDays(1);

            DateOnly to = EndDate is DateOnly end && end < today ? end : today;
            return DueDatesBetween(from, to).ToList();
        }

        /// <summary>Üretim bugüne kadar işlendi (geri gitmez).</summary>
        public void MarkGeneratedThrough(DateOnly day)
        {
            if (GeneratedThrough is null || GeneratedThrough < day)
                GeneratedThrough = day;
        }

        /// <summary>
        /// Listede gösterilen sonraki vade: henüz işlenmemiş ilk vade (bugünden önce değil). Bitiş geçtiyse ya da pasifse boş.
        /// </summary>
        public DateOnly? NextDueDate(DateOnly today)
        {
            if (!IsActive || IsDeleted)
                return null;

            DateOnly from = today;
            if (GeneratedThrough is DateOnly done && from <= done)
                from = done.AddDays(1);
            if (from < StartDate)
                from = StartDate;

            // Yıllık sıklıkta en geç ~1 yıl sonra bir vade vardır.
            DateOnly limit = from.AddYears(1).AddDays(7);
            if (EndDate is DateOnly end && end < limit)
                limit = end;
            return DueDatesBetween(from, limit).Select(d => (DateOnly?)d).FirstOrDefault();
        }

        /// <summary>Kuralın [from, to] aralığındaki vadeleri (ikisi de dahil), başlangıç ve bitiş tarihiyle sınırlı.</summary>
        public IEnumerable<DateOnly> DueDatesBetween(DateOnly from, DateOnly to)
        {
            if (from < StartDate)
                from = StartDate;
            if (EndDate is DateOnly end && to > end)
                to = end;
            if (from > to)
                yield break;

            switch (Frequency)
            {
                case FinanceRecurrenceFrequency.Haftalik:
                {
                    int shift = ((int)WeekDay!.Value - (int)from.DayOfWeek + 7) % 7;
                    for (DateOnly d = from.AddDays(shift); d <= to; d = d.AddDays(7))
                        yield return d;
                    break;
                }
                case FinanceRecurrenceFrequency.Aylik:
                {
                    for (var m = new DateOnly(from.Year, from.Month, 1); m <= to; m = m.AddMonths(1))
                    {
                        DateOnly d = Clamp(m.Year, m.Month, MonthDay!.Value);
                        if (d >= from && d <= to)
                            yield return d;
                    }
                    break;
                }
                case FinanceRecurrenceFrequency.Yillik:
                {
                    for (int year = from.Year; year <= to.Year; year++)
                    {
                        DateOnly d = Clamp(year, Month!.Value, MonthDay!.Value);
                        if (d >= from && d <= to)
                            yield return d;
                    }
                    break;
                }
            }
        }

        /// <summary>Ay o günü içermiyorsa ayın son günü (31 → 30 ya da Şubat 28/29; 29 Şubat → artık olmayan yılda 28).</summary>
        private static DateOnly Clamp(int year, int month, int day)
            => new(year, month, Math.Min(day, DateTime.DaysInMonth(year, month)));

        private void Apply(FinanceCategory category, decimal amount, bool isFixedAmount, FinancePaymentMethod paymentMethod,
            string? description, FinanceRecurrenceFrequency frequency, DayOfWeek? weekDay, int? monthDay, int? month,
            DateOnly startDate, DateOnly? endDate)
        {
            if (category is null || category.IsDeleted || category.BranchId != BranchId)
                throw new DomainException("Kategori bulunamadı.");
            if (amount <= 0)
                throw new DomainException("Tutar sıfırdan büyük olmalı.");
            if (amount > FinanceEntry.MaxAmount)
                throw new DomainException("Tutar çok büyük.");
            if (decimal.Round(amount, 2) != amount)
                throw new DomainException("Tutar en fazla 2 ondalık basamak olabilir.");
            if (!Enum.IsDefined(paymentMethod))
                throw new DomainException("Ödeme şeklini seçin.");
            if (startDate == default)
                throw new DomainException("Başlangıç tarihini girin.");
            if (endDate is DateOnly end && end < startDate)
                throw new DomainException("Bitiş tarihi başlangıçtan önce olamaz.");

            string trimmed = description?.Trim() ?? string.Empty;
            if (trimmed.Length > FinanceEntry.DescriptionMaxLength)
                throw new DomainException($"Açıklama en fazla {FinanceEntry.DescriptionMaxLength} karakter olabilir.");

            switch (frequency)
            {
                case FinanceRecurrenceFrequency.Haftalik:
                    if (weekDay is null || !Enum.IsDefined(weekDay.Value))
                        throw new DomainException("Haftanın gününü seçin.");
                    monthDay = null;
                    month = null;
                    break;
                case FinanceRecurrenceFrequency.Aylik:
                    if (monthDay is null or < 1 or > 31)
                        throw new DomainException("Ayın gününü seçin (1–31).");
                    weekDay = null;
                    month = null;
                    break;
                case FinanceRecurrenceFrequency.Yillik:
                    if (month is null or < 1 or > 12)
                        throw new DomainException("Ayı seçin.");
                    // 29 Şubat geçerli (artık olmayan yılda 28 Şubat'a düşer); 30 Şubat ya da 31 Nisan değil.
                    if (monthDay is null || monthDay < 1 || monthDay > DateTime.DaysInMonth(2024, month.Value))
                        throw new DomainException("Bu ayda olmayan bir gün seçildi.");
                    weekDay = null;
                    break;
                default:
                    throw new DomainException("Sıklığı seçin.");
            }

            Type = category.Type;
            CategoryId = category.Id;
            Category = category;
            Amount = amount;
            IsFixedAmount = isFixedAmount;
            PaymentMethod = paymentMethod;
            Description = trimmed;
            Frequency = frequency;
            WeekDay = weekDay;
            MonthDay = monthDay;
            Month = month;
            StartDate = startDate;
            EndDate = endDate;
        }
    }
}

using RestaurantBill.Domain.Enums;
using RestaurantBill.Domain.Exceptions;

namespace RestaurantBill.Domain.Entities
{
    // Gelir & Gider kategorisi: şube başına, türüne (Gider/Gelir) göre. İlk açılışta hazır varsayılanlar eklenir
    // (DefaultNames). Silme yumuşaktır: eski kayıtlar kategorinin adıyla görünmeye devam eder.
    public class FinanceCategory : BaseEntity
    {
        public const int NameMaxLength = 60;

        /// <summary>Şubede hiç kategori yokken eklenen hazır kategoriler (sırasıyla).</summary>
        public static readonly IReadOnlyList<(FinanceEntryType Type, string Name)> DefaultNames =
        [
            (FinanceEntryType.Gider, "Kira"),
            (FinanceEntryType.Gider, "Personel maaşı"),
            (FinanceEntryType.Gider, "Elektrik/Su/Doğalgaz"),
            (FinanceEntryType.Gider, "İnternet/Telefon"),
            (FinanceEntryType.Gider, "Tedarikçi/Malzeme"),
            (FinanceEntryType.Gider, "Bakım-Onarım"),
            (FinanceEntryType.Gider, "Vergi/Harç"),
            (FinanceEntryType.Gider, "Reklam"),
            (FinanceEntryType.Gider, "Diğer"),
            (FinanceEntryType.Gelir, "Diğer gelir"),
        ];

        public Guid BranchId { get; private set; }
        public FinanceEntryType Type { get; private set; }
        public string Name { get; private set; } = string.Empty;
        /// <summary>Listede gösterim sırası (varsayılanlar 0..n, yeniler sona).</summary>
        public int SortOrder { get; private set; }

        protected FinanceCategory() { }

        public static FinanceCategory Create(Guid branchId, FinanceEntryType type, string name, int sortOrder = 0)
        {
            if (branchId == Guid.Empty)
                throw new DomainException("Geçersiz şube.");
            if (!Enum.IsDefined(type))
                throw new DomainException("Kategori türünü seçin (gider ya da gelir).");

            return new FinanceCategory
            {
                BranchId = branchId,
                Type = type,
                Name = NormalizeName(name),
                SortOrder = sortOrder
            };
        }

        /// <summary>Tür değişmez: eski kayıtların gider/gelir toplamı bozulmasın.</summary>
        public void Rename(string name)
        {
            Name = NormalizeName(name);
        }

        private static string NormalizeName(string? name)
        {
            string trimmed = name?.Trim() ?? string.Empty;
            if (trimmed.Length == 0)
                throw new DomainException("Kategori adını girin.");
            if (trimmed.Length > NameMaxLength)
                throw new DomainException($"Kategori adı en fazla {NameMaxLength} karakter olabilir.");
            return trimmed;
        }
    }
}

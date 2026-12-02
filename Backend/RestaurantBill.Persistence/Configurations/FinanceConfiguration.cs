using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using RestaurantBill.Domain.Entities;

namespace RestaurantBill.Persistence.Configurations;

public class FinanceCategoryConfiguration : IEntityTypeConfiguration<FinanceCategory>
{
    public void Configure(EntityTypeBuilder<FinanceCategory> builder)
    {
        builder.Property(c => c.Name).IsRequired().HasMaxLength(FinanceCategory.NameMaxLength);

        // Şubede aynı türde aynı adlı iki canlı kategori olmaz (silinenler hariç). Varsayılanları aynı anda iki istek
        // eklemeye çalışırsa ikincisini de bu indeks durdurur.
        builder.HasIndex(c => new { c.BranchId, c.Type, c.Name })
            .IsUnique()
            .HasFilter("\"IsDeleted\" = false");

        builder.HasOne<Branch>()
            .WithMany()
            .HasForeignKey(c => c.BranchId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}

public class FinanceEntryConfiguration : IEntityTypeConfiguration<FinanceEntry>
{
    public void Configure(EntityTypeBuilder<FinanceEntry> builder)
    {
        builder.Property(e => e.Amount).HasPrecision(18, 2);
        builder.Property(e => e.Description).IsRequired().HasMaxLength(FinanceEntry.DescriptionMaxLength);

        // Liste ve rapor: şubenin kayıtları tarih aralığında.
        builder.HasIndex(e => new { e.BranchId, e.Date });

        builder.HasOne<Branch>()
            .WithMany()
            .HasForeignKey(e => e.BranchId)
            .OnDelete(DeleteBehavior.Cascade);

        // Kategori yumuşak silinir; kayıtlı bir kategorinin satırı tek başına silinemez (eski kayıtlar adını korur).
        // NO ACTION: şube gerçekten silinirse kategori ve kayıtlar aynı komutta birlikte gider, kontrol komut sonunda.
        builder.HasOne(e => e.Category)
            .WithMany()
            .HasForeignKey(e => e.CategoryId)
            .OnDelete(DeleteBehavior.NoAction);
    }
}

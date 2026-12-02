using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using RestaurantBill.Domain.Entities;

namespace RestaurantBill.Persistence.Configurations;

public class FinanceRecurringConfiguration : IEntityTypeConfiguration<FinanceRecurring>
{
    public void Configure(EntityTypeBuilder<FinanceRecurring> builder)
    {
        builder.Property(r => r.Amount).HasPrecision(18, 2);
        builder.Property(r => r.Description).IsRequired().HasMaxLength(FinanceEntry.DescriptionMaxLength);

        builder.HasIndex(r => r.BranchId);

        builder.HasOne<Branch>()
            .WithMany()
            .HasForeignKey(r => r.BranchId)
            .OnDelete(DeleteBehavior.Cascade);

        // Kategori yumuşak silinir (FinanceEntry ile aynı gerekçe).
        builder.HasOne(r => r.Category)
            .WithMany()
            .HasForeignKey(r => r.CategoryId)
            .OnDelete(DeleteBehavior.NoAction);

        // Tanımdan yazılan kayıtlar: tanım yumuşak silinir, bağ kalır. Şube silinirse hepsi aynı komutta gider.
        builder.HasMany<FinanceEntry>()
            .WithOne()
            .HasForeignKey(e => e.RecurringId)
            .OnDelete(DeleteBehavior.NoAction);
    }
}

public class FinanceRecurringOccurrenceConfiguration : IEntityTypeConfiguration<FinanceRecurringOccurrence>
{
    public void Configure(EntityTypeBuilder<FinanceRecurringOccurrence> builder)
    {
        builder.Property(o => o.EstimatedAmount).HasPrecision(18, 2);

        // Aynı vade asla iki kez üretilmez: arka plan servisi ile sayfa açılışı aynı anda çalışsa da ikinci ekleme
        // bu indekse takılır ve atlanır.
        builder.HasIndex(o => new { o.RecurringId, o.DueDate }).IsUnique();

        // Bekleyenler listesi: şubenin bekleyen vadeleri.
        builder.HasIndex(o => new { o.BranchId, o.Status });

        builder.HasOne(o => o.Recurring)
            .WithMany()
            .HasForeignKey(o => o.RecurringId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne<Branch>()
            .WithMany()
            .HasForeignKey(o => o.BranchId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(o => o.FinanceEntry)
            .WithMany()
            .HasForeignKey(o => o.FinanceEntryId)
            .OnDelete(DeleteBehavior.NoAction);

        // Aynı bekleyeni iki istek aynı anda onaylarsa ikincisi DbUpdateConcurrencyException alır (çift kayıt olmaz).
        builder.Property<uint>("xmin").IsRowVersion();
    }
}

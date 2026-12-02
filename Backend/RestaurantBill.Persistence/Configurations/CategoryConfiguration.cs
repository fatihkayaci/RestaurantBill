using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using RestaurantBill.Domain.Entities;

namespace RestaurantBill.Persistence.Configurations;

public class CategoryConfiguration : IEntityTypeConfiguration<Category>
{
    public void Configure(EntityTypeBuilder<Category> builder)
    {
        builder.Property(c => c.TaxRate)
            .HasPrecision(5, 2);
        // Var olan kategoriler görselsiz başlar.
        builder.Property(c => c.ImageUrl).HasDefaultValue(string.Empty);
    }
}

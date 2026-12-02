using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using RestaurantBill.Domain.Entities.Platform;

namespace RestaurantBill.Persistence.Configurations;

// Platform paneli tabloları: restoran tablolarına yabancı anahtar YOK (yönetici sistemi tamamen ayrıdır; hata ve yavaş
// istek kayıtlarındaki şirket bilgisi yalnızca kopya olarak tutulur, şirket silinse de kayıt kalır).

public class PlatformAdminConfiguration : IEntityTypeConfiguration<PlatformAdmin>
{
    public void Configure(EntityTypeBuilder<PlatformAdmin> builder)
    {
        builder.ToTable("PlatformAdmins");
        builder.Property(a => a.Name).HasMaxLength(200).IsRequired();
        builder.Property(a => a.Email).HasMaxLength(256).IsRequired();
        builder.Property(a => a.LastLoginIp).HasMaxLength(64);
        builder.HasIndex(a => a.Email).IsUnique();
    }
}

public class PlatformAdminSessionConfiguration : IEntityTypeConfiguration<PlatformAdminSession>
{
    public void Configure(EntityTypeBuilder<PlatformAdminSession> builder)
    {
        builder.ToTable("PlatformAdminSessions");
        builder.Property(s => s.RefreshTokenHash).HasMaxLength(128).IsRequired();
        builder.Property(s => s.UserAgent).HasMaxLength(512);
        builder.Property(s => s.Ip).HasMaxLength(64);
        builder.HasIndex(s => s.RefreshTokenHash).IsUnique();
        builder.HasIndex(s => new { s.AdminId, s.ExpiresAt });
        builder.HasOne<PlatformAdmin>().WithMany().HasForeignKey(s => s.AdminId).OnDelete(DeleteBehavior.Cascade);
    }
}

public class PlatformAuditEntryConfiguration : IEntityTypeConfiguration<PlatformAuditEntry>
{
    public void Configure(EntityTypeBuilder<PlatformAuditEntry> builder)
    {
        builder.ToTable("PlatformAuditEntries");
        builder.Property(e => e.AdminName).HasMaxLength(200).IsRequired();
        builder.Property(e => e.Action).HasMaxLength(64).IsRequired();
        builder.Property(e => e.TargetType).HasMaxLength(64);
        builder.Property(e => e.TargetId).HasMaxLength(64);
        builder.Property(e => e.TargetName).HasMaxLength(300);
        builder.Property(e => e.Before).HasMaxLength(4000);
        builder.Property(e => e.After).HasMaxLength(4000);
        builder.Property(e => e.Ip).HasMaxLength(64);
        builder.HasIndex(e => e.CreatedAt);
    }
}

public class ErrorGroupConfiguration : IEntityTypeConfiguration<ErrorGroup>
{
    public void Configure(EntityTypeBuilder<ErrorGroup> builder)
    {
        builder.ToTable("ErrorGroups");
        builder.Property(g => g.Fingerprint).HasMaxLength(64).IsRequired();
        builder.Property(g => g.Source).HasMaxLength(16).IsRequired();
        builder.Property(g => g.Level).HasMaxLength(16).IsRequired();
        builder.Property(g => g.ExceptionType).HasMaxLength(300);
        builder.Property(g => g.Message).HasMaxLength(2000).IsRequired();
        builder.Property(g => g.Method).HasMaxLength(16);
        builder.Property(g => g.Path).HasMaxLength(500);
        builder.Property(g => g.CompanyName).HasMaxLength(300);
        builder.Property(g => g.LastUrl).HasMaxLength(1000);
        builder.Property(g => g.LastUserAgent).HasMaxLength(512);
        builder.Property(g => g.LastUserName).HasMaxLength(200);
        builder.Property(g => g.LastIp).HasMaxLength(64);
        builder.Property(g => g.LastTraceId).HasMaxLength(128);
        builder.HasIndex(g => g.Fingerprint).IsUnique();
        builder.HasIndex(g => new { g.IsResolved, g.LastSeenAt });
        builder.HasIndex(g => new { g.CompanyId, g.LastSeenAt });
    }
}

public class ErrorHourlyCountConfiguration : IEntityTypeConfiguration<ErrorHourlyCount>
{
    public void Configure(EntityTypeBuilder<ErrorHourlyCount> builder)
    {
        builder.ToTable("ErrorHourlyCounts");
        builder.HasIndex(c => new { c.GroupId, c.HourStart }).IsUnique();
        builder.HasIndex(c => c.HourStart);
        builder.HasOne<ErrorGroup>().WithMany().HasForeignKey(c => c.GroupId).OnDelete(DeleteBehavior.Cascade);
    }
}

public class SlowRequestConfiguration : IEntityTypeConfiguration<SlowRequest>
{
    public void Configure(EntityTypeBuilder<SlowRequest> builder)
    {
        builder.ToTable("SlowRequests");
        builder.Property(r => r.Method).HasMaxLength(16).IsRequired();
        builder.Property(r => r.Path).HasMaxLength(500).IsRequired();
        builder.Property(r => r.RawPath).HasMaxLength(1000).IsRequired();
        builder.Property(r => r.CompanyName).HasMaxLength(300);
        builder.HasIndex(r => r.CreatedAt);
        builder.HasIndex(r => new { r.Path, r.CreatedAt });
    }
}

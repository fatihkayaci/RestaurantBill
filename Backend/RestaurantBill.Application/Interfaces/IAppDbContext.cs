using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using Microsoft.EntityFrameworkCore.Infrastructure;
using RestaurantBill.Domain.Entities;
using RestaurantBill.Domain.Entities.Platform;

namespace RestaurantBill.Application.Interfaces;

public interface IAppDbContext
{
    DbSet<User> Users { get; }
    DbSet<UserBranch> UserBranches { get; }
    DbSet<Product> Products { get; }
    DbSet<Order> Orders { get; }
    DbSet<OrderItem> OrderItems { get; }
    DbSet<Category> Categories { get; }
    DbSet<Company> Companies { get; }
    DbSet<Branch> Branches { get; }
    DbSet<Membership> Memberships { get; }
    DbSet<Table> Tables { get; }
    DbSet<Region> Regions { get; }
    DbSet<CashRegister> CashRegisters { get; }
    DbSet<CashTransaction> CashTransactions { get; }
    DbSet<Reservation> Reservations { get; }
    DbSet<VerificationCode> VerificationCodes { get; }
    DbSet<AuditLog> AuditLogs { get; }
    DbSet<Payment> Payments { get; }
    DbSet<PaymentLineItem> PaymentLineItems { get; }
    DbSet<Shift> Shifts { get; }
    DbSet<RefreshToken> RefreshTokens { get; }
    DbSet<OrderRequest> OrderRequests { get; }
    DbSet<OrderRequestItem> OrderRequestItems { get; }
    DbSet<SetMenu> SetMenus { get; }
    DbSet<SetMenuSlot> SetMenuSlots { get; }
    DbSet<SetMenuSlotOption> SetMenuSlotOptions { get; }
    DbSet<DeliveryOrder> DeliveryOrders { get; }
    DbSet<DeliveryOrderLine> DeliveryOrderLines { get; }
    DbSet<DeliveryZone> DeliveryZones { get; }
    DbSet<BlockedPhone> BlockedPhones { get; }
    DbSet<CustomerPhoneVerification> CustomerPhoneVerifications { get; }
    DbSet<ContactMessage> ContactMessages { get; }
    DbSet<StockImage> StockImages { get; }
    DbSet<FinanceCategory> FinanceCategories { get; }
    DbSet<FinanceEntry> FinanceEntries { get; }
    DbSet<FinanceRecurring> FinanceRecurrings { get; }
    DbSet<FinanceRecurringOccurrence> FinanceRecurringOccurrences { get; }

    DbSet<PlatformAdmin> PlatformAdmins { get; }
    DbSet<PlatformAdminSession> PlatformAdminSessions { get; }
    DbSet<PlatformAuditEntry> PlatformAuditEntries { get; }
    DbSet<ErrorGroup> ErrorGroups { get; }
    DbSet<ErrorHourlyCount> ErrorHourlyCounts { get; }
    DbSet<SlowRequest> SlowRequests { get; }

    /// <summary>Toplu silme ve işlem (transaction) için; ilişkisel olmayan (InMemory test) sağlayıcıda da vardır.</summary>
    DatabaseFacade Database { get; }

    /// <summary>Eşzamanlı güncelleme çakışmasında yeniden denemeden önce izlenen kayıtları atmak için (ConcurrencyRetry).</summary>
    ChangeTracker ChangeTracker { get; }

    Task<int> SaveChangesAsync(CancellationToken cancellationToken = default);
}

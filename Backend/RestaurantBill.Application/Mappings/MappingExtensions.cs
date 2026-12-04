using RestaurantBill.Application.DTOs;
using RestaurantBill.Domain.Entities;
using RestaurantBill.Domain.Enums;
using RestaurantBill.Domain.Shared;

namespace RestaurantBill.Application.Mappings;

public static class MappingExtensions
{
    // Masası olmayan (paket) siparişin, etiketi (DeliveryScope.ApplyDeliveryLabel → "PAKET #123 · Moda") yüklenmediğinde
    // ekranlarda masa adı yerine görünen adı.
    public const string DeliveryTableName = "Paket";
    public const string PickupTableName = "Gel al";

    public static AuditLogDto ToDto(this AuditLog log) => new()
    {
        Id = log.Id,
        BranchId = log.BranchId,
        BranchName = log.Branch?.BranchName,
        ActorName = log.ActorName,
        Category = log.Category,
        Severity = log.Severity,
        Action = log.Action,
        Message = log.Message,
        EntityType = log.EntityType,
        EntityId = log.EntityId,
        CreatedAt = log.CreatedAt
    };

    public static CashRegisterDto ToDto(this CashRegister r) => new()
    {
        Id = r.Id,
        Name = r.Name,
        Balance = r.Balance,
        Status = r.Status
    };

    public static ShiftDto ToDto(this Shift s, string? openedByUserName = null) => new()
    {
        Id = s.Id,
        BranchId = s.BranchId,
        CashRegisterId = s.CashRegisterId,
        CashRegisterName = s.CashRegister?.Name ?? string.Empty,
        OpenedByUserId = s.OpenedByUserId,
        OpenedByUserName = openedByUserName ?? string.Empty,
        ClosedByUserId = s.ClosedByUserId,
        ExpectedOpeningBalance = s.ExpectedOpeningBalance,
        OpeningBalance = s.OpeningBalance,
        OpeningDifference = s.OpeningDifference,
        OpeningDifferenceReviewStatus = s.OpeningDifferenceReviewStatus,
        OpeningDifferenceReviewedAt = s.OpeningDifferenceReviewedAt,
        OpeningDifferenceReviewedByUserId = s.OpeningDifferenceReviewedByUserId,
        OpeningDifferenceReviewNote = s.OpeningDifferenceReviewNote,
        ExpectedClosingBalance = s.ExpectedClosingBalance,
        CountedClosingBalance = s.CountedClosingBalance,
        Difference = s.Difference,
        ClosingDifferenceReviewStatus = s.ClosingDifferenceReviewStatus,
        ClosingDifferenceReviewedAt = s.ClosingDifferenceReviewedAt,
        ClosingDifferenceReviewedByUserId = s.ClosingDifferenceReviewedByUserId,
        ClosingDifferenceReviewNote = s.ClosingDifferenceReviewNote,
        OpenedAt = s.OpenedAt,
        ClosedAt = s.ClosedAt,
        Status = s.Status,
        Note = s.Note,
        CountStatus = s.CountStatus,
        ClosedBySystem = s.ClosedBySystem
    };

    public static CashTransactionDto ToDto(this CashTransaction t) => new()
    {
        Id = t.Id,
        CashRegisterId = t.CashRegisterId,
        Type = t.Type,
        Amount = t.Amount,
        UserId = t.UserId,
        RelatedCashRegisterId = t.RelatedCashRegisterId,
        CreatedAt = t.CreatedAt
    };

    public static CategoryDto ToDto(this Category c) => new()
    {
        Id = c.Id,
        Name = c.Name,
        TaxRate = c.TaxRate,
        EffectiveTaxRate = c.GetEffectiveTaxRate(),
        MenuDisplay = c.MenuDisplay
    };

    public static RegionDto ToDto(this Region r) => new()
    {
        Id = r.Id,
        Name = r.Name
    };

    // Hesap şekli: üst düzeyde tek ürünler ve menü satırları; menünün içindeki ürünler satırın Components'ında.
    // Kasa, garson, fiş ve ödeme ekranları bu şekli kullanır: menü tek satır, tek fiyat.
    public static OrderDto ToDto(this Order o) => new()
    {
        Id = o.Id,
        TableId = o.TableId,
        TableName = o.TableId is null ? (o.OrderType == OrderType.Takeaway ? PickupTableName : DeliveryTableName) : o.Table?.Name ?? string.Empty,
        OrderType = o.OrderType,
        Note = o.Note,
        TotalPrice = o.TotalPrice,
        PaidAmount = o.PaidOnAccount,
        RemainingAmount = o.RemainingAmount,
        Status = o.Status,
        CreatedAt = o.CreatedAt,
        BillRequestedAt = o.BillRequestedAt,
        BillPaymentHint = o.BillPaymentHint,
        BillSplitCount = o.BillSplitCount,
        OrderItems = o.OrderItems.Where(i => !i.IsSetMenuComponent).Select(i => i.ToLineDto(o)).ToList()
    };

    // Mutfak şekli: menü satırının yerinde içindeki ürünler durur (menü adı ve notuyla); her ürün kendi
    // istasyonuna düşer ve ayrı ayrı hazır işaretlenir. Menü satırının kendisi mutfağa gitmez.
    public static OrderDto ToKitchenDto(this Order o)
    {
        OrderDto dto = o.ToDto();
        dto.OrderItems = dto.OrderItems
            .SelectMany(i => i.SetMenuId is null ? [i] : i.Components)
            .ToList();
        return dto;
    }

    private static OrderItemDto ToLineDto(this OrderItem i, Order order)
    {
        OrderItemDto dto = i.ToItemDto();
        dto.Components = order.GetSetMenuComponents(i)
            .Select(component =>
            {
                OrderItemDto componentDto = component.ToItemDto();
                componentDto.ParentOrderItemId = i.Id;
                componentDto.SetMenuName = dto.ProductName;
                componentDto.SetMenuNote = string.IsNullOrEmpty(i.Note) ? null : i.Note;
                return componentDto;
            })
            .ToList();
        return dto;
    }

    private static OrderItemDto ToItemDto(this OrderItem i) => new()
    {
        Id = i.Id,
        ProductId = i.ProductId ?? Guid.Empty,
        ProductName = i.SetMenu?.Name ?? i.Product?.Name ?? string.Empty,
        UnitPrice = i.UnitPrice,
        Quantity = i.Quantity,
        Status = i.Status,
        CategoryName = i.Product?.Category?.Name ?? i.SetMenu?.Category?.Name ?? string.Empty,
        TaxRate = i.TaxRate,
        Note = i.Note,
        CreatedAt = i.CreatedAt,
        PrepMinutes = i.PrepMinutes,
        IsTakeaway = i.IsTakeaway,
        SetMenuId = i.SetMenuId
    };

    public static ProductDto ToDto(this Product p) => new()
    {
        Id = p.Id,
        Name = p.Name,
        Price = p.Price,
        IsActive = p.IsActive,
        CategoryId = p.CategoryId,
        CategoryName = p.Category?.Name ?? string.Empty,
        ImageUrl = p.ImageUrl,
        Description = p.Description,
        IsFeatured = p.IsFeatured,
        PrepMinutes = p.PrepMinutes,
        TaxRate = p.TaxRate,
        IsOutOfStock = p.IsOutOfStock,
        NewUntil = p.NewUntil,
        IsNew = p.IsNewAt(DateTime.UtcNow)
    };

    public static MembershipDto ToDto(this Membership m) => new()
    {
        Id = m.Id,
        PlanType = m.PlanType,
        Status = m.Status,
        StartDate = m.StartDate,
        EndDate = m.EndDate
    };

    public static CompanyDto ToDto(this Company c) => new()
    {
        Id = c.Id,
        Name = c.Name,
        Slug = c.Slug
    };

    public static RestaurantDto ToDto(this Branch b) => new()
    {
        Id = b.Id,
        Name = b.BranchName,
        PhoneNumber = b.Number,
        Email = b.Email,
        City = b.City,
        District = b.District,
        Slug = b.Company?.Slug ?? string.Empty,
        TaxRate = b.TaxRate
    };

    public static BranchDto ToBranchDto(this Branch b, int tableCount, int staffCount, decimal revenue) => new()
    {
        Id = b.Id,
        BranchName = b.BranchName,
        ManagerName = b.ManagerName,
        Number = b.Number,
        Email = b.Email,
        City = b.City,
        District = b.District,
        OpenAddress = b.OpenAddress,
        Slug = b.Company?.Slug ?? string.Empty,
        TaxRate = b.TaxRate,
        TableCount = tableCount,
        StaffCount = staffCount,
        Revenue = revenue,
        DayEndTime = b.DayEndTime,
        TimeZoneId = b.TimeZoneId
    };

    public static TableDto ToDto(this Table t) => new()
    {
        Id = t.Id,
        Name = t.Name,
        Note = t.Note,
        Status = t.Status,
        QrOrderingLocked = t.QrOrderingLocked,
        RegionId = t.RegionId,
        RegionName = t.Region.Name
    };

    public static ReservationDto ToDto(this Reservation r) => new()
    {
        Id = r.Id,
        TableId = r.TableId,
        Code = ReservationCode.Format(r.Code),
        AccessToken = r.AccessToken,
        GuestName = r.GuestName,
        Contact = r.Contact,
        ReservationTime = r.ReservationTime,
        Note = r.Note
    };

    public static UserDto ToDto(this User u, UserBranch ub) => new()
    {
        Id = u.Id,
        FullName = u.FullName,
        UserName = ub.UserName,
        Email = u.Email,
        PhoneNumber = u.PhoneNumber ?? string.Empty,
        UserCode = ub.UserCode,
        Role = ub.Role,
        IsActive = u.IsActive,
        BranchId = ub.BranchId,
        BranchName = ub.Branch?.BranchName,
        BranchIds = [ub.BranchId],
        RestaurantName = ub.Branch?.Company?.Name,
        HireDate = ub.HireDate,
        IsPhoneVerified = u.IsPhoneVerified,
        IsEmailVerified = u.IsEmailVerified,
        RegionIds = ub.RegionIds.ToList(),
        RestrictedRegionIds = ub.RestrictedRegionIds.ToList(),
        TableIds = ub.TableIds.ToList(),
        CategoryIds = ub.CategoryIds.ToList(),
        // Garson ve kasiyer yetkileri yalnızca kendi rollerinde geçerlidir; diğer roller bu işlemlerde kısıtsızdır.
        CanTakeOrders = ub.Role != UserRole.Waiter || ub.CanTakeOrders,
        CanTakePayment = ub.Role != UserRole.Waiter || ub.CanTakePayment,
        CanCancelAndDiscount = ub.Role != UserRole.Waiter || ub.CanCancelAndDiscount,
        CanTransferAndReserve = ub.Role != UserRole.Waiter || ub.CanTransferAndReserve,
        // QR siparişini kilitleme: yöneticiler her zaman, garson yetkisi varsa; kasiyer, mutfak ve kurye hiç.
        CanLockQr = ub.Role is UserRole.Owner or UserRole.Admin || (ub.Role == UserRole.Waiter && ub.CanLockQr),
        CanTakePhoneOrders = ub.Role is UserRole.Owner or UserRole.Admin
            || (ub.Role == UserRole.Waiter && ub.CanTakePhoneOrders)
            || (ub.Role == UserRole.Cashier && ub.CanViewDelivery),
        CanApplyDiscount = ub.Role != UserRole.Cashier || ub.CanApplyDiscount,
        MaxDiscountPercent = ub.Role == UserRole.Cashier ? ub.MaxDiscountPercent : 100,
        CanTransferTables = ub.Role != UserRole.Cashier || ub.CanTransferTables,
        // Garson paket siparişleri hiç görmez; kasiyerde işaretlenir; diğer roller görür.
        CanViewDelivery = ub.Role != UserRole.Waiter && (ub.Role != UserRole.Cashier || ub.CanViewDelivery)
    };
}

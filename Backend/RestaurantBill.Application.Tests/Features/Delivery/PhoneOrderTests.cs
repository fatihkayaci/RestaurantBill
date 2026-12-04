using RestaurantBill.Application.Common;
using RestaurantBill.Application.DTOs.Delivery;
using RestaurantBill.Application.Features.Delivery.Staff;
using RestaurantBill.Application.Interfaces;
using RestaurantBill.Application.Tests.Fakes;
using RestaurantBill.Domain.Entities;
using RestaurantBill.Domain.Enums;
using RestaurantBill.Domain.Shared;

namespace RestaurantBill.Application.Tests.Features.Delivery;

// Telefon siparişi: personel girer, sipariş kabul edilmiş olarak açılır ve mutfağa gider.
public class PhoneOrderTests : DeliveryTestBase
{
    private CreatePhoneDeliveryOrderCommandHandler Handler(ICurrentUserService? user = null)
        => new(Db, user ?? CurrentUser, new OrderPricingService(Db), CashierNotifications, KitchenNotifications, Clock);

    private Task<Result<PhoneOrderCreatedDto>> CreateAsync(CreatePhoneDeliveryOrderCommand command, ICurrentUserService? user = null)
        => Handler(user).Handle(command, CancellationToken.None);

    private CreatePhoneDeliveryOrderCommand Delivery(params CartLineInput[] lines) => new()
    {
        ClientRequestId = Guid.NewGuid(),
        ZoneId = Moda.Id,
        Lines = lines.ToList(),
        CustomerName = "Ayşe Kaya",
        Phone = Phone,
        Address = "Moda Cad. No:5",
        Note = "Kapıda zil bozuk",
        PaymentMethod = PaymentMethod.Kart,
        EstimatedMinutes = 30
    };

    private CreatePhoneDeliveryOrderCommand Pickup(params CartLineInput[] lines) => new()
    {
        ClientRequestId = Guid.NewGuid(),
        Pickup = true,
        Lines = lines.ToList(),
        CustomerName = "Ayşe Kaya",
        Phone = Phone,
        EstimatedMinutes = 20
    };

    private async Task<FakeCurrentUserService> SeedStaffAsync(UserRole role, Action<UserBranch>? configure = null)
    {
        var user = new FakeCurrentUserService { BranchId = CurrentUser.BranchId, CompanyId = CurrentUser.CompanyId, UserId = Guid.NewGuid(), Role = role.ToString() };
        User entity = User.Create($"{role} Personel", $"{Guid.NewGuid():N}@test.com", "5550000001");
        SetId(entity, user.UserId);
        DbContext.Users.Add(entity);
        UserBranch membership = UserBranch.Create(entity, Branch, $"{role}.{Guid.NewGuid():N}", null, role);
        configure?.Invoke(membership);
        DbContext.UserBranches.Add(membership);
        await DbContext.SaveChangesAsync();
        return user;
    }

    [Fact]
    public async Task Delivery_IsCreatedAccepted_WithZoneFee_AndKitchenOrderLines()
    {
        await SeedAsync();

        var result = await CreateAsync(Delivery(ProductLine(Lahmacun, 2, "acılı")));

        Assert.True(result.IsSuccess, result.Error);
        DeliveryOrder delivery = DbContext.DeliveryOrders.Single();
        Assert.True(delivery.IsPhoneOrder);
        Assert.Equal(DeliveryOrderStatus.Accepted, delivery.Status);
        Assert.Equal(30, delivery.EstimatedMinutes);
        Assert.Equal(CurrentUser.UserId, delivery.AcceptedByUserId);
        Assert.Equal(20m, delivery.DeliveryFee);
        Assert.Equal(220m, delivery.Total);
        Assert.Equal(PaymentMethod.Kart, delivery.PaymentPreference);
        Assert.Equal(result.Value!.Number, delivery.Number);

        Order order = DbContext.Orders.Single(o => o.Id == delivery.OrderId);
        Assert.Equal(OrderType.Delivery, order.OrderType);
        OrderItem item = Assert.Single(order.OrderItems);
        Assert.Equal(Lahmacun.Id, item.ProductId);
        Assert.Equal(2, item.Quantity);
        Assert.Equal("acılı", item.Note);

        Assert.Contains(Branch.Id, KitchenNotifications.OrdersChanged);
        Assert.Contains(DbContext.AuditLogs, a => a.Action == "PhoneDeliveryOrderCreated" && a.EntityId == delivery.Id);
    }

    [Fact]
    public async Task Pickup_HasNoZoneOrFee_AndIsTakeaway()
    {
        await SeedAsync();

        var result = await CreateAsync(Pickup(ProductLine(Ayran, 1)));

        Assert.True(result.IsSuccess, result.Error);
        DeliveryOrder delivery = DbContext.DeliveryOrders.Single();
        Assert.True(delivery.IsPickup);
        Assert.True(delivery.IsPhoneOrder);
        Assert.Equal(DeliveryOrderStatus.Accepted, delivery.Status);
        Assert.Equal(0m, delivery.DeliveryFee);
        Assert.Null(delivery.PaymentPreference);
        Assert.Equal(OrderType.Takeaway, DbContext.Orders.Single(o => o.Id == delivery.OrderId).OrderType);
    }

    [Fact]
    public async Task SetMenuLine_UsesServerPriceWithSurcharge_AndWritesComponents()
    {
        await SeedAsync();

        var result = await CreateAsync(Pickup(MenuLine(Kola, quantity: 2)));

        Assert.True(result.IsSuccess, result.Error);
        DeliveryOrder delivery = DbContext.DeliveryOrders.Single();
        DeliveryOrderLine line = Assert.Single(delivery.Lines);
        Assert.Equal(DeliveryOrderLineKind.SetMenu, line.Kind);
        Assert.Equal(260m, line.UnitPrice);
        Assert.Equal(520m, delivery.Total);

        Order order = DbContext.Orders.Single(o => o.Id == delivery.OrderId);
        OrderItem menu = Assert.Single(order.OrderItems, i => i.IsSetMenu);
        Assert.Equal(260m, menu.UnitPrice);
        Assert.Contains(order.OrderItems, i => i.IsSetMenuComponent && i.ProductId == Kola.Id);
        Assert.Contains(order.OrderItems, i => i.IsSetMenuComponent && i.ProductId == Adana.Id);
    }

    [Fact]
    public async Task MinimumOrderAmount_IsNotEnforced()
    {
        await SeedAsync();

        // Moda'nın en az tutarı ₺100; ₺30'luk sipariş yine açılır.
        var result = await CreateAsync(Delivery(ProductLine(Ayran, 1)));

        Assert.True(result.IsSuccess, result.Error);
        Assert.Equal(50m, DbContext.DeliveryOrders.Single().Total);
    }

    [Fact]
    public async Task WorksWhileOnlineOrderingPausedOrDisabled_AndOutsideHours()
    {
        await SeedAsync(Settings(enabled: false, allDaysOpen: false));
        Branch.SetOnlineOrdersPaused(true);
        await DbContext.SaveChangesAsync();

        var result = await CreateAsync(Delivery(ProductLine(Lahmacun, 1)));

        Assert.True(result.IsSuccess, result.Error);
    }

    [Fact]
    public async Task OpenOrderLimitPerPhone_IsNotApplied()
    {
        await SeedAsync(Settings(maxOpen: 1));

        Assert.True((await CreateAsync(Delivery(ProductLine(Lahmacun, 1)))).IsSuccess);
        var second = await CreateAsync(Delivery(ProductLine(Lahmacun, 1)));

        Assert.True(second.IsSuccess, second.Error);
        Assert.Equal(2, DbContext.DeliveryOrders.Count());
    }

    [Fact]
    public async Task BlockedPhone_IsAllowed_ButAuditedAsWarning()
    {
        await SeedAsync();
        DbContext.BlockedPhones.Add(BlockedPhone.Create(Branch.Id, NormalizedPhone, "Sahte sipariş", CurrentUser.UserId, null));
        await DbContext.SaveChangesAsync();

        var check = await new CheckPhoneOrderPhoneQueryHandler(Db, CurrentUser)
            .Handle(new CheckPhoneOrderPhoneQuery { Phone = Phone }, CancellationToken.None);
        Assert.True(check.Value!.IsBlocked);

        var result = await CreateAsync(Delivery(ProductLine(Lahmacun, 1)));

        Assert.True(result.IsSuccess, result.Error);
        Assert.Contains(DbContext.AuditLogs, a => a.Action == "PhoneDeliveryOrderCreated" && a.Severity == AuditLogSeverity.Warning);
    }

    [Fact]
    public async Task SameClientRequestId_ReturnsFirstOrder()
    {
        await SeedAsync();
        CreatePhoneDeliveryOrderCommand command = Delivery(ProductLine(Lahmacun, 1));

        var first = await CreateAsync(command);
        var second = await CreateAsync(command);

        Assert.True(second.IsSuccess, second.Error);
        Assert.Equal(first.Value!.Id, second.Value!.Id);
        Assert.Single(DbContext.DeliveryOrders);
    }

    [Fact]
    public async Task Iban_RequiresPayableBranchIban()
    {
        await SeedAsync();
        CreatePhoneDeliveryOrderCommand command = Delivery(ProductLine(Lahmacun, 1));
        command.PaymentMethod = PaymentMethod.Iban;

        var result = await CreateAsync(command);

        Assert.False(result.IsSuccess);
        Assert.Equal(CreatePhoneDeliveryOrderCommandHandler.IbanUnavailableMessage, result.Error);
    }

    [Fact]
    public async Task Waiter_WithoutPermission_IsDenied()
    {
        await SeedAsync();
        FakeCurrentUserService waiter = await SeedStaffAsync(UserRole.Waiter);

        var result = await CreateAsync(Delivery(ProductLine(Lahmacun, 1)), waiter);

        Assert.False(result.IsSuccess);
        Assert.Equal(StaffAccess.PhoneOrderDeniedMessage, result.Error);
        Assert.Empty(DbContext.DeliveryOrders);
    }

    [Fact]
    public async Task Waiter_WithPermission_CanCreate()
    {
        await SeedAsync();
        FakeCurrentUserService waiter = await SeedStaffAsync(UserRole.Waiter, m => m.SetPhoneOrderPermission(true));

        var result = await CreateAsync(Pickup(ProductLine(Lahmacun, 1)), waiter);

        Assert.True(result.IsSuccess, result.Error);
        Assert.Equal(waiter.UserId, DbContext.DeliveryOrders.Single().AcceptedByUserId);
    }

    [Fact]
    public async Task Cashier_WithoutDeliveryPermission_IsDenied_WithPermission_CanCreate()
    {
        await SeedAsync();
        FakeCurrentUserService blocked = await SeedStaffAsync(UserRole.Cashier, m => m.SetCashierPermissions(true, 100, true, canViewDelivery: false));
        FakeCurrentUserService allowed = await SeedStaffAsync(UserRole.Cashier);

        var denied = await CreateAsync(Delivery(ProductLine(Lahmacun, 1)), blocked);
        var ok = await CreateAsync(Delivery(ProductLine(Lahmacun, 1)), allowed);

        Assert.False(denied.IsSuccess);
        Assert.Equal(StaffAccess.CashierDeliveryDeniedMessage, denied.Error);
        Assert.True(ok.IsSuccess, ok.Error);
    }

    [Fact]
    public async Task Options_ListActiveZones()
    {
        await SeedAsync();

        var result = await new GetPhoneOrderOptionsQueryHandler(Db, CurrentUser).Handle(new GetPhoneOrderOptionsQuery(), CancellationToken.None);

        Assert.True(result.IsSuccess, result.Error);
        PhoneOrderZoneDto zone = Assert.Single(result.Value!.Zones);
        Assert.Equal(Moda.Id, zone.Id);
        Assert.Equal(20m, zone.Fee);
        Assert.False(result.Value.AcceptsIban);
    }
}

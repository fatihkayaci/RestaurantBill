using Microsoft.EntityFrameworkCore;
using RestaurantBill.Application.Features.Delivery;
using RestaurantBill.Application.Features.Delivery.Courier;
using RestaurantBill.Application.Features.Delivery.Public;
using RestaurantBill.Application.Features.Delivery.Staff;
using RestaurantBill.Application.Features.Orders.Commands.UpdateOrderStatus;
using RestaurantBill.Application.Features.Orders.Queries.GetAllOrdersToKitchen;
using RestaurantBill.Application.Tests.Fakes;
using RestaurantBill.Domain.Entities;
using RestaurantBill.Domain.Enums;
using RestaurantBill.Domain.Shared;

namespace RestaurantBill.Application.Tests.Features.Delivery;

// Paket sipariş mutfaktan çıkınca (kurye yola çıktı ya da gel al müşteriye verildi) pasadaki hazır ürünler servis
// edildi olur — mutfağın "Alındı"sı gibi — ve mutfak ekranı yenilensin diye mutfağa haber gider.
public class KitchenPassHandoverTests : DeliveryTestBase
{
    private int _phoneSuffix;

    private async Task<User> SeedCourierAsync(string name)
    {
        User user = User.Create(name, $"{Guid.NewGuid():N}@test.com", "5550000000");
        DbContext.Users.Add(user);
        DbContext.UserBranches.Add(UserBranch.Create(user, Branch, name.ToLowerInvariant().Replace(' ', '.'), null, UserRole.Courier));
        await DbContext.SaveChangesAsync();
        return user;
    }

    private FakeCurrentUserService As(User user) => new() { BranchId = Branch.Id, CompanyId = Company.Id, UserId = user.Id, Role = "Courier" };

    private Order LinkedOrder(DeliveryOrder delivery)
        => DbContext.Orders.Include(o => o.OrderItems).Single(o => o.Id == delivery.OrderId);

    /// <summary>2 Lahmacun + Adana Menü (₺200 + ₺250 + ₺20) → kabul → mutfak "hazır" → kuryeye ata.</summary>
    private async Task<DeliveryOrder> ReadyForAsync(User courier)
    {
        SubmitDeliveryOrderCommand command = Submit(470m, ProductLine(Lahmacun, 2), MenuLine());
        command.Phone = $"0533 000 00 {++_phoneSuffix:00}";
        var submitted = await SubmitAsync(command);
        Assert.True(submitted.IsSuccess, submitted.Error);
        DeliveryOrder delivery = DbContext.DeliveryOrders.Single(d => d.AccessToken == submitted.Value!.Token);
        await AcceptOkAsync(delivery);

        Result ready = await new UpdateOrderStatusCommandHandler(Db, TableNotifications, CashierNotifications, CurrentUser)
            .Handle(new UpdateOrderStatusCommand { OrderId = delivery.OrderId!.Value, Status = (int)OrderStatus.Ready }, CancellationToken.None);
        Assert.True(ready.IsSuccess, ready.Error);

        Result assigned = await new AssignCourierCommandHandler(Db, CurrentUser, CashierNotifications, CourierNotifications)
            .Handle(new AssignCourierCommand { Id = delivery.Id, CourierUserId = courier.Id }, CancellationToken.None);
        Assert.True(assigned.IsSuccess, assigned.Error);

        Assert.Equal(DeliveryOrderStatus.Ready, delivery.Status);
        Assert.All(LinkedOrder(delivery).OrderItems, i => Assert.Equal(OrderItemStatus.Ready, i.Status));
        KitchenNotifications.OrdersChanged.Clear();
        return delivery;
    }

    private static void AssertAllServed(Order order)
    {
        Assert.Contains(order.OrderItems, i => i.IsSetMenu);
        Assert.All(order.OrderItems, i => Assert.Equal(OrderItemStatus.Served, i.Status));
    }

    [Fact]
    public async Task StaffDispatch_ServesReadyKitchenItems_IncludingSetMenu_AndNotifiesKitchen()
    {
        await SeedAsync();
        User kaan = await SeedCourierAsync("Kurye Kaan");
        DeliveryOrder delivery = await ReadyForAsync(kaan);

        Result result = await new DispatchDeliveryOrderCommandHandler(Db, CurrentUser, CashierNotifications, CourierNotifications, KitchenNotifications, Clock)
            .Handle(new DispatchDeliveryOrderCommand { Id = delivery.Id }, CancellationToken.None);

        Assert.True(result.IsSuccess, result.Error);
        Assert.Equal(DeliveryOrderStatus.OnTheWay, delivery.Status);
        Order order = LinkedOrder(delivery);
        AssertAllServed(order);
        Assert.Equal(Branch.Id, Assert.Single(KitchenNotifications.OrdersChanged));

        // Mutfaktan türeyen ilerleme yolda olan paketi geri çekmez (Served → Ready eşlenir, durum yalnızca ileri gider).
        Assert.Null(await Db.AdvanceDeliveryFromKitchenAsync(order, CancellationToken.None));
        Assert.Equal(DeliveryOrderStatus.OnTheWay, delivery.Status);
    }

    [Fact]
    public async Task CourierDispatch_ServesOnlyReadyItems_LeavesLaterAddedItemPending()
    {
        await SeedAsync();
        User kaan = await SeedCourierAsync("Kurye Kaan");
        DeliveryOrder delivery = await ReadyForAsync(kaan);
        // Hazır olduktan sonra eklenen ürün mutfakta bekler; yola çıkış ona dokunmaz.
        Order order = LinkedOrder(delivery);
        order.AddItem(Ayran, 1);
        await DbContext.SaveChangesAsync();

        Result result = await new DispatchDeliveryOrderCommandHandler(Db, As(kaan), CashierNotifications, CourierNotifications, KitchenNotifications, Clock)
            .Handle(new DispatchDeliveryOrderCommand { Id = delivery.Id }, CancellationToken.None);

        Assert.True(result.IsSuccess, result.Error);
        Assert.Equal(DeliveryOrderStatus.OnTheWay, delivery.Status);
        OrderItem ayran = order.OrderItems.Single(i => i.ProductId == Ayran.Id && !i.IsSetMenuComponent);
        Assert.Equal(OrderItemStatus.Pending, ayran.Status);
        Assert.All(order.OrderItems.Where(i => i != ayran), i => Assert.Equal(OrderItemStatus.Served, i.Status));
        Assert.Single(KitchenNotifications.OrdersChanged);
    }

    [Fact]
    public async Task CourierDispatch_NotYours_ChangesNothingInKitchen()
    {
        await SeedAsync();
        User kaan = await SeedCourierAsync("Kurye Kaan");
        User mert = await SeedCourierAsync("Kurye Mert");
        DeliveryOrder delivery = await ReadyForAsync(kaan);

        Result result = await new DispatchDeliveryOrderCommandHandler(Db, As(mert), CashierNotifications, CourierNotifications, KitchenNotifications, Clock)
            .Handle(new DispatchDeliveryOrderCommand { Id = delivery.Id }, CancellationToken.None);

        Assert.Equal(CourierOwnership.NotYoursMessage, result.Error);
        Assert.All(LinkedOrder(delivery).OrderItems, i => Assert.Equal(OrderItemStatus.Ready, i.Status));
        Assert.Empty(KitchenNotifications.OrdersChanged);
    }

    [Fact]
    public async Task BulkCourierDispatch_ServesReadyItemsOfEveryDispatchedOrder_AndNotifiesKitchenOnce()
    {
        await SeedAsync();
        User kaan = await SeedCourierAsync("Kurye Kaan");
        DeliveryOrder first = await ReadyForAsync(kaan);
        DeliveryOrder second = await ReadyForAsync(kaan);

        var result = await new DispatchCourierOrdersCommandHandler(Db, As(kaan), CashierNotifications, CourierNotifications, KitchenNotifications, Clock)
            .Handle(new DispatchCourierOrdersCommand { Ids = [first.Id, second.Id] }, CancellationToken.None);

        Assert.True(result.IsSuccess, result.Error);
        Assert.Equal(2, result.Value!.DispatchedCount);
        AssertAllServed(LinkedOrder(first));
        AssertAllServed(LinkedOrder(second));
        Assert.Equal(Branch.Id, Assert.Single(KitchenNotifications.OrdersChanged));
    }

    [Fact]
    public async Task PickupCompletion_ClosesOrder_SoTicketLeavesKitchenList_AndNotifiesKitchen()
    {
        await SeedAsync(Settings(pickupEnabled: true, pickupEtaMinutes: 15));
        var submitted = await SubmitAsync(new SubmitDeliveryOrderCommand
        {
            ClientRequestId = Guid.NewGuid(),
            Pickup = true,
            Lines = [ProductLine(Lahmacun, 2), MenuLine()],
            CustomerName = "Ahmet Yılmaz",
            Phone = Phone,
            PaymentMethod = null,
            ExpectedTotal = 450m
        });
        Assert.True(submitted.IsSuccess, submitted.Error);
        DeliveryOrder delivery = DbContext.DeliveryOrders.Single(d => d.AccessToken == submitted.Value!.Token);
        await AcceptOkAsync(delivery);
        Result ready = await new UpdateOrderStatusCommandHandler(Db, TableNotifications, CashierNotifications, CurrentUser)
            .Handle(new UpdateOrderStatusCommand { OrderId = delivery.OrderId!.Value, Status = (int)OrderStatus.Ready }, CancellationToken.None);
        Assert.True(ready.IsSuccess, ready.Error);

        CashRegister register = CashRegister.Create("Ana Kasa", 500m, Branch.Id);
        DbContext.CashRegisters.Add(register);
        DbContext.Shifts.Add(Shift.Create(Branch.Id, register.Id, CurrentUser.UserId, 500m, 500m));
        await DbContext.SaveChangesAsync();
        KitchenNotifications.OrdersChanged.Clear();
        var kitchen = new GetAllOrdersToKitchenQueryHandler(Db, CurrentUser);
        Assert.Single((await kitchen.Handle(new GetAllOrdersToKitchenQuery(), CancellationToken.None)).Value!);

        Result done = await new CompletePickupCommandHandler(Db, CurrentUser, CashierNotifications, KitchenNotifications, Clock)
            .Handle(new CompletePickupCommand { Id = delivery.Id, CashRegisterId = register.Id, Method = PaymentMethod.Nakit }, CancellationToken.None);

        Assert.True(done.IsSuccess, done.Error);
        // Ödenen ürünler hesaptan düşer ve sipariş kapanır (Paid): mutfak listesinden — dolayısıyla pasadan — çıkar.
        Assert.Equal(OrderStatus.Paid, LinkedOrder(delivery).Status);
        Assert.Empty((await kitchen.Handle(new GetAllOrdersToKitchenQuery(), CancellationToken.None)).Value!);
        Assert.Equal(Branch.Id, Assert.Single(KitchenNotifications.OrdersChanged));
    }
}

using RestaurantBill.Application.Common;
using RestaurantBill.Application.DTOs.Delivery;
using RestaurantBill.Application.Features.Delivery;
using RestaurantBill.Application.Features.Delivery.Public;
using RestaurantBill.Application.Features.Delivery.Staff;
using RestaurantBill.Domain.Entities;
using RestaurantBill.Domain.Enums;
using RestaurantBill.Domain.Shared;

namespace RestaurantBill.Application.Tests.Features.Delivery;

// Takip kodu: müşteri sayfayı kapatsa da "K7QM-2XRP" ile siparişine döner; kod yalnızca sitenin restoranında bulunur.
public class DeliveryTrackingCodeTests : DeliveryTestBase
{
    private Task<Result<DeliveryTrackingLookupDto>> FindAsync(string code)
        => new FindDeliveryOrderByCodeQueryHandler(Db, Tenant, Clock).Handle(new FindDeliveryOrderByCodeQuery { Code = code }, CancellationToken.None);

    [Fact]
    public async Task Submit_ReturnsFormattedTrackingCode_AndTrackingPageShowsIt()
    {
        await SeedAsync();
        var result = await SubmitAsync(Submit(220m, ProductLine(Lahmacun, 2)));
        Assert.True(result.IsSuccess, result.Error);

        DeliveryOrder order = DbContext.DeliveryOrders.Single(d => d.AccessToken == result.Value!.Token);
        Assert.Equal(TrackingCode.Length, order.TrackingCode.Length);
        Assert.Equal(TrackingCode.Format(order.TrackingCode), result.Value!.TrackingCode);
        Assert.Matches("^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{4}-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{4}$", result.Value.TrackingCode);

        var tracking = await new GetDeliveryTrackingQueryHandler(Db, Tenant).Handle(new GetDeliveryTrackingQuery { Token = order.AccessToken }, CancellationToken.None);
        Assert.Equal(result.Value.TrackingCode, tracking.Value!.TrackingCode);

        var staff = await new GetDeliveryOrderQueryHandler(Db, CurrentUser).Handle(new GetDeliveryOrderQuery { Id = order.Id }, CancellationToken.None);
        Assert.Equal(result.Value.TrackingCode, staff.Value!.TrackingCode);
    }

    [Fact]
    public async Task EachOrder_GetsADifferentCode()
    {
        await SeedAsync(Settings(maxOpen: 5));
        DeliveryOrder first = await SubmitOkAsync();
        DeliveryOrder second = await SubmitOkAsync();
        Assert.NotEqual(first.TrackingCode, second.TrackingCode);
    }

    [Theory]
    [InlineData(false, false)]
    [InlineData(true, false)]
    [InlineData(false, true)]
    public async Task Find_IgnoresCaseAndDash(bool lower, bool spaced)
    {
        await SeedAsync();
        DeliveryOrder order = await SubmitOkAsync();

        string code = TrackingCode.Format(order.TrackingCode);
        if (lower)
            code = code.ToLowerInvariant();
        if (spaced)
            code = $" {order.TrackingCode[..4]} {order.TrackingCode[4..]} ";

        var result = await FindAsync(code);
        Assert.True(result.IsSuccess, result.Error);
        Assert.Equal(order.AccessToken, result.Value!.Token);
        Assert.Equal(order.Number, result.Value.Number);
        Assert.Equal(DeliveryOrderStatus.Received, result.Value.Status);
    }

    [Theory]
    [InlineData("ZZZZ-ZZZZ")]
    [InlineData("abc")]
    [InlineData("")]
    public async Task Find_UnknownOrInvalidCode_NotFound(string code)
    {
        await SeedAsync();
        await SubmitOkAsync();

        var result = await FindAsync(code);
        Assert.True(result.IsFailure);
        Assert.Equal(DeliveryScope.TrackingCodeNotFoundMessage, result.Error);
    }

    [Fact]
    public async Task Find_OldOrder_NotFound()
    {
        await SeedAsync();
        DeliveryOrder order = await SubmitOkAsync();

        Clock.Now = Clock.Now.AddDays(FindDeliveryOrderByCodeQueryHandler.LookupWindowDays + 1);
        var result = await FindAsync(order.TrackingCode);
        Assert.Equal(DeliveryScope.TrackingCodeNotFoundMessage, result.Error);
    }

    [Fact]
    public async Task Find_AnotherRestaurantsCode_NotFound()
    {
        await SeedAsync();
        await SubmitOkAsync();

        User owner = DbContext.Users.First();
        Company other = Company.Create("Başka Restoran", owner);
        other.Slug = "baska-restoran";
        DbContext.Companies.Add(other);
        await DbContext.SaveChangesAsync();
        Branch otherBranch = Branch.Create(other.Id, "Levent", "", "0212 000 00 00", "", "İstanbul", "Beşiktaş", "", 10m);
        DbContext.Branches.Add(otherBranch);
        await DbContext.SaveChangesAsync();

        DeliveryOrder foreign = DeliveryOrder.CreatePickup(otherBranch.Id, 1, Guid.NewGuid(), "Ayşe Kaya", "05551112233", null, null, null);
        foreign.AddProductLine(Lahmacun, 100m, 10m, 1, null);
        DbContext.DeliveryOrders.Add(foreign);
        await DbContext.SaveChangesAsync();

        var fromThisSite = await FindAsync(foreign.TrackingCode);
        Assert.Equal(DeliveryScope.TrackingCodeNotFoundMessage, fromThisSite.Error);

        Tenant.Slug = other.Slug;
        var fromItsOwnSite = await FindAsync(foreign.TrackingCode);
        Assert.Equal(foreign.AccessToken, fromItsOwnSite.Value!.Token);
    }
}

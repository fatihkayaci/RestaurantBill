using RestaurantBill.Domain.Entities;
using RestaurantBill.Domain.Enums;
using RestaurantBill.Domain.Shared;

namespace RestaurantBill.Domain.Tests.Shared;

// Paket siparişin takip kodu: 8 karakter, karışan harf/rakam yok, "K7QM-2XRP" diye gösterilir.
public class TrackingCodeTests
{
    [Fact]
    public void New_IsEightCharsFromUnambiguousAlphabet()
    {
        for (int i = 0; i < 500; i++)
        {
            string code = TrackingCode.New();
            Assert.Equal(TrackingCode.Length, code.Length);
            Assert.All(code, c => Assert.Contains(c, TrackingCode.Alphabet));
        }
        Assert.DoesNotContain('0', TrackingCode.Alphabet);
        Assert.DoesNotContain('O', TrackingCode.Alphabet);
        Assert.DoesNotContain('1', TrackingCode.Alphabet);
        Assert.DoesNotContain('I', TrackingCode.Alphabet);
        Assert.DoesNotContain('L', TrackingCode.Alphabet);
    }

    [Fact]
    public void New_IsRandom()
    {
        HashSet<string> codes = Enumerable.Range(0, 2000).Select(_ => TrackingCode.New()).ToHashSet();
        Assert.Equal(2000, codes.Count);
    }

    [Theory]
    [InlineData("K7QM-2XRP", "K7QM2XRP")]
    [InlineData(" k7qm 2xrp ", "K7QM2XRP")]
    [InlineData("k7qm2xrp", "K7QM2XRP")]
    [InlineData("K7QM–2XRP", "K7QM2XRP")]
    [InlineData("K7QM-2XR", "")]
    [InlineData("K7QM-2XRPP", "")]
    [InlineData("K0QM-2XRP", "")]
    [InlineData("", "")]
    [InlineData(null, "")]
    public void Normalize_IgnoresCaseDashAndSpaces(string? input, string expected)
        => Assert.Equal(expected, TrackingCode.Normalize(input));

    [Fact]
    public void Format_SplitsInTheMiddle() => Assert.Equal("K7QM-2XRP", TrackingCode.Format("K7QM2XRP"));

    [Fact]
    public void DeliveryOrderFactories_AssignTrackingCode()
    {
        Guid branchId = Guid.NewGuid();
        DeliveryZone zone = DeliveryZone.Create(branchId, "Moda", 20m, 100m, 40, 0);
        typeof(BaseEntity).GetProperty(nameof(BaseEntity.Id))!.SetValue(zone, Guid.NewGuid());

        DeliveryOrder delivery = DeliveryOrder.Create(branchId, 1, Guid.NewGuid(), "Ayşe", "0532 123 45 67", "Moda Cd. 1", null, null,
            zone, PaymentMethod.Nakit, null);
        DeliveryOrder pickup = DeliveryOrder.CreatePickup(branchId, 2, Guid.NewGuid(), "Ayşe", "0532 123 45 67", null, null, null);

        Assert.Equal(delivery.TrackingCode, TrackingCode.Normalize(delivery.TrackingCode));
        Assert.Equal(pickup.TrackingCode, TrackingCode.Normalize(pickup.TrackingCode));
        Assert.NotEqual(delivery.TrackingCode, pickup.TrackingCode);
    }
}

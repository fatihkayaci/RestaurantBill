using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using RestaurantBill.Application.Common.Monitoring;
using RestaurantBill.Domain.Entities;
using RestaurantBill.Domain.Entities.Platform;
using RestaurantBill.Infrastructure.Monitoring;
using RestaurantBill.Integration.Tests.Infrastructure;

namespace RestaurantBill.Integration.Tests.Features.Platform;

public class MonitoringWriterTests : IntegrationTestBase
{
    private readonly MemoryCache _cache = new(new MemoryCacheOptions());

    private static ErrorOccurrence Occurrence(string message, DateTime at, Guid? companyId = null, string? slug = null) => new(
        "backend", "error", "System.InvalidOperationException", message, message, "GET", "/api/order/{id}", 500,
        companyId, slug, "stack", "/api/order/1", "ua", "kullanıcı", "1.1.1.1", "trace", at);

    [Fact]
    public async Task SameErrorWithDifferentIds_GroupedOnce_WithHourlyCounts()
    {
        DateTime t = new(2026, 12, 1, 10, 15, 0, DateTimeKind.Utc);
        await MonitoringWriterService.WriteAsync(AppDb, _cache,
        [
            Occurrence("Order 3f2504e0-4f89-11d3-9a0c-0305e82c3301 missing", t),
            Occurrence("Order 9a1b2c3d-1111-2222-3333-444455556666 missing", t.AddMinutes(10)),
            Occurrence("Order 11111111-2222-3333-4444-555555555555 missing", t.AddHours(1))
        ], [], default);

        ErrorGroup group = await DbContext.ErrorGroups.SingleAsync();
        Assert.Equal(3, group.Count);
        Assert.Equal(t, group.FirstSeenAt);
        Assert.Equal(t.AddHours(1), group.LastSeenAt);

        List<ErrorHourlyCount> hourly = await DbContext.ErrorHourlyCounts.OrderBy(c => c.HourStart).ToListAsync();
        Assert.Equal([2, 1], hourly.Select(h => h.Count));

        // İkinci parti aynı saate eklenir; çözülmüş grup yeniden açılır.
        group.Resolve(t.AddHours(2));
        await DbContext.SaveChangesAsync();
        await MonitoringWriterService.WriteAsync(AppDb, _cache, [Occurrence("Order aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee missing", t.AddHours(1).AddMinutes(5))], [], default);

        group = await DbContext.ErrorGroups.SingleAsync();
        Assert.False(group.IsResolved);
        Assert.Equal(4, group.Count);
        Assert.Equal(2, (await DbContext.ErrorHourlyCounts.OrderBy(c => c.HourStart).LastAsync()).Count);
    }

    [Fact]
    public async Task CompanyResolvedFromSlug_SlowRequestsWritten()
    {
        User owner = User.Create("Sahip", "s@test.com", "5550000000");
        Company company = Company.Create("Lezzet Durağı", owner);
        company.Slug = "lezzet";
        DbContext.Users.Add(owner);
        DbContext.Companies.Add(company);
        await DbContext.SaveChangesAsync();

        DateTime t = DateTime.UtcNow;
        await MonitoringWriterService.WriteAsync(AppDb, _cache,
            [Occurrence("boom", t, slug: "lezzet")],
            [new SlowRequestOccurrence("GET", "/api/order", "/api/order?x=1", 2500, 200, company.Id, null, t)],
            default);

        ErrorGroup group = await DbContext.ErrorGroups.SingleAsync();
        Assert.Equal(company.Id, group.CompanyId);
        Assert.Equal("Lezzet Durağı", group.CompanyName);

        SlowRequest slow = await DbContext.SlowRequests.SingleAsync();
        Assert.Equal("Lezzet Durağı", slow.CompanyName);
        Assert.Equal(2500, slow.DurationMs);
    }
}

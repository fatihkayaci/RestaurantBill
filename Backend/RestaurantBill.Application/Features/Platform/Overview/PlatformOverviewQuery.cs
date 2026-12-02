using System.Diagnostics;
using System.Reflection;
using MediatR;
using Microsoft.EntityFrameworkCore;
using RestaurantBill.Application.DTOs.Platform;
using RestaurantBill.Application.Features.Platform.Errors;
using RestaurantBill.Application.Interfaces;
using RestaurantBill.Domain.Entities.Platform;
using RestaurantBill.Domain.Enums;

namespace RestaurantBill.Application.Features.Platform.Overview;

public sealed record PlatformOverviewQuery : IRequest<OverviewDto>;

public sealed class PlatformOverviewQueryHandler : IRequestHandler<PlatformOverviewQuery, OverviewDto>
{
    private readonly IAppDbContext _db;
    private readonly TimeProvider _clock;

    public PlatformOverviewQueryHandler(IAppDbContext db, TimeProvider clock)
    {
        _db = db;
        _clock = clock;
    }

    public async Task<OverviewDto> Handle(PlatformOverviewQuery request, CancellationToken cancellationToken)
    {
        DateTime now = _clock.GetUtcNow().UtcDateTime;
        OverviewHealthDto health = await PlatformHealth.CheckAsync(_db, now, cancellationToken);
        if (health.Database != "ok")
        {
            // Veritabanı yoksa sayılar okunamaz; panel en azından sağlık durumunu göstersin.
            return new OverviewDto(new(0, 0, 0), 0, new(0, 0, 0), new(0, 0), new(0), health,
                EmptyTrend(now), [], []);
        }

        var companies = _db.Companies.AsNoTracking().Where(c => !c.IsDeleted);
        int totalCompanies = await companies.CountAsync(cancellationToken);
        int closedCompanies = await companies.CountAsync(c => c.ClosedAt != null, cancellationToken);
        int branches = await _db.Branches.AsNoTracking().CountAsync(b => !b.IsDeleted, cancellationToken);

        DateTime in7Days = now.AddDays(7);
        var memberships = _db.Memberships.AsNoTracking().Where(m => !m.IsDeleted);
        int activeMemberships = await memberships.CountAsync(m => m.Status == MembershipStatus.Active && m.EndDate > now, cancellationToken);
        int expiring = await memberships.CountAsync(m => m.Status == MembershipStatus.Active && m.EndDate > now && m.EndDate <= in7Days, cancellationToken);
        int expired = await memberships.CountAsync(m => m.Status == MembershipStatus.Expired
            || (m.Status == MembershipStatus.Active && m.EndDate <= now), cancellationToken);

        DateTime currentHour = ErrorHourlyCount.TruncateToHour(now);
        DateTime trendStart = currentHour.AddHours(-23);
        var hourly = await _db.ErrorHourlyCounts.AsNoTracking()
            .Where(c => c.HourStart >= trendStart)
            .GroupBy(c => c.HourStart)
            .Select(g => new { Hour = g.Key, Count = g.Sum(c => c.Count) })
            .ToListAsync(cancellationToken);
        Dictionary<DateTime, int> byHour = hourly.ToDictionary(h => DateTime.SpecifyKind(h.Hour, DateTimeKind.Utc), h => h.Count);
        List<HourCountDto> trend = Enumerable.Range(0, 24)
            .Select(i => trendStart.AddHours(i))
            .Select(h => new HourCountDto(h, byHour.GetValueOrDefault(h)))
            .ToList();

        int openGroups = await _db.ErrorGroups.AsNoTracking().CountAsync(g => !g.IsResolved, cancellationToken);
        int slowLast24h = await _db.SlowRequests.AsNoTracking().CountAsync(r => r.CreatedAt >= now.AddHours(-24), cancellationToken);

        List<ExpiringMembershipDto> expiringList = await (
                from m in _db.Memberships.AsNoTracking()
                join b in _db.Branches.AsNoTracking() on m.BranchId equals b.Id
                join c in _db.Companies.AsNoTracking() on b.CompanyId equals c.Id
                where !m.IsDeleted && m.Status == MembershipStatus.Active && m.EndDate > now && m.EndDate <= in7Days
                orderby m.EndDate
                select new ExpiringMembershipDto(c.Id, c.Name, b.Id, b.BranchName, m.EndDate))
            .Take(10)
            .ToListAsync(cancellationToken);

        List<ErrorGroupDto> recentErrors = await _db.ErrorGroups.AsNoTracking()
            .Where(g => !g.IsResolved)
            .OrderByDescending(g => g.LastSeenAt)
            .Take(5)
            .Select(ErrorGroupProjection.ToDto)
            .ToListAsync(cancellationToken);

        return new OverviewDto(
            new OverviewCompaniesDto(totalCompanies, totalCompanies - closedCompanies, closedCompanies),
            branches,
            new OverviewMembershipsDto(activeMemberships, expiring, expired),
            new OverviewErrorsDto(trend.Sum(t => t.Count), openGroups),
            new OverviewSlowDto(slowLast24h),
            health,
            trend,
            expiringList,
            recentErrors);
    }

    private static List<HourCountDto> EmptyTrend(DateTime now)
    {
        DateTime start = ErrorHourlyCount.TruncateToHour(now).AddHours(-23);
        return Enumerable.Range(0, 24).Select(i => new HourCountDto(start.AddHours(i), 0)).ToList();
    }
}

public static class PlatformHealth
{
    public static async Task<OverviewHealthDto> CheckAsync(IAppDbContext db, DateTime nowUtc, CancellationToken cancellationToken)
    {
        bool dbOk;
        try
        {
            // CanConnectAsync Npgsql'de havuz dışı yeni bağlantı açar (her çağrıda ~2 sn); havuzdan SELECT 1 yeterli.
            await db.Database.ExecuteSqlRawAsync("SELECT 1", cancellationToken);
            dbOk = true;
        }
        catch (Exception)
        {
            dbOk = false;
        }

        long uptime;
        try
        {
            uptime = (long)(DateTime.Now - Process.GetCurrentProcess().StartTime).TotalSeconds;
        }
        catch (Exception)
        {
            uptime = 0;
        }

        return new OverviewHealthDto(dbOk ? "ok" : "down", Math.Max(0, uptime), Version, nowUtc);
    }

    private static readonly string? Version = (Assembly.GetEntryAssembly() ?? Assembly.GetExecutingAssembly())
        .GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion;
}

using MediatR;
using Microsoft.EntityFrameworkCore;
using RestaurantBill.Application.DTOs.Platform;
using RestaurantBill.Application.Interfaces;
using RestaurantBill.Domain.Entities.Platform;

namespace RestaurantBill.Application.Features.Platform.SlowRequests;

public sealed record SlowRequestSummaryQuery(int? Hours) : IRequest<IReadOnlyList<SlowRequestSummaryDto>>;

public sealed record SlowRequestsQuery(string? Path, int? Page, int? PageSize) : IRequest<PlatformPage<SlowRequestDto>>;

public sealed class SlowRequestSummaryQueryHandler : IRequestHandler<SlowRequestSummaryQuery, IReadOnlyList<SlowRequestSummaryDto>>
{
    private const int MaxRows = 200;

    private readonly IAppDbContext _db;
    private readonly TimeProvider _clock;

    public SlowRequestSummaryQueryHandler(IAppDbContext db, TimeProvider clock)
    {
        _db = db;
        _clock = clock;
    }

    private sealed class SummaryRow
    {
        public string Method { get; set; } = string.Empty;
        public string Path { get; set; } = string.Empty;
        public int Count { get; set; }
        public double AvgMs { get; set; }
        public double P95Ms { get; set; }
        public int MaxMs { get; set; }
        public DateTime LastSeenAt { get; set; }
    }

    public async Task<IReadOnlyList<SlowRequestSummaryDto>> Handle(SlowRequestSummaryQuery request, CancellationToken cancellationToken)
    {
        int hours = Math.Clamp(request.Hours ?? 24, 1, 24 * 30);
        DateTime since = _clock.GetUtcNow().UtcDateTime.AddHours(-hours);

        if (_db.Database.IsRelational())
        {
            // p95 için Postgres percentile_cont; gruplama tamamen veritabanında (CreatedAt indeksi).
            List<SummaryRow> rows = await _db.Database.SqlQuery<SummaryRow>($"""
                SELECT "Method", "Path", COUNT(*)::int AS "Count", AVG("DurationMs")::float8 AS "AvgMs",
                       percentile_cont(0.95) WITHIN GROUP (ORDER BY "DurationMs")::float8 AS "P95Ms",
                       MAX("DurationMs") AS "MaxMs", MAX("CreatedAt") AS "LastSeenAt"
                FROM "SlowRequests"
                WHERE "CreatedAt" >= {since}
                GROUP BY "Method", "Path"
                ORDER BY COUNT(*) DESC, MAX("DurationMs") DESC
                LIMIT {MaxRows}
                """).ToListAsync(cancellationToken);
            return rows.Select(r => new SlowRequestSummaryDto(r.Method, r.Path, r.Count, Math.Round(r.AvgMs), Math.Round(r.P95Ms), r.MaxMs,
                DateTime.SpecifyKind(r.LastSeenAt, DateTimeKind.Utc))).ToList();
        }

        // İlişkisel olmayan sağlayıcı (testler): bellekte.
        var data = await _db.SlowRequests.AsNoTracking().Where(r => r.CreatedAt >= since)
            .Select(r => new { r.Method, r.Path, r.DurationMs, r.CreatedAt }).ToListAsync(cancellationToken);
        return data.GroupBy(r => (r.Method, r.Path))
            .Select(g =>
            {
                List<int> sorted = g.Select(r => r.DurationMs).OrderBy(x => x).ToList();
                return new SlowRequestSummaryDto(g.Key.Method, g.Key.Path, sorted.Count, Math.Round(sorted.Average()),
                    Percentile(sorted, 0.95), sorted[^1], g.Max(r => r.CreatedAt));
            })
            .OrderByDescending(s => s.Count).ThenByDescending(s => s.MaxMs)
            .Take(MaxRows)
            .ToList();
    }

    // percentile_cont ile aynı: doğrusal ara değer.
    public static double Percentile(IReadOnlyList<int> sorted, double p)
    {
        if (sorted.Count == 0) return 0;
        double rank = p * (sorted.Count - 1);
        int lo = (int)Math.Floor(rank);
        int hi = (int)Math.Ceiling(rank);
        return Math.Round(sorted[lo] + (sorted[hi] - sorted[lo]) * (rank - lo));
    }
}

public sealed class SlowRequestsQueryHandler : IRequestHandler<SlowRequestsQuery, PlatformPage<SlowRequestDto>>
{
    private readonly IAppDbContext _db;

    public SlowRequestsQueryHandler(IAppDbContext db) => _db = db;

    public async Task<PlatformPage<SlowRequestDto>> Handle(SlowRequestsQuery request, CancellationToken cancellationToken)
    {
        (int page, int pageSize) = PlatformPage<SlowRequestDto>.Normalize(request.Page, request.PageSize);
        IQueryable<SlowRequest> query = _db.SlowRequests.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(request.Path))
            query = query.Where(r => r.Path == request.Path);

        int total = await query.CountAsync(cancellationToken);
        List<SlowRequestDto> items = await query
            .OrderByDescending(r => r.CreatedAt).ThenBy(r => r.Id)
            .Skip((page - 1) * pageSize).Take(pageSize)
            .Select(r => new SlowRequestDto(r.Id, r.Method, r.Path, r.RawPath, r.DurationMs, r.StatusCode, r.CompanyName, r.CreatedAt))
            .ToListAsync(cancellationToken);
        return new PlatformPage<SlowRequestDto>(items, total, page, pageSize);
    }
}

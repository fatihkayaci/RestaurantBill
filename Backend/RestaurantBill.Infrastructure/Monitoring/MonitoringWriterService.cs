using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using RestaurantBill.Application.Common.Monitoring;
using RestaurantBill.Application.Interfaces;
using RestaurantBill.Domain.Entities.Platform;

namespace RestaurantBill.Infrastructure.Monitoring;

/// <summary>
/// Hata ve yavaş istek kuyruğunu (MonitoringQueue) birkaç saniyede bir toplu olarak veritabanına yazar. İstek yolu
/// yalnızca kuyruğa ekler, beklemez. Yazma hatası yutulur (Warning) ve o parti düşer; bu iş sırasında oluşan loglar
/// kuyruğa geri dönmez (MonitoringSuppression), böylece veritabanı çökükken sonsuz döngü oluşmaz.
/// </summary>
public sealed class MonitoringWriterService : BackgroundService
{
    private static readonly TimeSpan FlushInterval = TimeSpan.FromSeconds(3);
    private const int MaxBatch = 1000;

    private readonly MonitoringQueue _queue;
    private readonly IServiceScopeFactory _scopeFactory;
    private readonly IMemoryCache _cache;
    private readonly ILogger<MonitoringWriterService> _logger;

    public MonitoringWriterService(MonitoringQueue queue, IServiceScopeFactory scopeFactory, IMemoryCache cache, ILogger<MonitoringWriterService> logger)
    {
        _queue = queue;
        _scopeFactory = scopeFactory;
        _cache = cache;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await Task.Delay(FlushInterval, stoppingToken);
            }
            catch (OperationCanceledException)
            {
                break;
            }
            await FlushAsync(CancellationToken.None);
        }

        // Kapanırken kuyrukta kalanlar.
        await FlushAsync(CancellationToken.None);
    }

    public async Task FlushAsync(CancellationToken cancellationToken)
    {
        using IDisposable _ = MonitoringSuppression.Begin();

        List<ErrorOccurrence> errors = Drain(_queue.Errors);
        List<SlowRequestOccurrence> slow = Drain(_queue.SlowRequests);
        if (errors.Count == 0 && slow.Count == 0)
            return;

        try
        {
            using IServiceScope scope = _scopeFactory.CreateScope();
            IAppDbContext db = scope.ServiceProvider.GetRequiredService<IAppDbContext>();
            await WriteAsync(db, _cache, errors, slow, cancellationToken);
        }
        catch (Exception ex)
        {
            // Error değil Warning: bu kayıt hata yakalamaya geri dönmemeli.
            _logger.LogWarning(ex, "İzleme kayıtları yazılamadı ({Errors} hata, {Slow} yavaş istek düştü).", errors.Count, slow.Count);
        }
    }

    private static List<T> Drain<T>(System.Threading.Channels.ChannelReader<T> reader)
    {
        List<T> items = [];
        while (items.Count < MaxBatch && reader.TryRead(out T? item))
            items.Add(item);
        return items;
    }

    /// <summary>Bir partiyi yazar (testlerden de çağrılır).</summary>
    public static async Task WriteAsync(IAppDbContext db, IMemoryCache cache, IReadOnlyList<ErrorOccurrence> errors,
        IReadOnlyList<SlowRequestOccurrence> slow, CancellationToken cancellationToken)
    {
        CompanyNameResolver companies = new(db, cache);
        await companies.LoadAsync(
            errors.Select(e => (e.CompanyId, e.CompanySlug)).Concat(slow.Select(s => (s.CompanyId, s.CompanySlug))),
            cancellationToken);

        if (errors.Count > 0)
            await WriteErrorsAsync(db, companies, errors, cancellationToken);

        foreach (SlowRequestOccurrence s in slow)
        {
            (Guid? companyId, string? companyName) = companies.Resolve(s.CompanyId, s.CompanySlug);
            db.SlowRequests.Add(SlowRequest.Create(s.Method, s.Path, s.RawPath, s.DurationMs, s.StatusCode, companyId, companyName, s.OccurredAt));
        }

        await db.SaveChangesAsync(cancellationToken);
    }

    private static async Task WriteErrorsAsync(IAppDbContext db, CompanyNameResolver companies, IReadOnlyList<ErrorOccurrence> errors,
        CancellationToken cancellationToken)
    {
        var withPrint = errors
            .Select(e => (Occurrence: e, Fingerprint: ErrorFingerprint.Compute(e.Source, e.ExceptionType, e.FingerprintMessage, e.Path)))
            .OrderBy(x => x.Occurrence.OccurredAt)
            .ToList();
        List<string> prints = withPrint.Select(x => x.Fingerprint).Distinct().ToList();

        Dictionary<string, ErrorGroup> groups = await db.ErrorGroups
            .Where(g => prints.Contains(g.Fingerprint))
            .ToDictionaryAsync(g => g.Fingerprint, cancellationToken);

        foreach ((ErrorOccurrence e, string print) in withPrint)
        {
            if (!groups.TryGetValue(print, out ErrorGroup? group))
            {
                group = ErrorGroup.Create(print, e.Source, e.Level, e.ExceptionType, e.Message, e.Method, e.Path, e.StatusCode, e.OccurredAt);
                db.ErrorGroups.Add(group);
                groups[print] = group;
            }

            (Guid? companyId, string? companyName) = companies.Resolve(e.CompanyId, e.CompanySlug);
            group.RecordOccurrences(1, e.OccurredAt, e.Level, e.Message, e.StatusCode, companyId, companyName,
                e.StackTrace, e.Url, e.UserAgent, e.UserName, e.Ip, e.TraceId);
        }

        // Saatlik sayaçlar.
        var buckets = withPrint
            .GroupBy(x => (Group: groups[x.Fingerprint].Id, Hour: ErrorHourlyCount.TruncateToHour(x.Occurrence.OccurredAt)))
            .Select(g => (g.Key.Group, g.Key.Hour, Count: g.Count()))
            .ToList();
        List<Guid> groupIds = buckets.Select(b => b.Group).Distinct().ToList();
        DateTime minHour = buckets.Min(b => b.Hour);
        List<ErrorHourlyCount> existing = await db.ErrorHourlyCounts
            .Where(c => groupIds.Contains(c.GroupId) && c.HourStart >= minHour)
            .ToListAsync(cancellationToken);

        foreach ((Guid groupId, DateTime hour, int count) in buckets)
        {
            ErrorHourlyCount? row = existing.FirstOrDefault(c => c.GroupId == groupId && c.HourStart == hour);
            if (row is null)
                db.ErrorHourlyCounts.Add(ErrorHourlyCount.Create(groupId, hour, count));
            else
                row.Add(count);
        }
    }

    /// <summary>Şirket kimliği ya da alt alan adından (slug) şirket adı; 10 dk bellekte.</summary>
    private sealed class CompanyNameResolver
    {
        private static readonly TimeSpan Ttl = TimeSpan.FromMinutes(10);
        private readonly IAppDbContext _db;
        private readonly IMemoryCache _cache;

        public CompanyNameResolver(IAppDbContext db, IMemoryCache cache)
        {
            _db = db;
            _cache = cache;
        }

        public async Task LoadAsync(IEnumerable<(Guid? Id, string? Slug)> keys, CancellationToken cancellationToken)
        {
            List<(Guid? Id, string? Slug)> list = keys.ToList();
            List<Guid> ids = list.Where(k => k.Id is { } id && id != Guid.Empty).Select(k => k.Id!.Value).Distinct()
                .Where(id => !_cache.TryGetValue(IdKey(id), out _)).ToList();
            List<string> slugs = list.Where(k => (k.Id is null || k.Id == Guid.Empty) && !string.IsNullOrWhiteSpace(k.Slug))
                .Select(k => k.Slug!.ToLowerInvariant()).Distinct()
                .Where(s => !_cache.TryGetValue(SlugKey(s), out _)).ToList();
            if (ids.Count == 0 && slugs.Count == 0)
                return;

            var found = await _db.Companies.AsNoTracking()
                .Where(c => ids.Contains(c.Id) || slugs.Contains(c.Slug))
                .Select(c => new { c.Id, c.Name, c.Slug })
                .ToListAsync(cancellationToken);

            foreach (Guid id in ids)
            {
                var c = found.FirstOrDefault(x => x.Id == id);
                _cache.Set(IdKey(id), c is null ? null : new Entry(c.Id, c.Name), Ttl);
            }
            foreach (string slug in slugs)
            {
                var c = found.FirstOrDefault(x => string.Equals(x.Slug, slug, StringComparison.OrdinalIgnoreCase));
                _cache.Set(SlugKey(slug), c is null ? null : new Entry(c.Id, c.Name), Ttl);
            }
        }

        public (Guid? Id, string? Name) Resolve(Guid? id, string? slug)
        {
            Entry? entry = null;
            if (id is { } cid && cid != Guid.Empty)
                entry = _cache.Get<Entry>(IdKey(cid));
            else if (!string.IsNullOrWhiteSpace(slug))
                entry = _cache.Get<Entry>(SlugKey(slug.ToLowerInvariant()));
            return entry is null ? (null, null) : (entry.Id, entry.Name);
        }

        private static string IdKey(Guid id) => $"monitoring-company:id:{id}";
        private static string SlugKey(string slug) => $"monitoring-company:slug:{slug}";

        private sealed record Entry(Guid Id, string Name);
    }
}

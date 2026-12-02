using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using RestaurantBill.Application.Interfaces;

namespace RestaurantBill.Infrastructure.Monitoring;

/// <summary>
/// Günlük temizlik (RefreshTokenCleanupService deseni): 30 günden eski yavaş istekler, 90 günden eski saatlik hata
/// sayaçları ve süresi 30 günden önce bitmiş/kapatılmış platform oturumları silinir.
/// </summary>
public sealed class MonitoringCleanupService : BackgroundService
{
    private static readonly TimeSpan Interval = TimeSpan.FromHours(24);

    private readonly IServiceScopeFactory _scopeFactory;
    private readonly ILogger<MonitoringCleanupService> _logger;
    private readonly int _slowRetentionDays;
    private readonly int _errorCountRetentionDays;

    public MonitoringCleanupService(IServiceScopeFactory scopeFactory, ILogger<MonitoringCleanupService> logger, IConfiguration configuration)
    {
        _scopeFactory = scopeFactory;
        _logger = logger;
        _slowRetentionDays = configuration.GetValue<int?>("Monitoring:SlowRequestRetentionDays") ?? 30;
        _errorCountRetentionDays = configuration.GetValue<int?>("Monitoring:ErrorCountRetentionDays") ?? 90;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using PeriodicTimer timer = new(Interval);
        try
        {
            do
            {
                await CleanupAsync(stoppingToken);
            }
            while (await timer.WaitForNextTickAsync(stoppingToken));
        }
        catch (OperationCanceledException)
        {
        }
    }

    private async Task CleanupAsync(CancellationToken cancellationToken)
    {
        try
        {
            using IServiceScope scope = _scopeFactory.CreateScope();
            IAppDbContext db = scope.ServiceProvider.GetRequiredService<IAppDbContext>();
            DateTime now = DateTime.UtcNow;

            DateTime slowCutoff = now.AddDays(-_slowRetentionDays);
            int slow = await db.SlowRequests.Where(r => r.CreatedAt < slowCutoff).ExecuteDeleteAsync(cancellationToken);

            DateTime countCutoff = now.AddDays(-_errorCountRetentionDays);
            int counts = await db.ErrorHourlyCounts.Where(c => c.HourStart < countCutoff).ExecuteDeleteAsync(cancellationToken);

            DateTime sessionCutoff = now.AddDays(-30);
            int sessions = await db.PlatformAdminSessions
                .Where(s => s.ExpiresAt < sessionCutoff || (s.RevokedAt != null && s.RevokedAt < sessionCutoff))
                .ExecuteDeleteAsync(cancellationToken);

            if (slow + counts + sessions > 0)
                _logger.LogInformation("İzleme temizliği: {Slow} yavaş istek, {Counts} hata sayacı, {Sessions} eski platform oturumu silindi.",
                    slow, counts, sessions);
        }
        catch (OperationCanceledException)
        {
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "İzleme temizliği sırasında hata oluştu.");
        }
    }
}

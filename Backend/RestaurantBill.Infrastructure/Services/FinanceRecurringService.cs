using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using RestaurantBill.Application.Features.Finance;

namespace RestaurantBill.Infrastructure.Services;

/// <summary>
/// Gelir & Gider tekrarlayan kalemleri: bütün şubelerde bugüne kadar vadesi gelmiş vadeleri üretir (sabit tutarlı →
/// kayıt, değişken → bekleyen). Her tanım günde bir kez işlenir (GeneratedThrough); saatlik tik, şubelerin farklı gün
/// sonu saati / saat dilimine göre günün dönüşünü gün içinde yakalar ve sunucu kapalıyken kaçan günleri ilk tikte
/// tamamlar (DayEndCloseService gerekçesi). Gelir & Gider sayfası açılınca aynı üretim o şube için de çalışır.
/// </summary>
public sealed class FinanceRecurringService : BackgroundService
{
    private static readonly TimeSpan Interval = TimeSpan.FromHours(1);

    private readonly IServiceScopeFactory _scopeFactory;
    private readonly ILogger<FinanceRecurringService> _logger;

    public FinanceRecurringService(IServiceScopeFactory scopeFactory, ILogger<FinanceRecurringService> logger)
    {
        _scopeFactory = scopeFactory;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using PeriodicTimer timer = new(Interval);
        try
        {
            do
            {
                await RunAsync(stoppingToken);
            }
            while (await timer.WaitForNextTickAsync(stoppingToken));
        }
        catch (OperationCanceledException)
        {
        }
    }

    private async Task RunAsync(CancellationToken cancellationToken)
    {
        try
        {
            using IServiceScope scope = _scopeFactory.CreateScope();
            FinanceRecurringGenerator generator = scope.ServiceProvider.GetRequiredService<FinanceRecurringGenerator>();
            int count = await generator.GenerateAllAsync(cancellationToken);
            if (count > 0)
                _logger.LogInformation("Tekrarlayan gelir/gider: {Count} vade üretildi.", count);
        }
        catch (OperationCanceledException)
        {
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Tekrarlayan gelir/gider üretimi sırasında hata oluştu.");
        }
    }
}

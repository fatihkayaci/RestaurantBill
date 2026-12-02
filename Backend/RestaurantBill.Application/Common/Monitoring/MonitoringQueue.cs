using System.Runtime.CompilerServices;
using System.Threading.Channels;

namespace RestaurantBill.Application.Common.Monitoring;

/// <summary>Kuyruğa düşen tek bir hata görülüşü. Şirket adı yazıcıda (arka planda) çözülür.</summary>
public sealed record ErrorOccurrence(
    string Source,
    string Level,
    string? ExceptionType,
    string Message,
    string FingerprintMessage,
    string? Method,
    string? Path,
    int? StatusCode,
    Guid? CompanyId,
    string? CompanySlug,
    string? StackTrace,
    string? Url,
    string? UserAgent,
    string? UserName,
    string? Ip,
    string? TraceId,
    DateTime OccurredAt);

public sealed record SlowRequestOccurrence(
    string Method,
    string Path,
    string RawPath,
    int DurationMs,
    int StatusCode,
    Guid? CompanyId,
    string? CompanySlug,
    DateTime OccurredAt);

/// <summary>
/// Hata ve yavaş istek kayıtlarının sınırlı kuyruğu (tek örnek). İstek yolu yalnızca kuyruğa yazar (beklemez); dolu
/// kuyrukta en eski kayıt düşer. Arka plan işi (MonitoringWriterService) toplu olarak veritabanına yazar.
/// </summary>
public sealed class MonitoringQueue
{
    public const int Capacity = 5000;

    private readonly Channel<ErrorOccurrence> _errors = Channel.CreateBounded<ErrorOccurrence>(
        new BoundedChannelOptions(Capacity) { FullMode = BoundedChannelFullMode.DropOldest, SingleReader = true });

    private readonly Channel<SlowRequestOccurrence> _slow = Channel.CreateBounded<SlowRequestOccurrence>(
        new BoundedChannelOptions(Capacity) { FullMode = BoundedChannelFullMode.DropOldest, SingleReader = true });

    // Middleware'in kaydettiği istisna Serilog sink'inde ikinci kez sayılmasın.
    private static readonly ConditionalWeakTable<Exception, object> Captured = new();

    public ChannelReader<ErrorOccurrence> Errors => _errors.Reader;
    public ChannelReader<SlowRequestOccurrence> SlowRequests => _slow.Reader;

    public void Enqueue(ErrorOccurrence occurrence) => _errors.Writer.TryWrite(occurrence);
    public void Enqueue(SlowRequestOccurrence occurrence) => _slow.Writer.TryWrite(occurrence);

    public static void MarkCaptured(Exception exception) => Captured.AddOrUpdate(exception, Captured);
    public static bool IsCaptured(Exception exception) => Captured.TryGetValue(exception, out _);
}

/// <summary>
/// Yazıcı veritabanına yazarken oluşan loglar (EF hataları dahil) tekrar kuyruğa düşmesin: sonsuz döngü kesilir.
/// </summary>
public static class MonitoringSuppression
{
    private static readonly AsyncLocal<bool> Suppressed = new();

    public static bool IsSuppressed => Suppressed.Value;

    public static IDisposable Begin()
    {
        Suppressed.Value = true;
        return new Scope();
    }

    private sealed class Scope : IDisposable
    {
        public void Dispose() => Suppressed.Value = false;
    }
}

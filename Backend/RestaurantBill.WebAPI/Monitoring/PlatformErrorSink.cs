using RestaurantBill.Application.Common.Monitoring;
using Serilog.Core;
using Serilog.Events;

namespace RestaurantBill.WebAPI.Monitoring;

/// <summary>
/// Serilog sink'i (Error ve üstü): arka plan işlerinin ve uygulama kodunun hata loglarını platform paneline düşürür.
/// - ExceptionMiddleware'in yakaladığı istisna burada ikinci kez sayılmaz (MonitoringQueue.IsCaptured).
/// - İstek içindeyken yalnızca RestaurantBill.* kaynakları alınır (framework/EF/istek logları zaten middleware'de).
/// - EF Core logları hiç alınmaz: hata uygulama koduna istisna olarak ulaşır ve orada kaydedilir.
/// - Yazıcının kendi işi sırasında (MonitoringSuppression) hiçbir şey alınmaz: veritabanı çökükken sonsuz döngü yok.
/// Sink asla istisna fırlatmaz.
/// </summary>
public sealed class PlatformErrorSink : ILogEventSink
{
    private const string MiddlewareSource = "RestaurantBill.WebAPI.Middlewares.ExceptionMiddleware";
    private const string WriterSource = "RestaurantBill.Infrastructure.Monitoring";

    private readonly MonitoringQueue _queue;
    private readonly IHttpContextAccessor _httpContextAccessor;

    public PlatformErrorSink(MonitoringQueue queue, IHttpContextAccessor httpContextAccessor)
    {
        _queue = queue;
        _httpContextAccessor = httpContextAccessor;
    }

    public void Emit(LogEvent logEvent)
    {
        try
        {
            if (logEvent.Level < LogEventLevel.Error || MonitoringSuppression.IsSuppressed)
                return;

            string? sourceContext = logEvent.Properties.TryGetValue("SourceContext", out LogEventPropertyValue? value)
                && value is ScalarValue { Value: string s } ? s : null;

            if (sourceContext is not null
                && (sourceContext.StartsWith("Microsoft.EntityFrameworkCore", StringComparison.Ordinal)
                    || sourceContext.StartsWith(WriterSource, StringComparison.Ordinal)))
                return;

            Exception? exception = logEvent.Exception;
            if (exception is not null && MonitoringQueue.IsCaptured(exception))
                return;

            HttpContext? http = _httpContextAccessor.HttpContext;
            if (http is not null
                && (sourceContext is null
                    || !sourceContext.StartsWith("RestaurantBill.", StringComparison.Ordinal)
                    || sourceContext.StartsWith(MiddlewareSource, StringComparison.Ordinal)))
                return;

            if (exception is not null)
                MonitoringQueue.MarkCaptured(exception);

            string rendered = logEvent.RenderMessage();
            string message = exception is null ? rendered : $"{rendered} — {exception.Message}";
            string fingerprintMessage = $"{sourceContext}: {logEvent.MessageTemplate.Text} {exception?.GetType().FullName} {exception?.Message}";

            _queue.Enqueue(new ErrorOccurrence(
                Source: http is null ? "job" : "backend",
                Level: logEvent.Level == LogEventLevel.Fatal ? "fatal" : "error",
                ExceptionType: exception?.GetType().FullName,
                Message: message,
                FingerprintMessage: fingerprintMessage,
                Method: http?.Request.Method,
                Path: http is null ? null : RequestMonitoringContext.RouteTemplate(http),
                StatusCode: null,
                CompanyId: http is null ? null : RequestMonitoringContext.CompanyId(http),
                CompanySlug: http is null ? null : RequestMonitoringContext.CompanySlug(http),
                StackTrace: exception?.ToString() ?? sourceContext,
                Url: http is null ? null : http.Request.Path.Value + http.Request.QueryString.Value,
                UserAgent: http?.Request.Headers.UserAgent.FirstOrDefault(),
                UserName: http is null ? null : RequestMonitoringContext.UserName(http),
                Ip: http is null ? null : RequestMonitoringContext.ClientIp(http),
                TraceId: http is null ? null : RequestMonitoringContext.TraceId(http),
                OccurredAt: logEvent.Timestamp.UtcDateTime));
        }
        catch
        {
            // Sink kendi hatasını yutar.
        }
    }
}

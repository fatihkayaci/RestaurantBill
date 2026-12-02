using System.Diagnostics;
using RestaurantBill.Application.Common.Monitoring;

namespace RestaurantBill.WebAPI.Monitoring;

/// <summary>
/// Eşiği (Monitoring:SlowRequestThresholdMs, varsayılan 2000) aşan istekleri kuyruğa yazar; veritabanına arka plan
/// işi toplu yazar, istek beklemez. Platform uçları, hub'lar ve /health hariç.
/// </summary>
public class SlowRequestMiddleware
{
    private readonly RequestDelegate _next;
    private readonly MonitoringQueue _queue;
    private readonly int _thresholdMs;

    public SlowRequestMiddleware(RequestDelegate next, MonitoringQueue queue, IConfiguration configuration)
    {
        _next = next;
        _queue = queue;
        _thresholdMs = Math.Max(1, configuration.GetValue<int?>("Monitoring:SlowRequestThresholdMs") ?? 2000);
    }

    public async Task InvokeAsync(HttpContext context)
    {
        if (RequestMonitoringContext.IsExcludedFromSlowTracking(context.Request.Path) || context.WebSockets.IsWebSocketRequest)
        {
            await _next(context);
            return;
        }

        long start = Stopwatch.GetTimestamp();
        try
        {
            await _next(context);
        }
        finally
        {
            int elapsedMs = (int)Stopwatch.GetElapsedTime(start).TotalMilliseconds;
            if (elapsedMs >= _thresholdMs)
                TryEnqueue(context, elapsedMs);
        }
    }

    private void TryEnqueue(HttpContext context, int elapsedMs)
    {
        try
        {
            string rawPath = context.Request.Path.Value ?? "/";
            string path = RequestMonitoringContext.RouteTemplate(context) ?? ErrorFingerprint.NormalizePath(rawPath) ?? rawPath;
            Guid? companyId = RequestMonitoringContext.CompanyId(context);
            _queue.Enqueue(new SlowRequestOccurrence(
                context.Request.Method, path, rawPath + context.Request.QueryString.Value, elapsedMs, context.Response.StatusCode,
                companyId, companyId is null ? RequestMonitoringContext.CompanySlug(context) : null, DateTime.UtcNow));
        }
        catch
        {
            // İzleme isteği asla bozmamalı.
        }
    }
}

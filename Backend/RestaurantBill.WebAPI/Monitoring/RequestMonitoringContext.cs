using System.Diagnostics;
using System.Security.Claims;
using Microsoft.AspNetCore.Routing;

namespace RestaurantBill.WebAPI.Monitoring;

/// <summary>Hata/yavaş istek kaydı için istekten okunan bilgiler (rota şablonu, şirket, kullanıcı, IP...).</summary>
public static class RequestMonitoringContext
{
    private static readonly HashSet<string> NonTenantLabels = new(StringComparer.OrdinalIgnoreCase)
    {
        "www", "api", "app", "admin", "panel", "platform", "localhost"
    };

    /// <summary>Rota şablonu (ör. /api/order/{id}); eşleşme yoksa null.</summary>
    public static string? RouteTemplate(HttpContext context)
    {
        string? raw = (context.GetEndpoint() as RouteEndpoint)?.RoutePattern.RawText;
        if (string.IsNullOrWhiteSpace(raw))
            return null;
        return "/" + raw.TrimStart('/').ToLowerInvariant();
    }

    /// <summary>Restoran token'ındaki şirket; yoksa null.</summary>
    public static Guid? CompanyId(HttpContext context)
        => Guid.TryParse(context.User.FindFirst("CompanyId")?.Value, out Guid id) && id != Guid.Empty ? id : null;

    /// <summary>X-Restaurant-Slug başlığı ya da Host'un alt alan adı.</summary>
    public static string? CompanySlug(HttpContext context)
    {
        string? header = context.Request.Headers["X-Restaurant-Slug"].FirstOrDefault();
        if (!string.IsNullOrWhiteSpace(header))
            return header.Trim();
        return SlugFromHost(context.Request.Host.Host);
    }

    public static string? SlugFromHost(string? host)
    {
        if (string.IsNullOrWhiteSpace(host))
            return null;
        string[] labels = host.Split('.');
        if (labels.Length < 3 || System.Net.IPAddress.TryParse(host, out _))
            return null;
        string first = labels[0];
        return NonTenantLabels.Contains(first) ? null : first.ToLowerInvariant();
    }

    public static string? UserName(HttpContext context)
        => context.User.FindFirst("FullName")?.Value ?? context.User.FindFirst(ClaimTypes.Name)?.Value;

    public static string? ClientIp(HttpContext context)
    {
        string? forwarded = context.Request.Headers["X-Forwarded-For"].FirstOrDefault()?.Split(',')[0].Trim();
        return !string.IsNullOrWhiteSpace(forwarded) ? forwarded : context.Connection.RemoteIpAddress?.ToString();
    }

    public static string TraceId(HttpContext context) => Activity.Current?.TraceId.ToString() ?? context.TraceIdentifier;

    /// <summary>Platform paneli, SignalR hub'ları, sağlık kontrolü ve API belgeleri izlenmez.</summary>
    public static bool IsExcludedFromSlowTracking(PathString path)
    {
        if (path.StartsWithSegments("/api/platform") || path.StartsWithSegments("/health")
            || path.StartsWithSegments("/swagger") || path.StartsWithSegments("/scalar"))
            return true;
        string value = path.Value ?? string.Empty;
        int second = value.IndexOf('/', 1);
        string firstSegment = second < 0 ? value : value[..second];
        return firstSegment.EndsWith("-hub", StringComparison.OrdinalIgnoreCase);
    }
}

namespace RestaurantBill.Domain.Entities.Platform;

/// <summary>Eşiği (Monitoring:SlowRequestThresholdMs) aşan bir HTTP isteği. 30 günden eskiler silinir.</summary>
public class SlowRequest : BaseEntity
{
    public string Method { get; private set; } = string.Empty;
    /// <summary>Rota şablonu (ör. /api/order/{id}); eşleşmeyen istekte ham yol.</summary>
    public string Path { get; private set; } = string.Empty;
    public string RawPath { get; private set; } = string.Empty;
    public int DurationMs { get; private set; }
    public int StatusCode { get; private set; }
    public Guid? CompanyId { get; private set; }
    public string? CompanyName { get; private set; }

    protected SlowRequest() { }

    public static SlowRequest Create(string method, string path, string rawPath, int durationMs, int statusCode,
        Guid? companyId, string? companyName, DateTime occurredAtUtc)
    {
        SlowRequest request = new()
        {
            Method = Trim(method, 16)!,
            Path = Trim(path, 500)!,
            RawPath = Trim(rawPath, 1000)!,
            DurationMs = durationMs,
            StatusCode = statusCode,
            CompanyId = companyId,
            CompanyName = Trim(companyName, 300)
        };
        request.CreatedAt = occurredAtUtc;
        return request;
    }

    private static string? Trim(string? value, int max)
        => string.IsNullOrEmpty(value) ? value : value.Length > max ? value[..max] : value;
}

namespace RestaurantBill.Domain.Entities.Platform;

/// <summary>
/// Aynı hatanın tekrarları tek satırda toplanır: parmak izi = kaynak + istisna tipi + normalleştirilmiş mesaj + rota
/// şablonu. Her görülüşte sayaç artar, "son" alanları güncellenir; çözülmüş grup tekrar görülürse kendiliğinden açılır.
/// </summary>
public class ErrorGroup : BaseEntity
{
    public string Fingerprint { get; private set; } = string.Empty;
    /// <summary>"backend" | "frontend" | "job"</summary>
    public string Source { get; private set; } = string.Empty;
    /// <summary>"error" | "fatal"</summary>
    public string Level { get; private set; } = "error";
    public string? ExceptionType { get; private set; }
    public string Message { get; private set; } = string.Empty;
    public string? Method { get; private set; }
    public string? Path { get; private set; }
    public int? StatusCode { get; private set; }
    public Guid? CompanyId { get; private set; }
    public string? CompanyName { get; private set; }
    public long Count { get; private set; }
    public DateTime FirstSeenAt { get; private set; }
    public DateTime LastSeenAt { get; private set; }
    public bool IsResolved { get; private set; }
    public DateTime? ResolvedAt { get; private set; }
    public string? StackTrace { get; private set; }
    public string? LastUrl { get; private set; }
    public string? LastUserAgent { get; private set; }
    public string? LastUserName { get; private set; }
    public string? LastIp { get; private set; }
    public string? LastTraceId { get; private set; }

    protected ErrorGroup() { }

    public static ErrorGroup Create(string fingerprint, string source, string level, string? exceptionType, string message,
        string? method, string? path, int? statusCode, DateTime seenAtUtc)
    {
        return new ErrorGroup
        {
            Fingerprint = fingerprint,
            Source = source,
            Level = level,
            ExceptionType = Trim(exceptionType, 300),
            Message = Trim(message, 2000) ?? string.Empty,
            Method = Trim(method, 16),
            Path = Trim(path, 500),
            StatusCode = statusCode,
            Count = 0,
            FirstSeenAt = seenAtUtc,
            LastSeenAt = seenAtUtc
        };
    }

    /// <summary>Yeni görülüş(ler)i işler. Çözülmüş grup yeniden açılır.</summary>
    public void RecordOccurrences(int count, DateTime seenAtUtc, string level, string message, int? statusCode,
        Guid? companyId, string? companyName, string? stackTrace, string? url, string? userAgent, string? userName,
        string? ip, string? traceId)
    {
        Count += Math.Max(1, count);
        if (seenAtUtc < FirstSeenAt) FirstSeenAt = seenAtUtc;
        if (seenAtUtc >= LastSeenAt || Count == count)
        {
            LastSeenAt = seenAtUtc;
            // "fatal" bir kez görüldüyse grup fatal kalır.
            if (level == "fatal") Level = "fatal";
            Message = Trim(message, 2000) ?? Message;
            StatusCode = statusCode ?? StatusCode;
            if (companyId is not null)
            {
                CompanyId = companyId;
                CompanyName = Trim(companyName, 300);
            }
            StackTrace = Trim(stackTrace, 16000) ?? StackTrace;
            LastUrl = Trim(url, 1000);
            LastUserAgent = Trim(userAgent, 512);
            LastUserName = Trim(userName, 200);
            LastIp = Trim(ip, 64);
            LastTraceId = Trim(traceId, 128);
        }

        if (IsResolved)
        {
            IsResolved = false;
            ResolvedAt = null;
        }
    }

    public void Resolve(DateTime nowUtc)
    {
        IsResolved = true;
        ResolvedAt = nowUtc;
    }

    public void Reopen()
    {
        IsResolved = false;
        ResolvedAt = null;
    }

    private static string? Trim(string? value, int max)
        => string.IsNullOrEmpty(value) ? value : value.Length > max ? value[..max] : value;
}

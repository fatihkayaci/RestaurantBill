using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using RestaurantBill.Application.Common.Monitoring;
using RestaurantBill.WebAPI.Monitoring;

namespace RestaurantBill.WebAPI.Controllers;

/// <summary>
/// Tarayıcı hataları (anonim, IP başına dakikada 20). Platform paneline "frontend" kaynağıyla düşer. Şirket, oturum
/// varsa restoran token'ından, yoksa sayfa adresinin alt alan adından çözülür.
/// </summary>
[ApiController]
[AllowAnonymous]
[Route("api/client-errors")]
public partial class ClientErrorsController : ControllerBase
{
    private readonly MonitoringQueue _queue;

    public ClientErrorsController(MonitoringQueue queue)
    {
        _queue = queue;
    }

    public sealed record ClientErrorRequest(string? Message, string? Stack, string? ComponentStack, string? Url, string? UserAgent);

    [GeneratedRegex(@"^\s*([A-Za-z_$][\w$]*(?:Error|Exception))\b")]
    private static partial Regex ErrorTypeRegex();

    [HttpPost]
    [EnableRateLimiting("client-errors")]
    public IActionResult Report([FromBody] ClientErrorRequest request)
    {
        string message = Truncate(request.Message, 1000) ?? string.Empty;
        if (string.IsNullOrWhiteSpace(message))
            return NoContent();

        string? stack = Truncate(request.Stack, 8000);
        string? componentStack = Truncate(request.ComponentStack, 8000);
        string? fullStack = componentStack is null ? stack : Truncate($"{stack}\n\nComponent stack:{componentStack}", 16000);
        string? url = Truncate(request.Url, 1000);

        string? pagePath = null;
        string? slug = null;
        if (Uri.TryCreate(url, UriKind.Absolute, out Uri? uri))
        {
            pagePath = ErrorFingerprint.NormalizePath(uri.AbsolutePath);
            slug = RequestMonitoringContext.SlugFromHost(uri.Host);
        }
        Guid? companyId = RequestMonitoringContext.CompanyId(HttpContext);
        slug ??= Request.Headers["X-Restaurant-Slug"].FirstOrDefault();

        Match typeMatch = ErrorTypeRegex().Match(message);
        string? exceptionType = typeMatch.Success ? typeMatch.Groups[1].Value : null;

        _queue.Enqueue(new ErrorOccurrence(
            Source: "frontend",
            Level: "error",
            ExceptionType: exceptionType,
            Message: message,
            FingerprintMessage: message,
            Method: null,
            Path: pagePath,
            StatusCode: null,
            CompanyId: companyId,
            CompanySlug: companyId is null ? slug : null,
            StackTrace: fullStack,
            Url: url,
            UserAgent: Truncate(request.UserAgent ?? Request.Headers.UserAgent.FirstOrDefault(), 512),
            UserName: RequestMonitoringContext.UserName(HttpContext),
            Ip: RequestMonitoringContext.ClientIp(HttpContext),
            TraceId: null,
            OccurredAt: DateTime.UtcNow));

        return NoContent();
    }

    private static string? Truncate(string? value, int max)
        => string.IsNullOrEmpty(value) ? null : value.Length > max ? value[..max] : value;
}

using System.Net;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using RestaurantBill.Application.Common.Monitoring;
using RestaurantBill.Domain.Exceptions;
using RestaurantBill.WebAPI.Monitoring;
namespace RestaurantBill.WebAPI.Middlewares;

public class ExceptionMiddleware
{
    private readonly RequestDelegate _next;
    private readonly ILogger<ExceptionMiddleware> _logger;
    private readonly MonitoringQueue _monitoring;

    public ExceptionMiddleware(RequestDelegate next, ILogger<ExceptionMiddleware> logger, MonitoringQueue monitoring)
    {
        _next = next;
        _logger = logger;
        _monitoring = monitoring;
    }

    public async Task InvokeAsync(HttpContext httpContext)
    {
        try
        {
            await _next(httpContext);
        }
        catch (DomainException ex)
        {
            _logger.LogWarning(ex, "İş kuralı ihlali: {ErrorMessage}", ex.Message);
            await HandleExceptionAsync(httpContext, ex);
        }
        catch (DbUpdateConcurrencyException ex)
        {
            _logger.LogWarning(ex, "Eşzamanlı güncelleme çakışması: {Path}", httpContext.Request.Path);
            await HandleExceptionAsync(httpContext, ex);
        }
        catch (BaseException ex) when (ex.StatusCode < 500)
        {
            // 4xx (bulunamadı, doğrulama, platform girişi 401/423...): normal iş akışı, hata panosuna düşmez.
            _logger.LogWarning("İstek reddedildi ({StatusCode}): {ErrorMessage}", ex.StatusCode, ex.Message);
            await HandleExceptionAsync(httpContext, ex);
        }
        catch (Exception ex)
        {
            CaptureServerError(httpContext, ex);
            _logger.LogError(ex, "Sistemde feci bir patlama oldu: {ErrorMessage}", ex.Message);
            await HandleExceptionAsync(httpContext, ex);
        }
    }

    // 500'ler platform panelinin hata listesine (kuyruk üzerinden, beklemeden) yazılır. İstemci isteği iptal ettiyse
    // (bağlantı koptu) hata sayılmaz.
    private void CaptureServerError(HttpContext context, Exception exception)
    {
        try
        {
            if (context.RequestAborted.IsCancellationRequested && exception is OperationCanceledException)
                return;
            if (MonitoringQueue.IsCaptured(exception))
                return;
            MonitoringQueue.MarkCaptured(exception);

            Guid? companyId = RequestMonitoringContext.CompanyId(context);
            string? template = RequestMonitoringContext.RouteTemplate(context);
            string rawPath = context.Request.Path.Value ?? "/";
            _monitoring.Enqueue(new ErrorOccurrence(
                Source: "backend",
                Level: "error",
                ExceptionType: exception.GetType().FullName,
                Message: exception.Message,
                FingerprintMessage: exception.Message,
                Method: context.Request.Method,
                Path: template ?? ErrorFingerprint.NormalizePath(rawPath),
                StatusCode: 500,
                CompanyId: companyId,
                CompanySlug: companyId is null ? RequestMonitoringContext.CompanySlug(context) : null,
                StackTrace: exception.ToString(),
                Url: rawPath + context.Request.QueryString.Value,
                UserAgent: context.Request.Headers.UserAgent.FirstOrDefault(),
                UserName: RequestMonitoringContext.UserName(context),
                Ip: RequestMonitoringContext.ClientIp(context),
                TraceId: RequestMonitoringContext.TraceId(context),
                OccurredAt: DateTime.UtcNow));
        }
        catch
        {
            // İzleme hiçbir zaman asıl yanıtı bozmamalı.
        }
    }

    private static Task HandleExceptionAsync(HttpContext context, Exception exception)
    {
        context.Response.ContentType = "application/json";
        
        int statusCode = (int)HttpStatusCode.InternalServerError;
        string message = "Sunucu tarafında beklenmeyen bir hata oluştu.";
        object? errors = null;
        
        if (exception is BaseException baseEx)
        {
            statusCode = baseEx.StatusCode;
            message = baseEx.Message;
        }
        else if (exception is DomainException domainEx)
        {
            statusCode = (int)HttpStatusCode.BadRequest;
            message = domainEx.Message;
        }
        else if (exception is DbUpdateConcurrencyException)
        {
            statusCode = (int)HttpStatusCode.Conflict;
            message = "Bu kayıt siz işlem yaparken başka biri tarafından değiştirildi. Lütfen sayfayı yenileyip tekrar deneyin.";
        }

        context.Response.StatusCode = statusCode;

        var responseModel = new 
        {
            StatusCode = statusCode,
            Message = message,
            Errors = errors
        };

        var options = new JsonSerializerOptions 
        { 
            PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
            DefaultIgnoreCondition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull 
        };

        var result = JsonSerializer.Serialize(responseModel, options);

        return context.Response.WriteAsync(result);
    }
}
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using RestaurantBill.Application.Common.Platform;
using RestaurantBill.WebAPI.Services;

namespace RestaurantBill.WebAPI.Controllers.Platform;

/// <summary>Platform paneli uçlarının tabanı: yalnızca "Platform" şemasının token'ı geçer (restoran token'ı 401).</summary>
[ApiController]
[Authorize(AuthenticationSchemes = PlatformAuthOptions.Scheme)]
public abstract class PlatformControllerBase : ControllerBase
{
    protected Guid AdminId => Guid.TryParse(User.FindFirst(ClaimTypes.NameIdentifier)?.Value, out Guid id) ? id : Guid.Empty;
    protected Guid SessionId => Guid.TryParse(User.FindFirst(PlatformTokenService.SessionClaim)?.Value, out Guid id) ? id : Guid.Empty;

    /// <summary>nginx arkasında: önce X-Forwarded-For'un ilk adresi (ClientInfoService ile aynı kural).</summary>
    protected string? ClientIp
    {
        get
        {
            string? forwarded = Request.Headers["X-Forwarded-For"].FirstOrDefault()?.Split(',')[0].Trim();
            string? ip = !string.IsNullOrWhiteSpace(forwarded) ? forwarded : HttpContext.Connection.RemoteIpAddress?.ToString();
            return ip is { Length: > 64 } ? ip[..64] : ip;
        }
    }

    protected string? UserAgent => Request.Headers.UserAgent.FirstOrDefault();

    protected PlatformActor Actor => new(AdminId, User.FindFirst(ClaimTypes.Name)?.Value ?? "?", SessionId, ClientIp, UserAgent);
}

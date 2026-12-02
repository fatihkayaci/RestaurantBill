using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using RestaurantBill.Application.DTOs.Platform;
using RestaurantBill.Application.Features.Platform.Auth;

namespace RestaurantBill.WebAPI.Controllers.Platform;

[Route("api/platform/auth")]
public class PlatformAuthController : PlatformControllerBase
{
    public const string RefreshCookieName = "rb_platform_rt";
    public const string RefreshCookiePath = "/api/platform/auth";

    private readonly IMediator _mediator;

    public PlatformAuthController(IMediator mediator)
    {
        _mediator = mediator;
    }

    public sealed record LoginRequest(string Email, string Password);
    public sealed record ChallengeRequest(string ChallengeToken);
    public sealed record VerifyRequest(string ChallengeToken, string? Code, string? RecoveryCode);
    public sealed record ChangePasswordRequest(string CurrentPassword, string NewPassword);
    public sealed record CodeRequest(string Code);

    /// <summary>1. adım: e-posta + şifre → 2FA bileti. Hatalı: 401, kilitli: 423.</summary>
    [AllowAnonymous]
    [EnableRateLimiting("platform-auth")]
    [HttpPost("login")]
    public async Task<ActionResult<LoginChallengeDto>> Login([FromBody] LoginRequest request, CancellationToken cancellationToken)
        => Ok(await _mediator.Send(new PlatformLoginCommand(request.Email, request.Password, ClientIp, UserAgent), cancellationToken));

    /// <summary>2FA kurulumu (ilk giriş): otpauth adresi ve elle girilecek anahtar.</summary>
    [AllowAnonymous]
    [EnableRateLimiting("platform-auth")]
    [HttpPost("2fa/setup")]
    public async Task<ActionResult<TwoFactorSetupDto>> Setup([FromBody] ChallengeRequest request, CancellationToken cancellationToken)
        => Ok(await _mediator.Send(new PlatformTwoFactorSetupCommand(request.ChallengeToken), cancellationToken));

    /// <summary>2. adım: TOTP ya da kurtarma kodu → access token + refresh çerezi.</summary>
    [AllowAnonymous]
    [EnableRateLimiting("platform-auth")]
    [HttpPost("2fa/verify")]
    public async Task<ActionResult<PlatformAuthResultDto>> Verify([FromBody] VerifyRequest request, CancellationToken cancellationToken)
    {
        PlatformAuthIssued issued = await _mediator.Send(
            new PlatformTwoFactorVerifyCommand(request.ChallengeToken, request.Code, request.RecoveryCode, ClientIp, UserAgent), cancellationToken);
        SetRefreshCookie(issued.RefreshToken, issued.RefreshExpiresAt);
        return Ok(issued.Body);
    }

    /// <summary>Çerezdeki refresh token'ı döndürür (rotation) ve yeni access token verir; geçersizse 401.</summary>
    [AllowAnonymous]
    [EnableRateLimiting("platform-refresh")]
    [HttpPost("refresh")]
    public async Task<ActionResult<PlatformAuthResultDto>> Refresh(CancellationToken cancellationToken)
    {
        Request.Cookies.TryGetValue(RefreshCookieName, out string? raw);
        try
        {
            PlatformAuthIssued issued = await _mediator.Send(new PlatformRefreshCommand(raw, ClientIp, UserAgent), cancellationToken);
            SetRefreshCookie(issued.RefreshToken, issued.RefreshExpiresAt);
            return Ok(issued.Body);
        }
        catch (Domain.Exceptions.UnauthorizedException)
        {
            DeleteRefreshCookie();
            throw;
        }
    }

    [AllowAnonymous]
    [HttpPost("logout")]
    public async Task<IActionResult> Logout(CancellationToken cancellationToken)
    {
        Request.Cookies.TryGetValue(RefreshCookieName, out string? raw);
        Guid? sessionId = SessionId == Guid.Empty ? null : SessionId;
        await _mediator.Send(new PlatformLogoutCommand(raw, sessionId), cancellationToken);
        DeleteRefreshCookie();
        return NoContent();
    }

    [HttpGet("me")]
    public async Task<ActionResult<AdminMeDto>> Me(CancellationToken cancellationToken)
        => Ok(await _mediator.Send(new PlatformMeQuery(AdminId), cancellationToken));

    /// <summary>Şifre değiştirir (en az 12 karakter); diğer oturumlar kapanır.</summary>
    [EnableRateLimiting("platform-auth")]
    [HttpPost("change-password")]
    public async Task<IActionResult> ChangePassword([FromBody] ChangePasswordRequest request, CancellationToken cancellationToken)
    {
        await _mediator.Send(new PlatformChangePasswordCommand(Actor, request.CurrentPassword, request.NewPassword), cancellationToken);
        return NoContent();
    }

    /// <summary>Geçerli TOTP koduyla yeni 10 kurtarma kodu üretir (eskiler geçersiz olur).</summary>
    [EnableRateLimiting("platform-auth")]
    [HttpPost("recovery-codes/regenerate")]
    public async Task<ActionResult<RecoveryCodesDto>> RegenerateRecoveryCodes([FromBody] CodeRequest request, CancellationToken cancellationToken)
        => Ok(await _mediator.Send(new PlatformRegenerateRecoveryCodesCommand(Actor, request.Code), cancellationToken));

    private void SetRefreshCookie(string rawToken, DateTime expiresAt)
    {
        Response.Cookies.Append(RefreshCookieName, rawToken, new CookieOptions
        {
            HttpOnly = true,
            Secure = true,
            SameSite = SameSiteMode.Strict,
            Path = RefreshCookiePath,
            Expires = expiresAt
        });
    }

    private void DeleteRefreshCookie()
    {
        Response.Cookies.Delete(RefreshCookieName, new CookieOptions
        {
            HttpOnly = true,
            Secure = true,
            SameSite = SameSiteMode.Strict,
            Path = RefreshCookiePath
        });
    }
}

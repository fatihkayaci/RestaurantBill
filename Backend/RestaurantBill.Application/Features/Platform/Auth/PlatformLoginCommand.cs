using MediatR;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using RestaurantBill.Application.Common.Platform;
using RestaurantBill.Application.DTOs.Platform;
using RestaurantBill.Application.Interfaces;
using RestaurantBill.Domain.Entities.Platform;
using RestaurantBill.Domain.Exceptions;

namespace RestaurantBill.Application.Features.Platform.Auth;

/// <summary>1. adım: e-posta + şifre. Doğruysa 2FA adımı için kısa ömürlü bilet döner.</summary>
public sealed record PlatformLoginCommand(string Email, string Password, string? Ip, string? UserAgent) : IRequest<LoginChallengeDto>, ISensitiveRequest;

public sealed class PlatformLoginCommandHandler : IRequestHandler<PlatformLoginCommand, LoginChallengeDto>
{
    public const string InvalidCredentialsMessage = "E-posta veya şifre hatalı.";
    public const string LockedMessage = "Çok fazla hatalı deneme. 15 dakika sonra tekrar deneyin.";

    // Bilinmeyen e-postada da şifre karması hesaplanır: yanıt süresinden hesabın var olup olmadığı anlaşılmasın.
    private static readonly PlatformAdmin TimingDummy = PlatformAdmin.Create("dummy", "dummy@invalid");
    private static string? _dummyHash;

    private readonly IAppDbContext _db;
    private readonly IPasswordHasher<PlatformAdmin> _hasher;
    private readonly PlatformChallengeStore _challenges;
    private readonly TimeProvider _clock;

    public PlatformLoginCommandHandler(IAppDbContext db, IPasswordHasher<PlatformAdmin> hasher, PlatformChallengeStore challenges, TimeProvider clock)
    {
        _db = db;
        _hasher = hasher;
        _challenges = challenges;
        _clock = clock;
    }

    public async Task<LoginChallengeDto> Handle(PlatformLoginCommand request, CancellationToken cancellationToken)
    {
        DateTime now = _clock.GetUtcNow().UtcDateTime;
        string email = PlatformAdmin.NormalizeEmail(request.Email);
        PlatformAdmin? admin = email.Length == 0
            ? null
            : await _db.PlatformAdmins.FirstOrDefaultAsync(a => a.Email == email, cancellationToken);

        if (admin is null)
        {
            _dummyHash ??= _hasher.HashPassword(TimingDummy, "timing-dummy-password");
            _hasher.VerifyHashedPassword(TimingDummy, _dummyHash, request.Password ?? string.Empty);
            await AuditFailureAsync(null, email, "unknown_email", request.Ip, cancellationToken);
            throw new UnauthorizedException(InvalidCredentialsMessage);
        }

        if (admin.IsLockedOut(now))
        {
            await AuditFailureAsync(admin, admin.Name, "locked", request.Ip, cancellationToken);
            throw new LockedException(LockedMessage);
        }

        PasswordVerificationResult result = string.IsNullOrEmpty(request.Password)
            ? PasswordVerificationResult.Failed
            : _hasher.VerifyHashedPassword(admin, admin.PasswordHash, request.Password);

        if (result == PasswordVerificationResult.Failed || !admin.IsActive)
        {
            // Pasif hesapta da sayaç işler; yanıt "hatalı bilgi" ile aynıdır (hesabın durumu sızdırılmaz).
            bool locked = admin.RegisterFailedAttempt(now);
            await AuditFailureAsync(admin, admin.Name, admin.IsActive ? "wrong_password" : "inactive", request.Ip, cancellationToken);
            if (locked)
                throw new LockedException(LockedMessage);
            throw new UnauthorizedException(InvalidCredentialsMessage);
        }

        if (result == PasswordVerificationResult.SuccessRehashNeeded)
        {
            admin.SetPasswordHash(_hasher.HashPassword(admin, request.Password));
            await _db.SaveChangesAsync(cancellationToken);
        }

        // Sayaç burada sıfırlanmaz: şifreyi bilen biri 2FA kodunu deneyerek kilidi aşamasın; tam girişte sıfırlanır.
        string token = _challenges.Create(admin.Id);
        return new LoginChallengeDto(token, !admin.TwoFactorEnabled);
    }

    private async Task AuditFailureAsync(PlatformAdmin? admin, string name, string reason, string? ip, CancellationToken cancellationToken)
    {
        _db.PlatformAuditEntries.Add(PlatformAuditEntry.Create(
            admin?.Id, string.IsNullOrWhiteSpace(name) ? "?" : name, "login_failed",
            "admin", admin?.Id.ToString(), admin?.Email ?? name, after: $"{{\"reason\":\"{reason}\"}}", ip: ip));
        await _db.SaveChangesAsync(cancellationToken);
    }
}

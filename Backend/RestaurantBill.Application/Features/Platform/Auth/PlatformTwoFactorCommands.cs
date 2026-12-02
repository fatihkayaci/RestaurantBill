using MediatR;
using Microsoft.EntityFrameworkCore;
using RestaurantBill.Application.Common;
using RestaurantBill.Application.Common.Platform;
using RestaurantBill.Application.DTOs.Platform;
using RestaurantBill.Application.Interfaces;
using RestaurantBill.Domain.Entities.Platform;
using RestaurantBill.Domain.Exceptions;

namespace RestaurantBill.Application.Features.Platform.Auth;

/// <summary>2FA kurulumu (yalnızca henüz kurmamış yönetici): yeni TOTP anahtarı üretir, şifreli saklar.</summary>
public sealed record PlatformTwoFactorSetupCommand(string ChallengeToken) : IRequest<TwoFactorSetupDto>, ISensitiveRequest;

/// <summary>2. adım: TOTP kodu ya da kurtarma kodu. Başarılıysa oturum açılır.</summary>
public sealed record PlatformTwoFactorVerifyCommand(string ChallengeToken, string? Code, string? RecoveryCode, string? Ip, string? UserAgent)
    : IRequest<PlatformAuthIssued>, ISensitiveRequest;

public static class PlatformAuthMessages
{
    public const string ChallengeExpired = "Giriş süresi doldu. Lütfen tekrar giriş yapın.";
    public const string WrongCode = "Kod hatalı.";
}

public sealed class PlatformTwoFactorSetupCommandHandler : IRequestHandler<PlatformTwoFactorSetupCommand, TwoFactorSetupDto>
{
    private readonly IAppDbContext _db;
    private readonly PlatformChallengeStore _challenges;
    private readonly SecretProtector _protector;
    private readonly PlatformAuthOptions _options;

    public PlatformTwoFactorSetupCommandHandler(IAppDbContext db, PlatformChallengeStore challenges, SecretProtector protector, PlatformAuthOptions options)
    {
        _db = db;
        _challenges = challenges;
        _protector = protector;
        _options = options;
    }

    public async Task<TwoFactorSetupDto> Handle(PlatformTwoFactorSetupCommand request, CancellationToken cancellationToken)
    {
        PlatformChallengeStore.Challenge challenge = _challenges.Get(request.ChallengeToken)
            ?? throw new UnauthorizedException(PlatformAuthMessages.ChallengeExpired);

        PlatformAdmin admin = await _db.PlatformAdmins.FirstOrDefaultAsync(a => a.Id == challenge.AdminId, cancellationToken)
            ?? throw new UnauthorizedException(PlatformAuthMessages.ChallengeExpired);

        if (admin.TwoFactorEnabled)
            throw new DomainException("İki adımlı doğrulama zaten kurulu.");

        string secret = PlatformTotp.GenerateSecret();
        admin.SetPendingTwoFactorSecret(_protector.Protect(secret));
        await _db.SaveChangesAsync(cancellationToken);

        return new TwoFactorSetupDto(PlatformTotp.BuildUri(secret, admin.Email, _options.TotpIssuer), secret);
    }
}

public sealed class PlatformTwoFactorVerifyCommandHandler : IRequestHandler<PlatformTwoFactorVerifyCommand, PlatformAuthIssued>
{
    private readonly IAppDbContext _db;
    private readonly PlatformChallengeStore _challenges;
    private readonly SecretProtector _protector;
    private readonly PlatformSessionIssuer _issuer;
    private readonly TimeProvider _clock;

    public PlatformTwoFactorVerifyCommandHandler(IAppDbContext db, PlatformChallengeStore challenges, SecretProtector protector,
        PlatformSessionIssuer issuer, TimeProvider clock)
    {
        _db = db;
        _challenges = challenges;
        _protector = protector;
        _issuer = issuer;
        _clock = clock;
    }

    public async Task<PlatformAuthIssued> Handle(PlatformTwoFactorVerifyCommand request, CancellationToken cancellationToken)
    {
        DateTime now = _clock.GetUtcNow().UtcDateTime;
        PlatformChallengeStore.Challenge challenge = _challenges.Get(request.ChallengeToken)
            ?? throw new UnauthorizedException(PlatformAuthMessages.ChallengeExpired);

        PlatformAdmin? admin = await _db.PlatformAdmins.FirstOrDefaultAsync(a => a.Id == challenge.AdminId, cancellationToken);
        if (admin is null || !admin.IsActive)
        {
            _challenges.Remove(request.ChallengeToken);
            throw new UnauthorizedException(PlatformAuthMessages.ChallengeExpired);
        }

        if (admin.IsLockedOut(now))
        {
            _challenges.Remove(request.ChallengeToken);
            throw new LockedException(PlatformLoginCommandHandler.LockedMessage);
        }

        bool firstSetup = !admin.TwoFactorEnabled;
        bool usedRecoveryCode = false;
        bool ok;

        if (!string.IsNullOrWhiteSpace(request.RecoveryCode) && !firstSetup)
        {
            ok = admin.TryConsumeRecoveryCode(RecoveryCodes.Hash(request.RecoveryCode));
            usedRecoveryCode = ok;
        }
        else
        {
            if (string.IsNullOrWhiteSpace(admin.TwoFactorSecretEncrypted))
                throw new DomainException("Önce iki adımlı doğrulama kurulumu yapılmalı.");

            string secret = _protector.Unprotect(admin.TwoFactorSecretEncrypted);
            long? step = PlatformTotp.Verify(secret, request.Code, now);
            ok = step is { } s && admin.TryMarkTotpStepUsed(s);
        }

        if (!ok)
        {
            bool locked = admin.RegisterFailedAttempt(now);
            _db.PlatformAuditEntries.Add(PlatformAuditEntry.Create(admin.Id, admin.Name, "login_failed", "admin",
                admin.Id.ToString(), admin.Email, after: "{\"reason\":\"wrong_2fa_code\"}", ip: request.Ip));
            await _db.SaveChangesAsync(cancellationToken);

            if (locked)
            {
                _challenges.Remove(request.ChallengeToken);
                throw new LockedException(PlatformLoginCommandHandler.LockedMessage);
            }
            _challenges.RegisterFailure(request.ChallengeToken, challenge);
            throw new DomainException(PlatformAuthMessages.WrongCode);
        }

        // Bilet tek kullanımlık.
        _challenges.Remove(request.ChallengeToken);

        List<string>? recoveryCodes = null;
        if (firstSetup)
        {
            recoveryCodes = RecoveryCodes.Generate();
            admin.EnableTwoFactor(recoveryCodes.Select(RecoveryCodes.Hash));
        }

        admin.RecordSuccessfulLogin(now, request.Ip);
        PlatformAuditEntry audit = PlatformAuditEntry.Create(admin.Id, admin.Name, "login", "admin", admin.Id.ToString(), admin.Email,
            after: firstSetup ? "{\"twoFactorSetup\":true}" : usedRecoveryCode ? "{\"recoveryCodeUsed\":true}" : null, ip: request.Ip);
        _db.PlatformAuditEntries.Add(audit);

        return await _issuer.IssueNewSessionAsync(admin, request.Ip, request.UserAgent, recoveryCodes, now, cancellationToken);
    }
}

/// <summary>Yeni oturum (refresh token karması) açar ve access token üretir. SaveChanges burada yapılır.</summary>
public sealed class PlatformSessionIssuer
{
    private readonly IAppDbContext _db;
    private readonly IPlatformTokenService _tokens;
    private readonly PlatformAuthOptions _options;

    public PlatformSessionIssuer(IAppDbContext db, IPlatformTokenService tokens, PlatformAuthOptions options)
    {
        _db = db;
        _tokens = tokens;
        _options = options;
    }

    public async Task<PlatformAuthIssued> IssueNewSessionAsync(PlatformAdmin admin, string? ip, string? userAgent,
        IReadOnlyList<string>? recoveryCodes, DateTime now, CancellationToken cancellationToken)
    {
        string rawRefresh = RefreshTokenHasher.GenerateRawToken();
        DateTime refreshExpires = now.AddDays(Math.Max(1, _options.SessionDays));
        PlatformAdminSession session = PlatformAdminSession.Create(admin.Id, RefreshTokenHasher.Hash(rawRefresh), userAgent, ip, now, refreshExpires);
        _db.PlatformAdminSessions.Add(session);
        await _db.SaveChangesAsync(cancellationToken);

        (string token, DateTime expiresAt) = _tokens.CreateAccessToken(admin, session.Id);
        return new PlatformAuthIssued(new PlatformAuthResultDto(token, expiresAt, PlatformMappings.ToMe(admin), recoveryCodes), rawRefresh, refreshExpires);
    }
}

public static class PlatformMappings
{
    public static AdminMeDto ToMe(PlatformAdmin admin) => new(admin.Id, admin.Name, admin.Email, admin.LastLoginAt, admin.LastLoginIp);
}

using MediatR;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using RestaurantBill.Application.Common;
using RestaurantBill.Application.Common.Platform;
using RestaurantBill.Application.DTOs.Platform;
using RestaurantBill.Application.Interfaces;
using RestaurantBill.Domain.Entities.Platform;
using RestaurantBill.Domain.Exceptions;

namespace RestaurantBill.Application.Features.Platform.Auth;

public sealed record PlatformRefreshCommand(string? RefreshToken, string? Ip, string? UserAgent) : IRequest<PlatformAuthIssued>, ISensitiveRequest;

/// <summary>Çerezdeki token ya da access token'daki oturum kimliğiyle oturumu kapatır.</summary>
public sealed record PlatformLogoutCommand(string? RefreshToken, Guid? SessionId) : IRequest<Unit>, ISensitiveRequest;

public sealed record PlatformMeQuery(Guid AdminId) : IRequest<AdminMeDto>;

public sealed record PlatformChangePasswordCommand(PlatformActor Actor, string CurrentPassword, string NewPassword) : IRequest<Unit>, ISensitiveRequest;

public sealed record PlatformRegenerateRecoveryCodesCommand(PlatformActor Actor, string Code) : IRequest<RecoveryCodesDto>, ISensitiveRequest;

public sealed record PlatformSessionsQuery(Guid AdminId, Guid CurrentSessionId) : IRequest<IReadOnlyList<PlatformSessionDto>>;

public sealed record PlatformRevokeSessionCommand(PlatformActor Actor, Guid SessionId) : IRequest<Unit>;

public sealed class PlatformRefreshCommandHandler : IRequestHandler<PlatformRefreshCommand, PlatformAuthIssued>
{
    private const string InvalidSession = "Oturum geçersiz. Lütfen tekrar giriş yapın.";

    private readonly IAppDbContext _db;
    private readonly IPlatformTokenService _tokens;
    private readonly TimeProvider _clock;

    public PlatformRefreshCommandHandler(IAppDbContext db, IPlatformTokenService tokens, TimeProvider clock)
    {
        _db = db;
        _tokens = tokens;
        _clock = clock;
    }

    public async Task<PlatformAuthIssued> Handle(PlatformRefreshCommand request, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.RefreshToken))
            throw new UnauthorizedException(InvalidSession);

        DateTime now = _clock.GetUtcNow().UtcDateTime;
        string hash = RefreshTokenHasher.Hash(request.RefreshToken);
        PlatformAdminSession? session = await _db.PlatformAdminSessions.FirstOrDefaultAsync(s => s.RefreshTokenHash == hash, cancellationToken);
        if (session is null || !session.IsActive(now))
            throw new UnauthorizedException(InvalidSession);

        PlatformAdmin? admin = await _db.PlatformAdmins.FirstOrDefaultAsync(a => a.Id == session.AdminId, cancellationToken);
        if (admin is null || !admin.IsActive || !admin.TwoFactorEnabled)
        {
            session.Revoke(now);
            await _db.SaveChangesAsync(cancellationToken);
            throw new UnauthorizedException(InvalidSession);
        }

        // Rotation: eski token artık geçmez (yalnızca son karma saklanır).
        string rawRefresh = RefreshTokenHasher.GenerateRawToken();
        session.Rotate(RefreshTokenHasher.Hash(rawRefresh), now, request.Ip, request.UserAgent);
        await _db.SaveChangesAsync(cancellationToken);

        (string token, DateTime expiresAt) = _tokens.CreateAccessToken(admin, session.Id);
        return new PlatformAuthIssued(new PlatformAuthResultDto(token, expiresAt, PlatformMappings.ToMe(admin), null), rawRefresh, session.ExpiresAt);
    }
}

public sealed class PlatformLogoutCommandHandler : IRequestHandler<PlatformLogoutCommand, Unit>
{
    private readonly IAppDbContext _db;
    private readonly TimeProvider _clock;

    public PlatformLogoutCommandHandler(IAppDbContext db, TimeProvider clock)
    {
        _db = db;
        _clock = clock;
    }

    public async Task<Unit> Handle(PlatformLogoutCommand request, CancellationToken cancellationToken)
    {
        PlatformAdminSession? session = null;
        if (!string.IsNullOrWhiteSpace(request.RefreshToken))
        {
            string hash = RefreshTokenHasher.Hash(request.RefreshToken);
            session = await _db.PlatformAdminSessions.FirstOrDefaultAsync(s => s.RefreshTokenHash == hash, cancellationToken);
        }
        if (session is null && request.SessionId is { } sid)
            session = await _db.PlatformAdminSessions.FirstOrDefaultAsync(s => s.Id == sid, cancellationToken);

        if (session is not null)
        {
            session.Revoke(_clock.GetUtcNow().UtcDateTime);
            await _db.SaveChangesAsync(cancellationToken);
        }
        return Unit.Value;
    }
}

public sealed class PlatformMeQueryHandler : IRequestHandler<PlatformMeQuery, AdminMeDto>
{
    private readonly IAppDbContext _db;

    public PlatformMeQueryHandler(IAppDbContext db) => _db = db;

    public async Task<AdminMeDto> Handle(PlatformMeQuery request, CancellationToken cancellationToken)
    {
        PlatformAdmin admin = await _db.PlatformAdmins.AsNoTracking().FirstOrDefaultAsync(a => a.Id == request.AdminId, cancellationToken)
            ?? throw new UnauthorizedException("Oturum geçersiz.");
        return PlatformMappings.ToMe(admin);
    }
}

public sealed class PlatformChangePasswordCommandHandler : IRequestHandler<PlatformChangePasswordCommand, Unit>
{
    private readonly IAppDbContext _db;
    private readonly IPasswordHasher<PlatformAdmin> _hasher;
    private readonly TimeProvider _clock;

    public PlatformChangePasswordCommandHandler(IAppDbContext db, IPasswordHasher<PlatformAdmin> hasher, TimeProvider clock)
    {
        _db = db;
        _hasher = hasher;
        _clock = clock;
    }

    public async Task<Unit> Handle(PlatformChangePasswordCommand request, CancellationToken cancellationToken)
    {
        PlatformAdmin admin = await _db.PlatformAdmins.FirstOrDefaultAsync(a => a.Id == request.Actor.AdminId, cancellationToken)
            ?? throw new UnauthorizedException("Oturum geçersiz.");

        if (string.IsNullOrEmpty(request.CurrentPassword)
            || _hasher.VerifyHashedPassword(admin, admin.PasswordHash, request.CurrentPassword) == PasswordVerificationResult.Failed)
            throw new DomainException("Mevcut şifre hatalı.");

        PlatformAdmin.EnsurePasswordPolicy(request.NewPassword);
        admin.SetPasswordHash(_hasher.HashPassword(admin, request.NewPassword));

        // Diğer oturumlar kapanır; bu oturum açık kalır.
        DateTime now = _clock.GetUtcNow().UtcDateTime;
        List<PlatformAdminSession> others = await _db.PlatformAdminSessions
            .Where(s => s.AdminId == admin.Id && s.Id != request.Actor.SessionId && s.RevokedAt == null && s.ExpiresAt > now)
            .ToListAsync(cancellationToken);
        foreach (PlatformAdminSession s in others)
            s.Revoke(now);

        PlatformAudit.Add(_db, request.Actor, "password.change", "admin", admin.Id.ToString(), admin.Email,
            after: new { revokedSessions = others.Count });
        await _db.SaveChangesAsync(cancellationToken);
        return Unit.Value;
    }
}

public sealed class PlatformRegenerateRecoveryCodesCommandHandler : IRequestHandler<PlatformRegenerateRecoveryCodesCommand, RecoveryCodesDto>
{
    private readonly IAppDbContext _db;
    private readonly SecretProtector _protector;
    private readonly TimeProvider _clock;

    public PlatformRegenerateRecoveryCodesCommandHandler(IAppDbContext db, SecretProtector protector, TimeProvider clock)
    {
        _db = db;
        _protector = protector;
        _clock = clock;
    }

    public async Task<RecoveryCodesDto> Handle(PlatformRegenerateRecoveryCodesCommand request, CancellationToken cancellationToken)
    {
        PlatformAdmin admin = await _db.PlatformAdmins.FirstOrDefaultAsync(a => a.Id == request.Actor.AdminId, cancellationToken)
            ?? throw new UnauthorizedException("Oturum geçersiz.");
        if (!admin.TwoFactorEnabled || string.IsNullOrWhiteSpace(admin.TwoFactorSecretEncrypted))
            throw new DomainException("İki adımlı doğrulama kurulu değil.");

        DateTime now = _clock.GetUtcNow().UtcDateTime;
        long? step = PlatformTotp.Verify(_protector.Unprotect(admin.TwoFactorSecretEncrypted), request.Code, now);
        if (step is not { } s || !admin.TryMarkTotpStepUsed(s))
            throw new DomainException(PlatformAuthMessages.WrongCode);

        List<string> codes = RecoveryCodes.Generate();
        admin.ReplaceRecoveryCodes(codes.Select(RecoveryCodes.Hash));
        PlatformAudit.Add(_db, request.Actor, "recovery_codes.regenerate", "admin", admin.Id.ToString(), admin.Email);
        await _db.SaveChangesAsync(cancellationToken);
        return new RecoveryCodesDto(codes);
    }
}

public sealed class PlatformSessionsQueryHandler : IRequestHandler<PlatformSessionsQuery, IReadOnlyList<PlatformSessionDto>>
{
    private readonly IAppDbContext _db;
    private readonly TimeProvider _clock;

    public PlatformSessionsQueryHandler(IAppDbContext db, TimeProvider clock)
    {
        _db = db;
        _clock = clock;
    }

    public async Task<IReadOnlyList<PlatformSessionDto>> Handle(PlatformSessionsQuery request, CancellationToken cancellationToken)
    {
        DateTime now = _clock.GetUtcNow().UtcDateTime;
        return await _db.PlatformAdminSessions.AsNoTracking()
            .Where(s => s.AdminId == request.AdminId && s.RevokedAt == null && s.ExpiresAt > now)
            .OrderByDescending(s => s.LastUsedAt)
            .Select(s => new PlatformSessionDto(s.Id, s.UserAgent, s.Ip, s.CreatedAt, s.LastUsedAt, s.ExpiresAt, s.Id == request.CurrentSessionId))
            .ToListAsync(cancellationToken);
    }
}

public sealed class PlatformRevokeSessionCommandHandler : IRequestHandler<PlatformRevokeSessionCommand, Unit>
{
    private readonly IAppDbContext _db;
    private readonly TimeProvider _clock;

    public PlatformRevokeSessionCommandHandler(IAppDbContext db, TimeProvider clock)
    {
        _db = db;
        _clock = clock;
    }

    public async Task<Unit> Handle(PlatformRevokeSessionCommand request, CancellationToken cancellationToken)
    {
        // Yalnızca kendi oturumları.
        PlatformAdminSession session = await _db.PlatformAdminSessions
            .FirstOrDefaultAsync(s => s.Id == request.SessionId && s.AdminId == request.Actor.AdminId, cancellationToken)
            ?? throw new NotFoundException("Oturum bulunamadı.");

        session.Revoke(_clock.GetUtcNow().UtcDateTime);
        PlatformAudit.Add(_db, request.Actor, "session.revoke", "session", session.Id.ToString(), session.UserAgent,
            after: new { session.Ip });
        await _db.SaveChangesAsync(cancellationToken);
        return Unit.Value;
    }
}

using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using RestaurantBill.Application.Common.Monitoring;
using RestaurantBill.Application.Common.Platform;
using RestaurantBill.Application.DTOs.Platform;
using RestaurantBill.Application.Features.Platform.Auth;
using RestaurantBill.Application.Tests.Infrastructure;
using RestaurantBill.Domain.Entities.Platform;
using RestaurantBill.Domain.Exceptions;

namespace RestaurantBill.Application.Tests.Features.Platform;

public class ErrorFingerprintTests
{
    [Fact]
    public void Normalize_MasksGuidsAndNumbers()
    {
        string a = ErrorFingerprint.NormalizeMessage("Order 3f2504e0-4f89-11d3-9a0c-0305e82c3301 not found at row 42");
        string b = ErrorFingerprint.NormalizeMessage("Order 9a1b2c3d-1111-2222-3333-444455556666 not found at row 7");

        Assert.Equal("Order {guid} not found at row {n}", a);
        Assert.Equal(a, b);
    }

    [Fact]
    public void Normalize_CollapsesWhitespaceAndMasksLongHex()
    {
        Assert.Equal("token {hex} expired", ErrorFingerprint.NormalizeMessage("token   deadbeefdeadbeefcafe\n expired"));
    }

    [Fact]
    public void Compute_SameForVariableParts_DifferentForRouteOrType()
    {
        string f1 = ErrorFingerprint.Compute("backend", "System.InvalidOperationException", "Item 12 missing", "/api/order/{id}");
        string f2 = ErrorFingerprint.Compute("backend", "System.InvalidOperationException", "Item 99 missing", "/api/order/{id}");
        string f3 = ErrorFingerprint.Compute("backend", "System.InvalidOperationException", "Item 99 missing", "/api/table/{id}");
        string f4 = ErrorFingerprint.Compute("backend", "System.NullReferenceException", "Item 99 missing", "/api/order/{id}");
        string f5 = ErrorFingerprint.Compute("frontend", "System.InvalidOperationException", "Item 99 missing", "/api/order/{id}");

        Assert.Equal(f1, f2);
        Assert.NotEqual(f2, f3);
        Assert.NotEqual(f2, f4);
        Assert.NotEqual(f2, f5);
    }

    [Fact]
    public void NormalizePath_MasksIds()
    {
        Assert.Equal("/orders/{guid}/items/{n}", ErrorFingerprint.NormalizePath("/orders/3f2504e0-4f89-11d3-9a0c-0305e82c3301/items/5"));
    }
}

public class PlatformTotpTests
{
    [Fact]
    public void Verify_AcceptsCurrentAndAdjacentStep_RejectsOthers()
    {
        string secret = PlatformTotp.GenerateSecret();
        DateTime now = new(2026, 12, 1, 12, 0, 0, DateTimeKind.Utc);

        Assert.NotNull(PlatformTotp.Verify(secret, PlatformTotp.ComputeCode(secret, now), now));
        Assert.NotNull(PlatformTotp.Verify(secret, PlatformTotp.ComputeCode(secret, now.AddSeconds(-30)), now));
        Assert.Null(PlatformTotp.Verify(secret, PlatformTotp.ComputeCode(secret, now.AddMinutes(-5)), now));
        Assert.Null(PlatformTotp.Verify(secret, "12345", now));
        Assert.Null(PlatformTotp.Verify(secret, null, now));
    }

    [Fact]
    public void SecretProtector_RoundTrips_AndDetectsTampering()
    {
        SecretProtector protector = new(Convert.ToBase64String(new byte[32]));
        string enc = protector.Protect("JBSWY3DPEHPK3PXP");

        Assert.NotEqual("JBSWY3DPEHPK3PXP", enc);
        Assert.Equal("JBSWY3DPEHPK3PXP", protector.Unprotect(enc));

        byte[] bytes = Convert.FromBase64String(enc);
        bytes[^1] ^= 0xFF;
        Assert.ThrowsAny<System.Security.Cryptography.CryptographicException>(() => protector.Unprotect(Convert.ToBase64String(bytes)));
    }

    [Fact]
    public void SecretProtector_RejectsWrongKeyLength()
    {
        Assert.Throws<InvalidOperationException>(() => new SecretProtector(Convert.ToBase64String(new byte[16])));
    }

    [Fact]
    public void RecoveryCodes_AreTenFormattedAndHashInsensitive()
    {
        List<string> codes = RecoveryCodes.Generate();
        Assert.Equal(10, codes.Count);
        Assert.All(codes, c => Assert.Matches("^[a-z2-9]{4}-[a-z2-9]{4}$", c));
        Assert.Equal(RecoveryCodes.Hash(codes[0]), RecoveryCodes.Hash(" " + codes[0].ToUpperInvariant().Replace("-", "") + " "));
    }
}

public class PlatformLoginFlowTests : ApplicationTestBase
{
    private const string Password = "cok-guclu-bir-sifre";

    private readonly PasswordHasher<PlatformAdmin> _hasher = new();
    private readonly PlatformChallengeStore _challenges = new(new MemoryCache(new MemoryCacheOptions()));
    private readonly SecretProtector _protector = new(Convert.ToBase64String(new byte[32]));
    private readonly PlatformAuthOptions _options = new() { SessionDays = 7 };
    private readonly FixedClock _clock = new(new DateTime(2026, 12, 1, 12, 0, 0, DateTimeKind.Utc));

    private sealed class FixedClock(DateTime now) : TimeProvider
    {
        public DateTime Now { get; set; } = now;
        public override DateTimeOffset GetUtcNow() => new(Now, TimeSpan.Zero);
    }

    private sealed class FakeTokens : IPlatformTokenService
    {
        public (string Token, DateTime ExpiresAt) CreateAccessToken(PlatformAdmin admin, Guid sessionId)
            => ($"token:{admin.Id}:{sessionId}", DateTime.UtcNow.AddMinutes(15));
    }

    private async Task<PlatformAdmin> SeedAdminAsync()
    {
        PlatformAdmin admin = PlatformAdmin.Create("Yönetici", "admin@test.com");
        admin.SetPasswordHash(_hasher.HashPassword(admin, Password));
        DbContext.PlatformAdmins.Add(admin);
        await DbContext.SaveChangesAsync();
        return admin;
    }

    private PlatformLoginCommandHandler LoginHandler() => new(Db, _hasher, _challenges, _clock);

    private PlatformTwoFactorVerifyCommandHandler VerifyHandler()
        => new(Db, _challenges, _protector, new PlatformSessionIssuer(Db, new FakeTokens(), _options), _clock);

    [Fact]
    public async Task WrongPassword_Returns401_AndFifthAttemptLocks()
    {
        await SeedAdminAsync();
        PlatformLoginCommandHandler handler = LoginHandler();

        for (int i = 0; i < PlatformAdmin.MaxFailedAttempts - 1; i++)
            await Assert.ThrowsAsync<UnauthorizedException>(() => handler.Handle(new("admin@test.com", "yanlis-sifre-123", "1.1.1.1", null), default));

        await Assert.ThrowsAsync<LockedException>(() => handler.Handle(new("admin@test.com", "yanlis-sifre-123", "1.1.1.1", null), default));

        // Doğru şifre de kilit süresince 423 alır.
        await Assert.ThrowsAsync<LockedException>(() => handler.Handle(new("admin@test.com", Password, "1.1.1.1", null), default));

        // 15 dakika sonra açılır.
        _clock.Now = _clock.Now.AddMinutes(16);
        LoginChallengeDto ok = await handler.Handle(new("admin@test.com", Password, "1.1.1.1", null), default);
        Assert.False(string.IsNullOrEmpty(ok.ChallengeToken));

        Assert.True(await DbContext.PlatformAuditEntries.CountAsync(e => e.Action == "login_failed") >= 6);
    }

    [Fact]
    public async Task UnknownEmail_Returns401_WithSameMessage()
    {
        await SeedAdminAsync();
        UnauthorizedException ex = await Assert.ThrowsAsync<UnauthorizedException>(
            () => LoginHandler().Handle(new("yok@test.com", Password, null, null), default));
        Assert.Equal(PlatformLoginCommandHandler.InvalidCredentialsMessage, ex.Message);
    }

    [Fact]
    public async Task FullFlow_SetupVerify_IssuesSession_AndChallengeIsSingleUse()
    {
        PlatformAdmin admin = await SeedAdminAsync();

        LoginChallengeDto challenge = await LoginHandler().Handle(new("ADMIN@test.com", Password, "1.1.1.1", "ua"), default);
        Assert.True(challenge.TwoFactorSetupRequired);

        TwoFactorSetupDto setup = await new PlatformTwoFactorSetupCommandHandler(Db, _challenges, _protector, _options)
            .Handle(new(challenge.ChallengeToken), default);
        Assert.StartsWith("otpauth://totp/", setup.OtpauthUri);

        // Yanlış kod: 400 (DomainException), bilet hâlâ geçerli.
        await Assert.ThrowsAsync<DomainException>(() => VerifyHandler().Handle(new(challenge.ChallengeToken, "000000", null, null, null), default));

        string code = PlatformTotp.ComputeCode(setup.Secret, _clock.Now);
        PlatformAuthIssued issued = await VerifyHandler().Handle(new(challenge.ChallengeToken, code, null, "1.1.1.1", "ua"), default);

        Assert.NotNull(issued.Body.RecoveryCodes);
        Assert.Equal(10, issued.Body.RecoveryCodes!.Count);
        Assert.Equal(admin.Id, issued.Body.Admin.Id);
        Assert.True((await DbContext.PlatformAdmins.SingleAsync()).TwoFactorEnabled);
        PlatformAdminSession session = await DbContext.PlatformAdminSessions.SingleAsync();
        Assert.NotEqual(issued.RefreshToken, session.RefreshTokenHash);

        // Bilet tek kullanımlık.
        await Assert.ThrowsAsync<UnauthorizedException>(() => VerifyHandler().Handle(new(challenge.ChallengeToken, code, null, null, null), default));

        // İkinci giriş: kurulum yok, kurtarma koduyla girilir ve kod bir daha geçmez.
        LoginChallengeDto second = await LoginHandler().Handle(new("admin@test.com", Password, null, null), default);
        Assert.False(second.TwoFactorSetupRequired);
        string recovery = issued.Body.RecoveryCodes[0];
        PlatformAuthIssued viaRecovery = await VerifyHandler().Handle(new(second.ChallengeToken, null, recovery, null, null), default);
        Assert.Null(viaRecovery.Body.RecoveryCodes);

        LoginChallengeDto third = await LoginHandler().Handle(new("admin@test.com", Password, null, null), default);
        await Assert.ThrowsAsync<DomainException>(() => VerifyHandler().Handle(new(third.ChallengeToken, null, recovery, null, null), default));
    }

    [Fact]
    public async Task Refresh_RotatesToken_OldTokenRejected()
    {
        PlatformAdmin admin = await SeedAdminAsync();
        admin.SetPendingTwoFactorSecret(_protector.Protect(PlatformTotp.GenerateSecret()));
        admin.EnableTwoFactor([]);
        await DbContext.SaveChangesAsync();

        PlatformAuthIssued first = await new PlatformSessionIssuer(Db, new FakeTokens(), _options)
            .IssueNewSessionAsync(admin, null, null, null, _clock.Now, default);
        PlatformRefreshCommandHandler refresh = new(Db, new FakeTokens(), _clock);

        PlatformAuthIssued second = await refresh.Handle(new(first.RefreshToken, null, null), default);
        Assert.NotEqual(first.RefreshToken, second.RefreshToken);

        await Assert.ThrowsAsync<UnauthorizedException>(() => refresh.Handle(new(first.RefreshToken, null, null), default));
        await Assert.ThrowsAsync<UnauthorizedException>(() => refresh.Handle(new(null, null, null), default));
    }
}

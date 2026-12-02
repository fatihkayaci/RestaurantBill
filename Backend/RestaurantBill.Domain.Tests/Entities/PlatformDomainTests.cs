using RestaurantBill.Domain.Entities;
using RestaurantBill.Domain.Entities.Platform;
using RestaurantBill.Domain.Enums;
using RestaurantBill.Domain.Exceptions;

namespace RestaurantBill.Domain.Tests.Entities;

public class MembershipExtendTests
{
    private static readonly DateTime Start = new(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc);
    private static readonly DateTime End = new(2026, 2, 1, 0, 0, 0, DateTimeKind.Utc);

    [Fact]
    public void Extend_MovesEndDateForward()
    {
        Membership m = Membership.Create(Guid.NewGuid(), MembershipPlanType.Basic, Start, End);

        m.Extend(End.AddMonths(1));

        Assert.Equal(End.AddMonths(1), m.EndDate);
        Assert.Equal(MembershipStatus.Active, m.Status);
    }

    [Fact]
    public void Extend_ExpiredMembership_BecomesActive()
    {
        Membership m = Membership.Create(Guid.NewGuid(), MembershipPlanType.Basic, Start, End);
        m.Expire();

        m.Extend(End.AddDays(30));

        Assert.Equal(MembershipStatus.Active, m.Status);
    }

    [Fact]
    public void Extend_RejectsEarlierOrEqualDate()
    {
        Membership m = Membership.Create(Guid.NewGuid(), MembershipPlanType.Basic, Start, End);

        Assert.Throws<DomainException>(() => m.Extend(End));
        Assert.Throws<DomainException>(() => m.Extend(End.AddDays(-1)));
        Assert.Equal(End, m.EndDate);
    }

    [Fact]
    public void Extend_CancelledMembership_Throws()
    {
        Membership m = Membership.Create(Guid.NewGuid(), MembershipPlanType.Premium, Start, End);
        m.Cancel();

        Assert.Throws<DomainException>(() => m.Extend(End.AddDays(10)));
        Assert.Equal(MembershipStatus.Cancelled, m.Status);
    }
}

public class PlatformAdminTests
{
    private static readonly DateTime Now = new(2026, 12, 1, 12, 0, 0, DateTimeKind.Utc);

    [Fact]
    public void Create_NormalizesEmail()
    {
        PlatformAdmin admin = PlatformAdmin.Create(" Fatih ", "  Admin@Sophram.COM ");
        Assert.Equal("admin@sophram.com", admin.Email);
        Assert.Equal("Fatih", admin.Name);
    }

    [Fact]
    public void FiveFailedAttempts_LockFor15Minutes()
    {
        PlatformAdmin admin = PlatformAdmin.Create("A", "a@test.com");

        for (int i = 0; i < PlatformAdmin.MaxFailedAttempts - 1; i++)
            Assert.False(admin.RegisterFailedAttempt(Now));
        Assert.False(admin.IsLockedOut(Now));

        Assert.True(admin.RegisterFailedAttempt(Now));
        Assert.True(admin.IsLockedOut(Now));
        Assert.True(admin.IsLockedOut(Now.AddMinutes(14)));
        Assert.False(admin.IsLockedOut(Now.AddMinutes(15)));
    }

    [Fact]
    public void SuccessfulLogin_ResetsCounter()
    {
        PlatformAdmin admin = PlatformAdmin.Create("A", "a@test.com");
        admin.RegisterFailedAttempt(Now);
        admin.RegisterFailedAttempt(Now);

        admin.RecordSuccessfulLogin(Now, "1.2.3.4");

        Assert.Equal(0, admin.FailedLoginCount);
        Assert.Equal("1.2.3.4", admin.LastLoginIp);
        for (int i = 0; i < PlatformAdmin.MaxFailedAttempts - 1; i++)
            Assert.False(admin.RegisterFailedAttempt(Now));
    }

    [Fact]
    public void RecoveryCode_IsSingleUse()
    {
        PlatformAdmin admin = PlatformAdmin.Create("A", "a@test.com");
        admin.SetPendingTwoFactorSecret("enc");
        admin.EnableTwoFactor(["H1", "H2"]);

        Assert.True(admin.TryConsumeRecoveryCode("H1"));
        Assert.False(admin.TryConsumeRecoveryCode("H1"));
        Assert.Single(admin.RecoveryCodeHashes);
    }

    [Fact]
    public void TotpStep_CannotBeReused()
    {
        PlatformAdmin admin = PlatformAdmin.Create("A", "a@test.com");
        Assert.True(admin.TryMarkTotpStepUsed(100));
        Assert.False(admin.TryMarkTotpStepUsed(100));
        Assert.False(admin.TryMarkTotpStepUsed(99));
        Assert.True(admin.TryMarkTotpStepUsed(101));
    }

    [Fact]
    public void PendingSecret_CannotReplaceEnabledTwoFactor()
    {
        PlatformAdmin admin = PlatformAdmin.Create("A", "a@test.com");
        admin.SetPendingTwoFactorSecret("enc");
        admin.EnableTwoFactor([]);
        Assert.Throws<DomainException>(() => admin.SetPendingTwoFactorSecret("other"));
    }

    [Fact]
    public void PasswordPolicy_RequiresTwelveCharacters()
    {
        Assert.Throws<DomainException>(() => PlatformAdmin.EnsurePasswordPolicy("short-pass"));
        PlatformAdmin.EnsurePasswordPolicy("long-enough-pass");
    }
}

public class ErrorGroupTests
{
    [Fact]
    public void ResolvedGroup_ReopensWhenSeenAgain()
    {
        DateTime t0 = new(2026, 12, 1, 10, 0, 0, DateTimeKind.Utc);
        ErrorGroup g = ErrorGroup.Create("fp", "backend", "error", "System.Exception", "boom", "GET", "/api/x", 500, t0);
        g.RecordOccurrences(1, t0, "error", "boom", 500, null, null, null, null, null, null, null, null);
        g.Resolve(t0.AddMinutes(1));
        Assert.True(g.IsResolved);

        g.RecordOccurrences(1, t0.AddMinutes(5), "error", "boom 2", 500, null, null, null, null, null, null, null, null);

        Assert.False(g.IsResolved);
        Assert.Null(g.ResolvedAt);
        Assert.Equal(2, g.Count);
        Assert.Equal(t0.AddMinutes(5), g.LastSeenAt);
        Assert.Equal("boom 2", g.Message);
    }
}

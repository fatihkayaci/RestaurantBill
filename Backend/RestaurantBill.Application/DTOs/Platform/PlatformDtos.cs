namespace RestaurantBill.Application.DTOs.Platform;

// Platform paneli API sözleşmesi (platform-api-contract.md). JSON camelCase; durum alanları metin olarak döner.

/// <summary>Sayfalı liste: { items, total, page, pageSize }.</summary>
public sealed record PlatformPage<T>(IReadOnlyList<T> Items, int Total, int Page, int PageSize)
{
    public const int MaxPageSize = 100;

    public static (int Page, int PageSize) Normalize(int? page, int? pageSize, int defaultSize = 25)
    {
        int p = page is > 0 ? page.Value : 1;
        int s = pageSize is > 0 ? Math.Min(pageSize.Value, MaxPageSize) : defaultSize;
        return (p, s);
    }
}

// ── Kimlik ─────────────────────────────────────────────────────────────────────────────────────────

public sealed record AdminMeDto(Guid Id, string Name, string Email, DateTime? LastLoginAt, string? LastLoginIp);

public sealed record LoginChallengeDto(string ChallengeToken, bool TwoFactorSetupRequired);

public sealed record TwoFactorSetupDto(string OtpauthUri, string Secret);

public sealed record PlatformAuthResultDto(string AccessToken, DateTime ExpiresAt, AdminMeDto Admin, IReadOnlyList<string>? RecoveryCodes);

/// <summary>Handler → controller: gövde + çerez için ham refresh token (gövdeye yazılmaz).</summary>
public sealed record PlatformAuthIssued(PlatformAuthResultDto Body, string RefreshToken, DateTime RefreshExpiresAt);

public sealed record RecoveryCodesDto(IReadOnlyList<string> RecoveryCodes);

public sealed record PlatformSessionDto(Guid Id, string? UserAgent, string? Ip, DateTime CreatedAt, DateTime LastUsedAt, DateTime ExpiresAt, bool IsCurrent);

public sealed record PlatformAdminListItemDto(Guid Id, string Name, string Email, bool IsActive, bool TwoFactorEnabled, DateTime? LastLoginAt, DateTime CreatedAt);

public sealed record IdDto(Guid Id);

public sealed record PlatformAuditDto(Guid Id, string AdminName, string Action, string? TargetType, string? TargetId, string? TargetName,
    string? Before, string? After, string? Ip, DateTime CreatedAt);

// ── Hatalar / yavaş istekler ──────────────────────────────────────────────────────────────────────

public class ErrorGroupDto
{
    public Guid Id { get; init; }
    public string Source { get; init; } = string.Empty;
    public string Level { get; init; } = string.Empty;
    public string? ExceptionType { get; init; }
    public string Message { get; init; } = string.Empty;
    public string? Method { get; init; }
    public string? Path { get; init; }
    public int? StatusCode { get; init; }
    public Guid? CompanyId { get; init; }
    public string? CompanyName { get; init; }
    public long Count { get; init; }
    public DateTime FirstSeenAt { get; init; }
    public DateTime LastSeenAt { get; init; }
    public bool IsResolved { get; init; }
    public DateTime? ResolvedAt { get; init; }
}

public sealed class ErrorGroupDetailDto : ErrorGroupDto
{
    public string? StackTrace { get; init; }
    public string? LastUrl { get; init; }
    public string? LastUserAgent { get; init; }
    public string? LastUserName { get; init; }
    public string? LastIp { get; init; }
    public string? LastTraceId { get; init; }
    public IReadOnlyList<DailyCountDto> DailyCounts { get; init; } = [];
}

public sealed record DailyCountDto(DateOnly Date, int Count);

public sealed record SlowRequestSummaryDto(string Method, string Path, int Count, double AvgMs, double P95Ms, int MaxMs, DateTime LastSeenAt);

public sealed record SlowRequestDto(Guid Id, string Method, string Path, string RawPath, int DurationMs, int StatusCode, string? CompanyName, DateTime CreatedAt);

// ── Genel bakış ───────────────────────────────────────────────────────────────────────────────────

public sealed record OverviewDto(
    OverviewCompaniesDto Companies,
    int Branches,
    OverviewMembershipsDto Memberships,
    OverviewErrorsDto Errors,
    OverviewSlowDto SlowRequests,
    OverviewHealthDto Health,
    IReadOnlyList<HourCountDto> ErrorTrend,
    IReadOnlyList<ExpiringMembershipDto> ExpiringMemberships,
    IReadOnlyList<ErrorGroupDto> RecentErrors);

public sealed record OverviewCompaniesDto(int Total, int Active, int Closed);
public sealed record OverviewMembershipsDto(int Active, int ExpiringIn7Days, int Expired);
public sealed record OverviewErrorsDto(int Last24h, int OpenGroups);
public sealed record OverviewSlowDto(int Last24h);
public sealed record OverviewHealthDto(string Database, long UptimeSeconds, string? Version, DateTime ServerTimeUtc);
public sealed record HourCountDto(DateTime Hour, int Count);
public sealed record ExpiringMembershipDto(Guid CompanyId, string CompanyName, Guid BranchId, string BranchName, DateTime EndDate);

// ── Şirketler ─────────────────────────────────────────────────────────────────────────────────────

public sealed record CompanyListItemDto(
    Guid Id, string Name, string Slug, string OwnerName, string OwnerEmail, string OwnerPhone, int BranchCount,
    DateTime CreatedAt, DateTime? ClosedAt, DateTime? DeletionScheduledAt, DateTime? MembershipEndsAt,
    string MembershipState, DateTime? LastOrderAt);

public sealed record CompanyOwnerDto(Guid Id, string Name, string Email, string Phone);

public sealed record CompanyMembershipDto(Guid Id, string PlanType, string Status, DateTime StartDate, DateTime EndDate);

public sealed record CompanyBranchDto(Guid Id, string Name, int StaffCount, int TableCount, DateTime? LastOrderAt,
    int OrdersLast30Days, decimal RevenueLast30Days, CompanyMembershipDto? Membership);

public sealed record CompanyDetailDto(Guid Id, string Name, string Slug, DateTime CreatedAt, DateTime? ClosedAt,
    DateTime? DeletionScheduledAt, CompanyOwnerDto Owner, IReadOnlyList<CompanyBranchDto> Branches,
    IReadOnlyList<ErrorGroupDto> RecentErrors);

public sealed record MembershipPlanDto(string Value, string Label);

// ── Hareketler ────────────────────────────────────────────────────────────────────────────────────

public sealed record ActivityDto(Guid Id, DateTime CreatedAt, Guid CompanyId, string CompanyName, Guid BranchId, string BranchName,
    string ActorName, string Category, string Severity, string Action, string Message, string? EntityType, Guid? EntityId);

public sealed record ActivityFiltersDto(IReadOnlyList<string> Categories, IReadOnlyList<string> Severities);

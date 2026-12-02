using MediatR;
using Microsoft.EntityFrameworkCore;
using RestaurantBill.Application.Common;
using RestaurantBill.Application.Common.Platform;
using RestaurantBill.Application.DTOs.Platform;
using RestaurantBill.Application.Features.Platform.Errors;
using RestaurantBill.Application.Interfaces;
using RestaurantBill.Domain.Entities;
using RestaurantBill.Domain.Enums;
using RestaurantBill.Domain.Exceptions;

namespace RestaurantBill.Application.Features.Platform.Companies;

public sealed record PlatformCompaniesQuery(string? Search, string? Status, int? Page, int? PageSize) : IRequest<PlatformPage<CompanyListItemDto>>;

public sealed record PlatformCompanyDetailQuery(Guid Id) : IRequest<CompanyDetailDto>;

public sealed record SuspendCompanyCommand(PlatformActor Actor, Guid CompanyId, string? Reason) : IRequest<Unit>;

public sealed record ReactivateCompanyCommand(PlatformActor Actor, Guid CompanyId) : IRequest<Unit>;

public static class MembershipStates
{
    public const int ExpiringDays = 7;

    /// <summary>"active" | "expiring" (7 gün içinde biter) | "expired" (üyelik var ama geçerlisi yok) | "none".</summary>
    public static string For(DateTime? activeEndsAt, bool hasAnyMembership, DateTime nowUtc)
    {
        if (activeEndsAt is { } end)
            return end <= nowUtc.AddDays(ExpiringDays) ? "expiring" : "active";
        return hasAnyMembership ? "expired" : "none";
    }

    /// <summary>Kayıttaki durum + tarih: süresi geçmiş "Active" üyelik "Expired" görünür (süreyi kapatan bir iş yok).</summary>
    public static string EffectiveStatus(MembershipStatus status, DateTime endDate, DateTime nowUtc)
        => status == MembershipStatus.Active && endDate <= nowUtc ? nameof(MembershipStatus.Expired) : status.ToString();
}

public sealed class PlatformCompaniesQueryHandler : IRequestHandler<PlatformCompaniesQuery, PlatformPage<CompanyListItemDto>>
{
    private readonly IAppDbContext _db;
    private readonly TimeProvider _clock;

    public PlatformCompaniesQueryHandler(IAppDbContext db, TimeProvider clock)
    {
        _db = db;
        _clock = clock;
    }

    public async Task<PlatformPage<CompanyListItemDto>> Handle(PlatformCompaniesQuery request, CancellationToken cancellationToken)
    {
        (int page, int pageSize) = PlatformPage<CompanyListItemDto>.Normalize(request.Page, request.PageSize);
        DateTime now = _clock.GetUtcNow().UtcDateTime;

        IQueryable<Company> query = _db.Companies.AsNoTracking().Where(c => !c.IsDeleted);
        string status = (request.Status ?? "all").Trim().ToLowerInvariant();
        if (status == "active") query = query.Where(c => c.ClosedAt == null);
        else if (status == "closed") query = query.Where(c => c.ClosedAt != null);

        if (!string.IsNullOrWhiteSpace(request.Search))
        {
            string pattern = $"%{request.Search.Trim()}%";
            query = query.Where(c => EF.Functions.ILike(c.Name, pattern)
                || EF.Functions.ILike(c.Slug, pattern)
                || EF.Functions.ILike(c.OwnerUser.FullName, pattern)
                || EF.Functions.ILike(c.OwnerUser.Email, pattern)
                || EF.Functions.ILike(c.OwnerUser.PhoneNumber, pattern));
        }

        int total = await query.CountAsync(cancellationToken);

        // Tek sorgu: şube sayısı ve üyelik bilgisi ilişkili alt sorgularla (N+1 yok).
        var rows = await query
            .OrderByDescending(c => c.CreatedAt).ThenBy(c => c.Id)
            .Skip((page - 1) * pageSize).Take(pageSize)
            .Select(c => new
            {
                c.Id,
                c.Name,
                c.Slug,
                OwnerName = c.OwnerUser.FullName,
                OwnerEmail = c.OwnerUser.Email,
                OwnerPhone = c.OwnerUser.PhoneNumber,
                BranchCount = _db.Branches.Count(b => b.CompanyId == c.Id && !b.IsDeleted),
                c.CreatedAt,
                c.ClosedAt,
                c.DeletionScheduledAt,
                MembershipEndsAt = _db.Memberships
                    .Where(m => !m.IsDeleted && m.Status == MembershipStatus.Active && m.EndDate > now
                        && _db.Branches.Any(b => b.Id == m.BranchId && b.CompanyId == c.Id && !b.IsDeleted))
                    .Min(m => (DateTime?)m.EndDate),
                HasAnyMembership = _db.Memberships
                    .Any(m => !m.IsDeleted && _db.Branches.Any(b => b.Id == m.BranchId && b.CompanyId == c.Id && !b.IsDeleted))
            })
            .ToListAsync(cancellationToken);

        // Son sipariş: sayfadaki şirketlerin şubeleri için tek gruplu sorgu.
        List<Guid> companyIds = rows.Select(r => r.Id).ToList();
        var branchCompany = await _db.Branches.AsNoTracking()
            .Where(b => companyIds.Contains(b.CompanyId))
            .Select(b => new { b.Id, b.CompanyId })
            .ToListAsync(cancellationToken);
        List<Guid> branchIds = branchCompany.Select(b => b.Id).ToList();
        var lastOrders = await _db.Orders.AsNoTracking()
            .Where(o => branchIds.Contains(o.BranchId))
            .GroupBy(o => o.BranchId)
            .Select(g => new { BranchId = g.Key, Last = g.Max(o => o.CreatedAt) })
            .ToListAsync(cancellationToken);
        Dictionary<Guid, DateTime> lastOrderByCompany = lastOrders
            .Join(branchCompany, o => o.BranchId, b => b.Id, (o, b) => new { b.CompanyId, o.Last })
            .GroupBy(x => x.CompanyId)
            .ToDictionary(g => g.Key, g => g.Max(x => x.Last));

        List<CompanyListItemDto> items = rows.Select(r => new CompanyListItemDto(
                r.Id, r.Name, r.Slug, r.OwnerName, r.OwnerEmail, r.OwnerPhone, r.BranchCount, r.CreatedAt, r.ClosedAt,
                r.DeletionScheduledAt, r.MembershipEndsAt, MembershipStates.For(r.MembershipEndsAt, r.HasAnyMembership, now),
                lastOrderByCompany.TryGetValue(r.Id, out DateTime last) ? last : null))
            .ToList();

        return new PlatformPage<CompanyListItemDto>(items, total, page, pageSize);
    }
}

public sealed class PlatformCompanyDetailQueryHandler : IRequestHandler<PlatformCompanyDetailQuery, CompanyDetailDto>
{
    private readonly IAppDbContext _db;
    private readonly TimeProvider _clock;

    public PlatformCompanyDetailQueryHandler(IAppDbContext db, TimeProvider clock)
    {
        _db = db;
        _clock = clock;
    }

    public async Task<CompanyDetailDto> Handle(PlatformCompanyDetailQuery request, CancellationToken cancellationToken)
    {
        DateTime now = _clock.GetUtcNow().UtcDateTime;
        DateTime since = now.AddDays(-30);

        var company = await _db.Companies.AsNoTracking()
            .Where(c => c.Id == request.Id && !c.IsDeleted)
            .Select(c => new
            {
                c.Id, c.Name, c.Slug, c.CreatedAt, c.ClosedAt, c.DeletionScheduledAt,
                Owner = new CompanyOwnerDto(c.OwnerUser.Id, c.OwnerUser.FullName, c.OwnerUser.Email, c.OwnerUser.PhoneNumber)
            })
            .FirstOrDefaultAsync(cancellationToken)
            ?? throw new NotFoundException("Şirket bulunamadı.");

        var branches = await _db.Branches.AsNoTracking()
            .Where(b => b.CompanyId == company.Id && !b.IsDeleted)
            .OrderBy(b => b.CreatedAt)
            .Select(b => new { b.Id, b.BranchName })
            .ToListAsync(cancellationToken);
        List<Guid> ids = branches.Select(b => b.Id).ToList();

        // Her ölçü tek gruplu sorgu (şube başına sorgu yok).
        Dictionary<Guid, int> staff = (await _db.UserBranches.AsNoTracking()
                .CurrentStaff()
                .Where(ub => ids.Contains(ub.BranchId))
                .GroupBy(ub => ub.BranchId).Select(g => new { g.Key, Count = g.Count() })
                .ToListAsync(cancellationToken))
            .ToDictionary(x => x.Key, x => x.Count);
        Dictionary<Guid, int> tables = (await _db.Tables.AsNoTracking()
                .Where(t => ids.Contains(t.Region.BranchId) && !t.IsDeleted)
                .GroupBy(t => t.Region.BranchId).Select(g => new { g.Key, Count = g.Count() })
                .ToListAsync(cancellationToken))
            .ToDictionary(x => x.Key, x => x.Count);
        Dictionary<Guid, DateTime> lastOrder = (await _db.Orders.AsNoTracking()
                .Where(o => ids.Contains(o.BranchId))
                .GroupBy(o => o.BranchId).Select(g => new { g.Key, Last = g.Max(o => o.CreatedAt) })
                .ToListAsync(cancellationToken))
            .ToDictionary(x => x.Key, x => x.Last);
        Dictionary<Guid, int> orders30 = (await _db.Orders.AsNoTracking()
                .Where(o => ids.Contains(o.BranchId) && o.CreatedAt >= since && o.Status != OrderStatus.Cancelled)
                .GroupBy(o => o.BranchId).Select(g => new { g.Key, Count = g.Count() })
                .ToListAsync(cancellationToken))
            .ToDictionary(x => x.Key, x => x.Count);
        Dictionary<Guid, decimal> revenue30 = (await _db.Payments.AsNoTracking()
                .Where(p => ids.Contains(p.CashRegister.BranchId) && p.CreatedAt >= since && !p.IsDeleted)
                .GroupBy(p => p.CashRegister.BranchId).Select(g => new { g.Key, Sum = g.Sum(p => p.TotalAmount) })
                .ToListAsync(cancellationToken))
            .ToDictionary(x => x.Key, x => x.Sum);
        // Şube başına en güncel üyelik (aktif olan önce, sonra en geç biten).
        var memberships = await _db.Memberships.AsNoTracking()
            .Where(m => ids.Contains(m.BranchId) && !m.IsDeleted)
            .Select(m => new { m.Id, m.BranchId, m.PlanType, m.Status, m.StartDate, m.EndDate, m.CreatedAt })
            .ToListAsync(cancellationToken);
        Dictionary<Guid, CompanyMembershipDto> membershipByBranch = memberships
            .GroupBy(m => m.BranchId)
            .ToDictionary(g => g.Key, g =>
            {
                var m = g.OrderByDescending(x => x.Status == MembershipStatus.Active && x.EndDate > now)
                    .ThenByDescending(x => x.EndDate).ThenByDescending(x => x.CreatedAt).First();
                return new CompanyMembershipDto(m.Id, m.PlanType.ToString(), MembershipStates.EffectiveStatus(m.Status, m.EndDate, now), m.StartDate, m.EndDate);
            });

        List<CompanyBranchDto> branchDtos = branches.Select(b => new CompanyBranchDto(
                b.Id, b.BranchName, staff.GetValueOrDefault(b.Id), tables.GetValueOrDefault(b.Id),
                lastOrder.TryGetValue(b.Id, out DateTime lo) ? lo : null,
                orders30.GetValueOrDefault(b.Id), revenue30.GetValueOrDefault(b.Id),
                membershipByBranch.GetValueOrDefault(b.Id)))
            .ToList();

        List<ErrorGroupDto> recentErrors = await _db.ErrorGroups.AsNoTracking()
            .Where(g => g.CompanyId == company.Id)
            .OrderByDescending(g => g.LastSeenAt)
            .Take(5)
            .Select(ErrorGroupProjection.ToDto)
            .ToListAsync(cancellationToken);

        return new CompanyDetailDto(company.Id, company.Name, company.Slug, company.CreatedAt, company.ClosedAt,
            company.DeletionScheduledAt, company.Owner, branchDtos, recentErrors);
    }
}

public sealed class SuspendCompanyCommandHandler : IRequestHandler<SuspendCompanyCommand, Unit>
{
    private readonly IAppDbContext _db;
    private readonly CompanyClosureCache _closureCache;
    private readonly TimeProvider _clock;

    public SuspendCompanyCommandHandler(IAppDbContext db, CompanyClosureCache closureCache, TimeProvider clock)
    {
        _db = db;
        _closureCache = closureCache;
        _clock = clock;
    }

    public async Task<Unit> Handle(SuspendCompanyCommand request, CancellationToken cancellationToken)
    {
        Company company = await _db.Companies.FirstOrDefaultAsync(c => c.Id == request.CompanyId && !c.IsDeleted, cancellationToken)
            ?? throw new NotFoundException("Şirket bulunamadı.");

        DateTime now = _clock.GetUtcNow().UtcDateTime;
        company.Close(now);
        string? reason = string.IsNullOrWhiteSpace(request.Reason) ? null : request.Reason.Trim();
        PlatformAudit.Add(_db, request.Actor, "company.suspend", "company", company.Id.ToString(), company.Name,
            before: new { closedAt = (DateTime?)null },
            after: new { closedAt = company.ClosedAt, deletionScheduledAt = company.DeletionScheduledAt, reason });
        await _db.SaveChangesAsync(cancellationToken);
        _closureCache.Set(company.Id, true, now);
        return Unit.Value;
    }
}

public sealed class ReactivateCompanyCommandHandler : IRequestHandler<ReactivateCompanyCommand, Unit>
{
    private readonly IAppDbContext _db;
    private readonly CompanyClosureCache _closureCache;
    private readonly TimeProvider _clock;

    public ReactivateCompanyCommandHandler(IAppDbContext db, CompanyClosureCache closureCache, TimeProvider clock)
    {
        _db = db;
        _closureCache = closureCache;
        _clock = clock;
    }

    public async Task<Unit> Handle(ReactivateCompanyCommand request, CancellationToken cancellationToken)
    {
        Company company = await _db.Companies.FirstOrDefaultAsync(c => c.Id == request.CompanyId && !c.IsDeleted, cancellationToken)
            ?? throw new NotFoundException("Şirket bulunamadı.");

        var before = new { closedAt = company.ClosedAt, deletionScheduledAt = company.DeletionScheduledAt };
        company.CancelClosure();
        PlatformAudit.Add(_db, request.Actor, "company.reactivate", "company", company.Id.ToString(), company.Name,
            before: before, after: new { closedAt = (DateTime?)null });
        await _db.SaveChangesAsync(cancellationToken);
        _closureCache.Set(company.Id, false, _clock.GetUtcNow().UtcDateTime);
        return Unit.Value;
    }
}

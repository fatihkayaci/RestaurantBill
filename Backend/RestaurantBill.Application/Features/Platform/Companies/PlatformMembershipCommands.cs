using MediatR;
using Microsoft.EntityFrameworkCore;
using RestaurantBill.Application.Common.Platform;
using RestaurantBill.Application.DTOs.Platform;
using RestaurantBill.Application.Interfaces;
using RestaurantBill.Domain.Entities;
using RestaurantBill.Domain.Enums;
using RestaurantBill.Domain.Exceptions;

namespace RestaurantBill.Application.Features.Platform.Companies;

public sealed record MembershipPlansQuery : IRequest<IReadOnlyList<MembershipPlanDto>>;

public sealed record CreateBranchMembershipCommand(PlatformActor Actor, Guid BranchId, string PlanType, DateTime StartDate, DateTime EndDate) : IRequest<IdDto>;

public sealed record ExtendMembershipCommand(PlatformActor Actor, Guid MembershipId, DateTime EndDate) : IRequest<Unit>;

public sealed record CancelMembershipCommand(PlatformActor Actor, Guid MembershipId) : IRequest<Unit>;

public static class MembershipPlans
{
    public static string Label(MembershipPlanType plan) => plan switch
    {
        MembershipPlanType.Free => "Ücretsiz",
        MembershipPlanType.Basic => "Temel",
        MembershipPlanType.Premium => "Premium",
        _ => plan.ToString()
    };

    public static MembershipPlanType Parse(string? value)
    {
        if (!string.IsNullOrWhiteSpace(value)
            && Enum.TryParse(value.Trim(), ignoreCase: true, out MembershipPlanType plan)
            && Enum.IsDefined(plan))
            return plan;
        throw new DomainException("Geçersiz üyelik planı.");
    }

    public static DateTime AsUtc(DateTime value) => value.Kind switch
    {
        DateTimeKind.Utc => value,
        DateTimeKind.Local => value.ToUniversalTime(),
        _ => DateTime.SpecifyKind(value, DateTimeKind.Utc)
    };
}

public sealed class MembershipPlansQueryHandler : IRequestHandler<MembershipPlansQuery, IReadOnlyList<MembershipPlanDto>>
{
    public Task<IReadOnlyList<MembershipPlanDto>> Handle(MembershipPlansQuery request, CancellationToken cancellationToken)
        => Task.FromResult<IReadOnlyList<MembershipPlanDto>>(Enum.GetValues<MembershipPlanType>()
            .Select(p => new MembershipPlanDto(p.ToString(), MembershipPlans.Label(p)))
            .ToList());
}

public sealed class CreateBranchMembershipCommandHandler : IRequestHandler<CreateBranchMembershipCommand, IdDto>
{
    private readonly IAppDbContext _db;
    private readonly TimeProvider _clock;

    public CreateBranchMembershipCommandHandler(IAppDbContext db, TimeProvider clock)
    {
        _db = db;
        _clock = clock;
    }

    public async Task<IdDto> Handle(CreateBranchMembershipCommand request, CancellationToken cancellationToken)
    {
        var branch = await _db.Branches.AsNoTracking()
            .Where(b => b.Id == request.BranchId && !b.IsDeleted)
            .Select(b => new { b.Id, b.BranchName, CompanyName = b.Company.Name })
            .FirstOrDefaultAsync(cancellationToken)
            ?? throw new NotFoundException("Şube bulunamadı.");

        MembershipPlanType plan = MembershipPlans.Parse(request.PlanType);
        DateTime now = _clock.GetUtcNow().UtcDateTime;
        bool hasActive = await _db.Memberships.AnyAsync(m => m.BranchId == branch.Id && !m.IsDeleted
            && m.Status == MembershipStatus.Active && m.EndDate > now, cancellationToken);
        if (hasActive)
            throw new DomainException("Bu şubenin geçerli bir üyeliği var; uzatın ya da önce iptal edin.");

        Membership membership = Membership.Create(branch.Id, plan, MembershipPlans.AsUtc(request.StartDate), MembershipPlans.AsUtc(request.EndDate));
        _db.Memberships.Add(membership);
        PlatformAudit.Add(_db, request.Actor, "membership.create", "membership", membership.Id.ToString(),
            $"{branch.CompanyName} / {branch.BranchName}",
            after: new { planType = plan.ToString(), membership.StartDate, membership.EndDate });
        await _db.SaveChangesAsync(cancellationToken);
        return new IdDto(membership.Id);
    }
}

public sealed class ExtendMembershipCommandHandler : IRequestHandler<ExtendMembershipCommand, Unit>
{
    private readonly IAppDbContext _db;

    public ExtendMembershipCommandHandler(IAppDbContext db) => _db = db;

    public async Task<Unit> Handle(ExtendMembershipCommand request, CancellationToken cancellationToken)
    {
        Membership membership = await _db.Memberships.FirstOrDefaultAsync(m => m.Id == request.MembershipId && !m.IsDeleted, cancellationToken)
            ?? throw new NotFoundException("Üyelik bulunamadı.");

        var before = new { membership.EndDate, status = membership.Status.ToString() };
        membership.Extend(MembershipPlans.AsUtc(request.EndDate));
        PlatformAudit.Add(_db, request.Actor, "membership.extend", "membership", membership.Id.ToString(),
            await TargetNameAsync(_db, membership.BranchId, cancellationToken),
            before: before, after: new { membership.EndDate, status = membership.Status.ToString() });
        await _db.SaveChangesAsync(cancellationToken);
        return Unit.Value;
    }

    internal static async Task<string?> TargetNameAsync(IAppDbContext db, Guid branchId, CancellationToken cancellationToken)
        => await db.Branches.AsNoTracking().Where(b => b.Id == branchId)
            .Select(b => b.Company.Name + " / " + b.BranchName)
            .FirstOrDefaultAsync(cancellationToken);
}

public sealed class CancelMembershipCommandHandler : IRequestHandler<CancelMembershipCommand, Unit>
{
    private readonly IAppDbContext _db;

    public CancelMembershipCommandHandler(IAppDbContext db) => _db = db;

    public async Task<Unit> Handle(CancelMembershipCommand request, CancellationToken cancellationToken)
    {
        Membership membership = await _db.Memberships.FirstOrDefaultAsync(m => m.Id == request.MembershipId && !m.IsDeleted, cancellationToken)
            ?? throw new NotFoundException("Üyelik bulunamadı.");

        string before = membership.Status.ToString();
        membership.Cancel();
        PlatformAudit.Add(_db, request.Actor, "membership.cancel", "membership", membership.Id.ToString(),
            await ExtendMembershipCommandHandler.TargetNameAsync(_db, membership.BranchId, cancellationToken),
            before: new { status = before }, after: new { status = membership.Status.ToString() });
        await _db.SaveChangesAsync(cancellationToken);
        return Unit.Value;
    }
}

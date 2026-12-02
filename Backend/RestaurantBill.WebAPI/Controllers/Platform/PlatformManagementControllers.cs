using MediatR;
using Microsoft.AspNetCore.Mvc;
using RestaurantBill.Application.DTOs.Platform;
using RestaurantBill.Application.Features.Platform.Activity;
using RestaurantBill.Application.Features.Platform.Companies;
using RestaurantBill.Application.Features.Platform.Errors;
using RestaurantBill.Application.Features.Platform.Overview;
using RestaurantBill.Application.Features.Platform.SlowRequests;

namespace RestaurantBill.WebAPI.Controllers.Platform;

[Route("api/platform/overview")]
public class PlatformOverviewController : PlatformControllerBase
{
    private readonly IMediator _mediator;

    public PlatformOverviewController(IMediator mediator) => _mediator = mediator;

    [HttpGet]
    public async Task<ActionResult<OverviewDto>> Get(CancellationToken cancellationToken)
        => Ok(await _mediator.Send(new PlatformOverviewQuery(), cancellationToken));
}

[Route("api/platform")]
public class PlatformCompaniesController : PlatformControllerBase
{
    private readonly IMediator _mediator;

    public PlatformCompaniesController(IMediator mediator) => _mediator = mediator;

    public sealed record SuspendRequest(string? Reason);
    public sealed record CreateMembershipRequest(string PlanType, DateTime StartDate, DateTime EndDate);
    public sealed record ExtendMembershipRequest(DateTime EndDate);

    [HttpGet("companies")]
    public async Task<ActionResult<PlatformPage<CompanyListItemDto>>> List([FromQuery] string? search, [FromQuery] string? status,
        [FromQuery] int? page, [FromQuery] int? pageSize, CancellationToken cancellationToken)
        => Ok(await _mediator.Send(new PlatformCompaniesQuery(search, status, page, pageSize), cancellationToken));

    [HttpGet("companies/{id:guid}")]
    public async Task<ActionResult<CompanyDetailDto>> Detail(Guid id, CancellationToken cancellationToken)
        => Ok(await _mediator.Send(new PlatformCompanyDetailQuery(id), cancellationToken));

    /// <summary>Şirketi durdurur (Company.Close). Not: kapatılan şirket 30 gün sonra kalıcı silinir (CompanyPurgeService).</summary>
    [HttpPost("companies/{id:guid}/suspend")]
    public async Task<IActionResult> Suspend(Guid id, [FromBody] SuspendRequest? request, CancellationToken cancellationToken)
    {
        await _mediator.Send(new SuspendCompanyCommand(Actor, id, request?.Reason), cancellationToken);
        return NoContent();
    }

    [HttpPost("companies/{id:guid}/reactivate")]
    public async Task<IActionResult> Reactivate(Guid id, CancellationToken cancellationToken)
    {
        await _mediator.Send(new ReactivateCompanyCommand(Actor, id), cancellationToken);
        return NoContent();
    }

    [HttpGet("membership-plans")]
    public async Task<ActionResult<IReadOnlyList<MembershipPlanDto>>> Plans(CancellationToken cancellationToken)
        => Ok(await _mediator.Send(new MembershipPlansQuery(), cancellationToken));

    [HttpPost("branches/{branchId:guid}/membership")]
    public async Task<ActionResult<IdDto>> CreateMembership(Guid branchId, [FromBody] CreateMembershipRequest request, CancellationToken cancellationToken)
        => Ok(await _mediator.Send(new CreateBranchMembershipCommand(Actor, branchId, request.PlanType, request.StartDate, request.EndDate), cancellationToken));

    [HttpPost("memberships/{id:guid}/extend")]
    public async Task<IActionResult> Extend(Guid id, [FromBody] ExtendMembershipRequest request, CancellationToken cancellationToken)
    {
        await _mediator.Send(new ExtendMembershipCommand(Actor, id, request.EndDate), cancellationToken);
        return NoContent();
    }

    [HttpPost("memberships/{id:guid}/cancel")]
    public async Task<IActionResult> Cancel(Guid id, CancellationToken cancellationToken)
    {
        await _mediator.Send(new CancelMembershipCommand(Actor, id), cancellationToken);
        return NoContent();
    }
}

[Route("api/platform/activity")]
public class PlatformActivityController : PlatformControllerBase
{
    private readonly IMediator _mediator;

    public PlatformActivityController(IMediator mediator) => _mediator = mediator;

    [HttpGet]
    public async Task<ActionResult<PlatformPage<ActivityDto>>> List([FromQuery] Guid? companyId, [FromQuery] string? severity,
        [FromQuery] string? category, [FromQuery] string? search, [FromQuery] int? page, [FromQuery] int? pageSize,
        CancellationToken cancellationToken)
        => Ok(await _mediator.Send(new PlatformActivityQuery(companyId, severity, category, search, page, pageSize), cancellationToken));

    [HttpGet("filters")]
    public async Task<ActionResult<ActivityFiltersDto>> Filters(CancellationToken cancellationToken)
        => Ok(await _mediator.Send(new PlatformActivityFiltersQuery(), cancellationToken));
}

[Route("api/platform/errors")]
public class PlatformErrorsController : PlatformControllerBase
{
    private readonly IMediator _mediator;

    public PlatformErrorsController(IMediator mediator) => _mediator = mediator;

    /// <summary>Gruplu hatalar; status varsayılanı "open".</summary>
    [HttpGet]
    public async Task<ActionResult<PlatformPage<ErrorGroupDto>>> List([FromQuery] string? status, [FromQuery] string? source,
        [FromQuery] Guid? companyId, [FromQuery] string? search, [FromQuery] int? page, [FromQuery] int? pageSize,
        CancellationToken cancellationToken)
        => Ok(await _mediator.Send(new PlatformErrorsQuery(status, source, companyId, search, page, pageSize), cancellationToken));

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<ErrorGroupDetailDto>> Detail(Guid id, CancellationToken cancellationToken)
        => Ok(await _mediator.Send(new PlatformErrorDetailQuery(id), cancellationToken));

    [HttpPost("{id:guid}/resolve")]
    public async Task<IActionResult> Resolve(Guid id, CancellationToken cancellationToken)
    {
        await _mediator.Send(new SetErrorResolvedCommand(Actor, id, true), cancellationToken);
        return NoContent();
    }

    [HttpPost("{id:guid}/reopen")]
    public async Task<IActionResult> Reopen(Guid id, CancellationToken cancellationToken)
    {
        await _mediator.Send(new SetErrorResolvedCommand(Actor, id, false), cancellationToken);
        return NoContent();
    }
}

[Route("api/platform/slow-requests")]
public class PlatformSlowRequestsController : PlatformControllerBase
{
    private readonly IMediator _mediator;

    public PlatformSlowRequestsController(IMediator mediator) => _mediator = mediator;

    [HttpGet("summary")]
    public async Task<ActionResult<IReadOnlyList<SlowRequestSummaryDto>>> Summary([FromQuery] int? hours, CancellationToken cancellationToken)
        => Ok(await _mediator.Send(new SlowRequestSummaryQuery(hours), cancellationToken));

    [HttpGet]
    public async Task<ActionResult<PlatformPage<SlowRequestDto>>> List([FromQuery] string? path, [FromQuery] int? page, [FromQuery] int? pageSize,
        CancellationToken cancellationToken)
        => Ok(await _mediator.Send(new SlowRequestsQuery(path, page, pageSize), cancellationToken));
}

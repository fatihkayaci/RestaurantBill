using MediatR;
using Microsoft.AspNetCore.Mvc;
using RestaurantBill.Application.DTOs.Platform;
using RestaurantBill.Application.Features.Platform.Admins;
using RestaurantBill.Application.Features.Platform.Audit;
using RestaurantBill.Application.Features.Platform.Auth;

namespace RestaurantBill.WebAPI.Controllers.Platform;

[Route("api/platform/sessions")]
public class PlatformSessionsController : PlatformControllerBase
{
    private readonly IMediator _mediator;

    public PlatformSessionsController(IMediator mediator) => _mediator = mediator;

    /// <summary>Kendi açık oturumları.</summary>
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<PlatformSessionDto>>> List(CancellationToken cancellationToken)
        => Ok(await _mediator.Send(new PlatformSessionsQuery(AdminId, SessionId), cancellationToken));

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Revoke(Guid id, CancellationToken cancellationToken)
    {
        await _mediator.Send(new PlatformRevokeSessionCommand(Actor, id), cancellationToken);
        return NoContent();
    }
}

[Route("api/platform/admins")]
public class PlatformAdminsController : PlatformControllerBase
{
    private readonly IMediator _mediator;

    public PlatformAdminsController(IMediator mediator) => _mediator = mediator;

    public sealed record CreateAdminRequest(string Name, string Email, string Password);

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<PlatformAdminListItemDto>>> List(CancellationToken cancellationToken)
        => Ok(await _mediator.Send(new PlatformAdminsQuery(), cancellationToken));

    /// <summary>Yeni yönetici; ilk girişte 2FA kurar.</summary>
    [HttpPost]
    public async Task<ActionResult<IdDto>> Create([FromBody] CreateAdminRequest request, CancellationToken cancellationToken)
        => Ok(await _mediator.Send(new CreatePlatformAdminCommand(Actor, request.Name, request.Email, request.Password), cancellationToken));

    [HttpPost("{id:guid}/deactivate")]
    public async Task<IActionResult> Deactivate(Guid id, CancellationToken cancellationToken)
    {
        await _mediator.Send(new SetPlatformAdminActiveCommand(Actor, id, false), cancellationToken);
        return NoContent();
    }

    [HttpPost("{id:guid}/activate")]
    public async Task<IActionResult> Activate(Guid id, CancellationToken cancellationToken)
    {
        await _mediator.Send(new SetPlatformAdminActiveCommand(Actor, id, true), cancellationToken);
        return NoContent();
    }
}

[Route("api/platform/audit")]
public class PlatformAuditController : PlatformControllerBase
{
    private readonly IMediator _mediator;

    public PlatformAuditController(IMediator mediator) => _mediator = mediator;

    [HttpGet]
    public async Task<ActionResult<PlatformPage<PlatformAuditDto>>> List([FromQuery] int? page, [FromQuery] int? pageSize, CancellationToken cancellationToken)
        => Ok(await _mediator.Send(new PlatformAuditQuery(page, pageSize), cancellationToken));
}

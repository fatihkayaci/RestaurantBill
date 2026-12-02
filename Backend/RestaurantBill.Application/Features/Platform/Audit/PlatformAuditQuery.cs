using MediatR;
using Microsoft.EntityFrameworkCore;
using RestaurantBill.Application.DTOs.Platform;
using RestaurantBill.Application.Interfaces;

namespace RestaurantBill.Application.Features.Platform.Audit;

public sealed record PlatformAuditQuery(int? Page, int? PageSize) : IRequest<PlatformPage<PlatformAuditDto>>;

public sealed class PlatformAuditQueryHandler : IRequestHandler<PlatformAuditQuery, PlatformPage<PlatformAuditDto>>
{
    private readonly IAppDbContext _db;

    public PlatformAuditQueryHandler(IAppDbContext db) => _db = db;

    public async Task<PlatformPage<PlatformAuditDto>> Handle(PlatformAuditQuery request, CancellationToken cancellationToken)
    {
        (int page, int pageSize) = PlatformPage<PlatformAuditDto>.Normalize(request.Page, request.PageSize);
        var query = _db.PlatformAuditEntries.AsNoTracking();
        int total = await query.CountAsync(cancellationToken);
        List<PlatformAuditDto> items = await query
            .OrderByDescending(e => e.CreatedAt).ThenByDescending(e => e.Id)
            .Skip((page - 1) * pageSize).Take(pageSize)
            .Select(e => new PlatformAuditDto(e.Id, e.AdminName, e.Action, e.TargetType, e.TargetId, e.TargetName, e.Before, e.After, e.Ip, e.CreatedAt))
            .ToListAsync(cancellationToken);
        return new PlatformPage<PlatformAuditDto>(items, total, page, pageSize);
    }
}

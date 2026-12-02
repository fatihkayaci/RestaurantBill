using MediatR;
using Microsoft.EntityFrameworkCore;
using RestaurantBill.Application.DTOs.Platform;
using RestaurantBill.Application.Interfaces;
using RestaurantBill.Domain.Entities;
using RestaurantBill.Domain.Enums;

namespace RestaurantBill.Application.Features.Platform.Activity;

/// <summary>Restoranların kendi işlem kayıtları (AuditLog), tüm şirketler.</summary>
public sealed record PlatformActivityQuery(Guid? CompanyId, string? Severity, string? Category, string? Search, int? Page, int? PageSize)
    : IRequest<PlatformPage<ActivityDto>>;

public sealed record PlatformActivityFiltersQuery : IRequest<ActivityFiltersDto>;

public sealed class PlatformActivityQueryHandler : IRequestHandler<PlatformActivityQuery, PlatformPage<ActivityDto>>
{
    private readonly IAppDbContext _db;

    public PlatformActivityQueryHandler(IAppDbContext db) => _db = db;

    public async Task<PlatformPage<ActivityDto>> Handle(PlatformActivityQuery request, CancellationToken cancellationToken)
    {
        (int page, int pageSize) = PlatformPage<ActivityDto>.Normalize(request.Page, request.PageSize);
        IQueryable<AuditLog> query = _db.AuditLogs.AsNoTracking();

        if (request.CompanyId is { } companyId)
            query = query.Where(l => l.Branch.CompanyId == companyId);
        if (!string.IsNullOrWhiteSpace(request.Severity) && Enum.TryParse(request.Severity, true, out AuditLogSeverity severity))
            query = query.Where(l => l.Severity == severity);
        if (!string.IsNullOrWhiteSpace(request.Category) && Enum.TryParse(request.Category, true, out AuditLogCategory category))
            query = query.Where(l => l.Category == category);
        if (!string.IsNullOrWhiteSpace(request.Search))
        {
            string pattern = $"%{request.Search.Trim()}%";
            query = query.Where(l => EF.Functions.ILike(l.ActorName, pattern)
                || EF.Functions.ILike(l.Message, pattern)
                || EF.Functions.ILike(l.Action, pattern));
        }

        int total = await query.CountAsync(cancellationToken);
        var rows = await query
            .OrderByDescending(l => l.CreatedAt).ThenByDescending(l => l.Id)
            .Skip((page - 1) * pageSize).Take(pageSize)
            .Select(l => new
            {
                l.Id, l.CreatedAt, l.Branch.CompanyId, CompanyName = l.Branch.Company.Name, l.BranchId,
                BranchName = l.Branch.BranchName, l.ActorName, l.Category, l.Severity, l.Action, l.Message, l.EntityType, l.EntityId
            })
            .ToListAsync(cancellationToken);

        List<ActivityDto> items = rows.Select(r => new ActivityDto(r.Id, r.CreatedAt, r.CompanyId, r.CompanyName, r.BranchId, r.BranchName,
                r.ActorName, r.Category.ToString(), r.Severity.ToString(), r.Action, r.Message, r.EntityType, r.EntityId))
            .ToList();
        return new PlatformPage<ActivityDto>(items, total, page, pageSize);
    }
}

public sealed class PlatformActivityFiltersQueryHandler : IRequestHandler<PlatformActivityFiltersQuery, ActivityFiltersDto>
{
    public Task<ActivityFiltersDto> Handle(PlatformActivityFiltersQuery request, CancellationToken cancellationToken)
        => Task.FromResult(new ActivityFiltersDto(
            Enum.GetNames<AuditLogCategory>(),
            Enum.GetNames<AuditLogSeverity>()));
}

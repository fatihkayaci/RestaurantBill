using System.Linq.Expressions;
using MediatR;
using Microsoft.EntityFrameworkCore;
using RestaurantBill.Application.Common.Platform;
using RestaurantBill.Application.DTOs.Platform;
using RestaurantBill.Application.Interfaces;
using RestaurantBill.Domain.Entities.Platform;
using RestaurantBill.Domain.Exceptions;

namespace RestaurantBill.Application.Features.Platform.Errors;

public sealed record PlatformErrorsQuery(string? Status, string? Source, Guid? CompanyId, string? Search, int? Page, int? PageSize)
    : IRequest<PlatformPage<ErrorGroupDto>>;

public sealed record PlatformErrorDetailQuery(Guid Id) : IRequest<ErrorGroupDetailDto>;

public sealed record SetErrorResolvedCommand(PlatformActor Actor, Guid Id, bool Resolved) : IRequest<Unit>;

public static class ErrorGroupProjection
{
    public static readonly Expression<Func<ErrorGroup, ErrorGroupDto>> ToDto = g => new ErrorGroupDto
    {
        Id = g.Id,
        Source = g.Source,
        Level = g.Level,
        ExceptionType = g.ExceptionType,
        Message = g.Message,
        Method = g.Method,
        Path = g.Path,
        StatusCode = g.StatusCode,
        CompanyId = g.CompanyId,
        CompanyName = g.CompanyName,
        Count = g.Count,
        FirstSeenAt = g.FirstSeenAt,
        LastSeenAt = g.LastSeenAt,
        IsResolved = g.IsResolved,
        ResolvedAt = g.ResolvedAt
    };
}

public sealed class PlatformErrorsQueryHandler : IRequestHandler<PlatformErrorsQuery, PlatformPage<ErrorGroupDto>>
{
    private readonly IAppDbContext _db;

    public PlatformErrorsQueryHandler(IAppDbContext db) => _db = db;

    public async Task<PlatformPage<ErrorGroupDto>> Handle(PlatformErrorsQuery request, CancellationToken cancellationToken)
    {
        (int page, int pageSize) = PlatformPage<ErrorGroupDto>.Normalize(request.Page, request.PageSize);
        IQueryable<ErrorGroup> query = _db.ErrorGroups.AsNoTracking();

        string status = (request.Status ?? "open").Trim().ToLowerInvariant();
        if (status == "open") query = query.Where(g => !g.IsResolved);
        else if (status == "resolved") query = query.Where(g => g.IsResolved);

        if (!string.IsNullOrWhiteSpace(request.Source))
        {
            string source = request.Source.Trim().ToLowerInvariant();
            query = query.Where(g => g.Source == source);
        }
        if (request.CompanyId is { } companyId)
            query = query.Where(g => g.CompanyId == companyId);
        if (!string.IsNullOrWhiteSpace(request.Search))
        {
            string pattern = $"%{request.Search.Trim()}%";
            query = query.Where(g => EF.Functions.ILike(g.Message, pattern)
                || (g.ExceptionType != null && EF.Functions.ILike(g.ExceptionType, pattern))
                || (g.Path != null && EF.Functions.ILike(g.Path, pattern))
                || (g.CompanyName != null && EF.Functions.ILike(g.CompanyName, pattern)));
        }

        int total = await query.CountAsync(cancellationToken);
        List<ErrorGroupDto> items = await query
            .OrderByDescending(g => g.LastSeenAt).ThenBy(g => g.Id)
            .Skip((page - 1) * pageSize).Take(pageSize)
            .Select(ErrorGroupProjection.ToDto)
            .ToListAsync(cancellationToken);
        return new PlatformPage<ErrorGroupDto>(items, total, page, pageSize);
    }
}

public sealed class PlatformErrorDetailQueryHandler : IRequestHandler<PlatformErrorDetailQuery, ErrorGroupDetailDto>
{
    public const int DailyCountDays = 14;

    private readonly IAppDbContext _db;
    private readonly TimeProvider _clock;

    public PlatformErrorDetailQueryHandler(IAppDbContext db, TimeProvider clock)
    {
        _db = db;
        _clock = clock;
    }

    public async Task<ErrorGroupDetailDto> Handle(PlatformErrorDetailQuery request, CancellationToken cancellationToken)
    {
        ErrorGroup g = await _db.ErrorGroups.AsNoTracking().FirstOrDefaultAsync(x => x.Id == request.Id, cancellationToken)
            ?? throw new NotFoundException("Hata kaydı bulunamadı.");

        DateOnly today = DateOnly.FromDateTime(_clock.GetUtcNow().UtcDateTime);
        DateOnly firstDay = today.AddDays(-(DailyCountDays - 1));
        DateTime since = firstDay.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);

        // En çok 14 × 24 satır: günlere bellekte toplanır.
        var hourly = await _db.ErrorHourlyCounts.AsNoTracking()
            .Where(c => c.GroupId == g.Id && c.HourStart >= since)
            .Select(c => new { c.HourStart, c.Count })
            .ToListAsync(cancellationToken);
        Dictionary<DateOnly, int> byDay = hourly
            .GroupBy(c => DateOnly.FromDateTime(c.HourStart))
            .ToDictionary(x => x.Key, x => x.Sum(c => c.Count));

        List<DailyCountDto> daily = Enumerable.Range(0, DailyCountDays)
            .Select(i => firstDay.AddDays(i))
            .Select(d => new DailyCountDto(d, byDay.GetValueOrDefault(d)))
            .ToList();

        return new ErrorGroupDetailDto
        {
            Id = g.Id,
            Source = g.Source,
            Level = g.Level,
            ExceptionType = g.ExceptionType,
            Message = g.Message,
            Method = g.Method,
            Path = g.Path,
            StatusCode = g.StatusCode,
            CompanyId = g.CompanyId,
            CompanyName = g.CompanyName,
            Count = g.Count,
            FirstSeenAt = g.FirstSeenAt,
            LastSeenAt = g.LastSeenAt,
            IsResolved = g.IsResolved,
            ResolvedAt = g.ResolvedAt,
            StackTrace = g.StackTrace,
            LastUrl = g.LastUrl,
            LastUserAgent = g.LastUserAgent,
            LastUserName = g.LastUserName,
            LastIp = g.LastIp,
            LastTraceId = g.LastTraceId,
            DailyCounts = daily
        };
    }
}

public sealed class SetErrorResolvedCommandHandler : IRequestHandler<SetErrorResolvedCommand, Unit>
{
    private readonly IAppDbContext _db;
    private readonly TimeProvider _clock;

    public SetErrorResolvedCommandHandler(IAppDbContext db, TimeProvider clock)
    {
        _db = db;
        _clock = clock;
    }

    public async Task<Unit> Handle(SetErrorResolvedCommand request, CancellationToken cancellationToken)
    {
        ErrorGroup g = await _db.ErrorGroups.FirstOrDefaultAsync(x => x.Id == request.Id, cancellationToken)
            ?? throw new NotFoundException("Hata kaydı bulunamadı.");

        if (request.Resolved) g.Resolve(_clock.GetUtcNow().UtcDateTime);
        else g.Reopen();

        string summary = g.Message.Length > 200 ? g.Message[..200] : g.Message;
        PlatformAudit.Add(_db, request.Actor, request.Resolved ? "error.resolve" : "error.reopen", "error", g.Id.ToString(), summary);
        await _db.SaveChangesAsync(cancellationToken);
        return Unit.Value;
    }
}

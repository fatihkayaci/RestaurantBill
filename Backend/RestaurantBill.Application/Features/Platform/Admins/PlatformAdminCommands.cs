using MediatR;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using RestaurantBill.Application.Common.Platform;
using RestaurantBill.Application.DTOs.Platform;
using RestaurantBill.Application.Interfaces;
using RestaurantBill.Domain.Entities.Platform;
using RestaurantBill.Domain.Exceptions;

namespace RestaurantBill.Application.Features.Platform.Admins;

public sealed record PlatformAdminsQuery : IRequest<IReadOnlyList<PlatformAdminListItemDto>>;

public sealed record CreatePlatformAdminCommand(PlatformActor Actor, string Name, string Email, string Password) : IRequest<IdDto>, ISensitiveRequest;

public sealed record SetPlatformAdminActiveCommand(PlatformActor Actor, Guid AdminId, bool Active) : IRequest<Unit>;

public sealed class PlatformAdminsQueryHandler : IRequestHandler<PlatformAdminsQuery, IReadOnlyList<PlatformAdminListItemDto>>
{
    private readonly IAppDbContext _db;

    public PlatformAdminsQueryHandler(IAppDbContext db) => _db = db;

    public async Task<IReadOnlyList<PlatformAdminListItemDto>> Handle(PlatformAdminsQuery request, CancellationToken cancellationToken)
        => await _db.PlatformAdmins.AsNoTracking()
            .OrderBy(a => a.CreatedAt)
            .Select(a => new PlatformAdminListItemDto(a.Id, a.Name, a.Email, a.IsActive, a.TwoFactorEnabled, a.LastLoginAt, a.CreatedAt))
            .ToListAsync(cancellationToken);
}

public sealed class CreatePlatformAdminCommandHandler : IRequestHandler<CreatePlatformAdminCommand, IdDto>
{
    private readonly IAppDbContext _db;
    private readonly IPasswordHasher<PlatformAdmin> _hasher;

    public CreatePlatformAdminCommandHandler(IAppDbContext db, IPasswordHasher<PlatformAdmin> hasher)
    {
        _db = db;
        _hasher = hasher;
    }

    public async Task<IdDto> Handle(CreatePlatformAdminCommand request, CancellationToken cancellationToken)
    {
        PlatformAdmin admin = PlatformAdmin.Create(request.Name, request.Email);
        PlatformAdmin.EnsurePasswordPolicy(request.Password);

        if (await _db.PlatformAdmins.AnyAsync(a => a.Email == admin.Email, cancellationToken))
            throw new DomainException("Bu e-posta ile bir yönetici zaten var.");

        admin.SetPasswordHash(_hasher.HashPassword(admin, request.Password));
        _db.PlatformAdmins.Add(admin);
        PlatformAudit.Add(_db, request.Actor, "admin.create", "admin", admin.Id.ToString(), admin.Email,
            after: new { admin.Name, admin.Email });
        await _db.SaveChangesAsync(cancellationToken);
        return new IdDto(admin.Id);
    }
}

public sealed class SetPlatformAdminActiveCommandHandler : IRequestHandler<SetPlatformAdminActiveCommand, Unit>
{
    private readonly IAppDbContext _db;
    private readonly TimeProvider _clock;

    public SetPlatformAdminActiveCommandHandler(IAppDbContext db, TimeProvider clock)
    {
        _db = db;
        _clock = clock;
    }

    public async Task<Unit> Handle(SetPlatformAdminActiveCommand request, CancellationToken cancellationToken)
    {
        PlatformAdmin admin = await _db.PlatformAdmins.FirstOrDefaultAsync(a => a.Id == request.AdminId, cancellationToken)
            ?? throw new NotFoundException("Yönetici bulunamadı.");

        if (request.Active)
        {
            admin.Activate();
            PlatformAudit.Add(_db, request.Actor, "admin.activate", "admin", admin.Id.ToString(), admin.Email);
        }
        else
        {
            if (admin.Id == request.Actor.AdminId)
                throw new DomainException("Kendi hesabınızı pasif yapamazsınız.");

            admin.Deactivate();
            DateTime now = _clock.GetUtcNow().UtcDateTime;
            List<PlatformAdminSession> sessions = await _db.PlatformAdminSessions
                .Where(s => s.AdminId == admin.Id && s.RevokedAt == null)
                .ToListAsync(cancellationToken);
            foreach (PlatformAdminSession s in sessions)
                s.Revoke(now);
            PlatformAudit.Add(_db, request.Actor, "admin.deactivate", "admin", admin.Id.ToString(), admin.Email,
                after: new { revokedSessions = sessions.Count });
        }

        await _db.SaveChangesAsync(cancellationToken);
        return Unit.Value;
    }
}

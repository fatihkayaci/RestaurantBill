using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using RestaurantBill.Application.DTOs;
using RestaurantBill.Application.DTOs.Finance;
using RestaurantBill.Application.Interfaces;
using RestaurantBill.Domain.Entities;
using RestaurantBill.Domain.Enums;
using RestaurantBill.Domain.Exceptions;
using RestaurantBill.Domain.Shared;

namespace RestaurantBill.Application.Features.Finance;

// Gelir & Gider kayıtları: kira, maaş, fatura gibi giderler ve satış dışı gelirler. Kasaya hareket yazılmaz.
// Liste raporla aynı kapsamda (admin: kendi şubesi; sahip: seçili şube ya da "Tümü"). Ekleme tek şubede; düzenleme ve
// silme kullanıcının erişebildiği şubelerin kayıtlarıyla sınırlı.

// ── Liste ───────────────────────────────────────────────────────────────────────────────────────
public class GetFinanceEntriesQuery : IRequest<Result<PagedResult<FinanceEntryDto>>>
{
    public const int MaxPageSize = 100;

    public int PageNumber { get; set; } = 1;
    public int PageSize { get; set; } = 20;
    /// <summary>İşlem tarihi aralığı (ikisi de dahil); boşsa sınırsız.</summary>
    public DateOnly? From { get; set; }
    public DateOnly? To { get; set; }
    public FinanceEntryType? Type { get; set; }
    public Guid? CategoryId { get; set; }
    /// <summary>Sahibin "Tümü" modunda tek şubeye süzer.</summary>
    public Guid? BranchId { get; set; }
}

public class GetFinanceEntriesQueryHandler(IAppDbContext db, IReportScopeResolver scope)
    : IRequestHandler<GetFinanceEntriesQuery, Result<PagedResult<FinanceEntryDto>>>
{
    public async Task<Result<PagedResult<FinanceEntryDto>>> Handle(GetFinanceEntriesQuery request, CancellationToken cancellationToken)
    {
        int pageNumber = Math.Max(1, request.PageNumber);
        int pageSize = Math.Clamp(request.PageSize, 1, GetFinanceEntriesQuery.MaxPageSize);

        List<Guid> branchIds = (await scope.ResolveAsync(request.BranchId, cancellationToken)).Select(b => b.Id).ToList();

        IQueryable<FinanceEntry> query = db.FinanceEntries.AsNoTracking()
            .Where(e => branchIds.Contains(e.BranchId) && !e.IsDeleted);
        if (request.From is DateOnly from)
            query = query.Where(e => e.Date >= from);
        if (request.To is DateOnly to)
            query = query.Where(e => e.Date <= to);
        if (request.Type is FinanceEntryType type)
            query = query.Where(e => e.Type == type);
        if (request.CategoryId is Guid categoryId && categoryId != Guid.Empty)
            query = query.Where(e => e.CategoryId == categoryId);

        int total = await query.CountAsync(cancellationToken);

        List<FinanceEntryDto> items = await query
            .OrderByDescending(e => e.Date).ThenByDescending(e => e.CreatedAt)
            .Skip((pageNumber - 1) * pageSize)
            .Take(pageSize)
            .Select(e => new FinanceEntryDto
            {
                Id = e.Id,
                BranchId = e.BranchId,
                BranchName = db.Branches.Where(b => b.Id == e.BranchId).Select(b => b.BranchName).FirstOrDefault() ?? string.Empty,
                Type = e.Type,
                CategoryId = e.CategoryId,
                CategoryName = e.Category.Name,
                CategoryDeleted = e.Category.IsDeleted,
                Amount = e.Amount,
                Date = e.Date,
                PaymentMethod = e.PaymentMethod,
                Description = e.Description,
                CreatedAt = e.CreatedAt,
                CreatedByName = db.Users.Where(u => u.Id == e.CreatedUser).Select(u => u.FullName).FirstOrDefault() ?? string.Empty,
                RecurringId = e.RecurringId,
            })
            .ToListAsync(cancellationToken);

        return Result<PagedResult<FinanceEntryDto>>.Success(new PagedResult<FinanceEntryDto>
        {
            Items = items,
            TotalCount = total,
            PageNumber = pageNumber,
            PageSize = pageSize,
        });
    }
}

// ── Ekle / düzenle ──────────────────────────────────────────────────────────────────────────────
public abstract class FinanceEntryInput
{
    public Guid CategoryId { get; set; }
    public decimal Amount { get; set; }
    public DateOnly Date { get; set; }
    public FinancePaymentMethod PaymentMethod { get; set; }
    public string? Description { get; set; }
}

public class CreateFinanceEntryCommand : FinanceEntryInput, IRequest<Result<FinanceEntryDto>>
{
    /// <summary>Sahibin "Tümü" modunda kaydın şubesi; şube modunda boş bırakılır.</summary>
    public Guid? BranchId { get; set; }
}

public class UpdateFinanceEntryCommand : FinanceEntryInput, IRequest<Result<FinanceEntryDto>>
{
    public Guid Id { get; set; }
}

internal static class FinanceEntryRules
{
    public static void Apply<T>(AbstractValidator<T> v) where T : FinanceEntryInput
    {
        v.RuleFor(x => x.CategoryId).NotEmpty().WithMessage("Kategori seçin.");
        v.RuleFor(x => x.Amount).GreaterThan(0).WithMessage("Tutar sıfırdan büyük olmalı.");
        v.RuleFor(x => x.Amount).LessThanOrEqualTo(FinanceEntry.MaxAmount).WithMessage("Tutar çok büyük.");
        v.RuleFor(x => x.Amount).Must(a => decimal.Round(a, 2) == a).WithMessage("Tutar en fazla 2 ondalık basamak olabilir.");
        v.RuleFor(x => x.Date).NotEqual(default(DateOnly)).WithMessage("Tarihi girin.");
        v.RuleFor(x => x.PaymentMethod).IsInEnum().WithMessage("Ödeme şeklini seçin.");
        v.RuleFor(x => x.Description).Must(d => (d?.Trim().Length ?? 0) <= FinanceEntry.DescriptionMaxLength)
            .WithMessage($"Açıklama en fazla {FinanceEntry.DescriptionMaxLength} karakter olabilir.");
    }

    public static async Task<FinanceEntryDto> ToDtoAsync(IAppDbContext db, FinanceEntry entry, CancellationToken cancellationToken)
    {
        string branchName = await db.Branches.AsNoTracking().Where(b => b.Id == entry.BranchId).Select(b => b.BranchName).FirstOrDefaultAsync(cancellationToken)
                            ?? string.Empty;
        string createdBy = await db.Users.AsNoTracking().Where(u => u.Id == entry.CreatedUser).Select(u => u.FullName).FirstOrDefaultAsync(cancellationToken)
                           ?? string.Empty;
        return new FinanceEntryDto
        {
            Id = entry.Id,
            BranchId = entry.BranchId,
            BranchName = branchName,
            Type = entry.Type,
            CategoryId = entry.CategoryId,
            CategoryName = entry.Category.Name,
            CategoryDeleted = entry.Category.IsDeleted,
            Amount = entry.Amount,
            Date = entry.Date,
            PaymentMethod = entry.PaymentMethod,
            Description = entry.Description,
            CreatedAt = entry.CreatedAt,
            CreatedByName = createdBy,
            RecurringId = entry.RecurringId,
        };
    }

    public static string TypeLabel(FinanceEntryType type) => type == FinanceEntryType.Gelir ? "gelir" : "gider";

    public static string Money(decimal amount) => amount.ToString("N2", System.Globalization.CultureInfo.GetCultureInfo("tr-TR")) + " ₺";
}

public class CreateFinanceEntryCommandValidator : AbstractValidator<CreateFinanceEntryCommand>
{
    public CreateFinanceEntryCommandValidator() => FinanceEntryRules.Apply(this);
}

public class UpdateFinanceEntryCommandValidator : AbstractValidator<UpdateFinanceEntryCommand>
{
    public UpdateFinanceEntryCommandValidator() => FinanceEntryRules.Apply(this);
}

public class CreateFinanceEntryCommandHandler(IAppDbContext db, ICurrentUserService currentUser)
    : IRequestHandler<CreateFinanceEntryCommand, Result<FinanceEntryDto>>
{
    public async Task<Result<FinanceEntryDto>> Handle(CreateFinanceEntryCommand request, CancellationToken cancellationToken)
    {
        var (branchId, error) = await FinanceScope.ResolveSingleBranchAsync(db, currentUser, request.BranchId, cancellationToken);
        if (error is not null)
            return Result<FinanceEntryDto>.Failure(error);

        // Kategori kaydın şubesinden olmalı: başka şubenin kategorisi "bulunamadı".
        FinanceCategory? category = await db.FinanceCategories
            .FirstOrDefaultAsync(c => c.Id == request.CategoryId && c.BranchId == branchId && !c.IsDeleted, cancellationToken);
        if (category is null)
            return Result<FinanceEntryDto>.Failure(FinanceScope.CategoryNotFoundMessage);

        FinanceEntry entry;
        try
        {
            entry = FinanceEntry.Create(branchId, category, request.Amount, request.Date, request.PaymentMethod, request.Description);
        }
        catch (DomainException ex)
        {
            return Result<FinanceEntryDto>.Failure(ex.Message);
        }

        db.FinanceEntries.Add(entry);
        string actor = await FinanceScope.ActorNameAsync(db, currentUser, cancellationToken);
        db.AuditLogs.Add(AuditLog.Create(
            branchId,
            actor,
            AuditLogCategory.Payment,
            AuditLogSeverity.Info,
            "FinanceEntryCreated",
            $"{actor} {entry.Date:dd.MM.yyyy} tarihli {FinanceEntryRules.Money(entry.Amount)} {FinanceEntryRules.TypeLabel(entry.Type)} ekledi ({category.Name}).",
            nameof(FinanceEntry),
            entry.Id));

        await db.SaveChangesAsync(cancellationToken);
        return Result<FinanceEntryDto>.Success(await FinanceEntryRules.ToDtoAsync(db, entry, cancellationToken));
    }
}

public class UpdateFinanceEntryCommandHandler(IAppDbContext db, ICurrentUserService currentUser)
    : IRequestHandler<UpdateFinanceEntryCommand, Result<FinanceEntryDto>>
{
    public async Task<Result<FinanceEntryDto>> Handle(UpdateFinanceEntryCommand request, CancellationToken cancellationToken)
    {
        FinanceEntry? entry = await FinanceScope.FindEntryAsync(db, currentUser, request.Id, cancellationToken);
        if (entry is null)
            return Result<FinanceEntryDto>.Failure(FinanceScope.EntryNotFoundMessage);

        // Kayıt yalnız kendi şubesinin canlı bir kategorisine yazılabilir. Kategorisi silinmiş eski kayıt düzenlenirken
        // yeni bir kategori seçilmeli.
        FinanceCategory? category = await db.FinanceCategories
            .FirstOrDefaultAsync(c => c.Id == request.CategoryId && c.BranchId == entry.BranchId, cancellationToken);
        if (category is null)
            return Result<FinanceEntryDto>.Failure(FinanceScope.CategoryNotFoundMessage);
        if (category.IsDeleted)
            return Result<FinanceEntryDto>.Failure("Bu kategori silinmiş; kaydetmek için başka bir kategori seçin.");
        if (category.Type != entry.Type)
            return Result<FinanceEntryDto>.Failure("Kaydın türü değiştirilemez; gider bir gider kategorisinde, gelir bir gelir kategorisinde kalır.");

        decimal oldAmount = entry.Amount;
        try
        {
            entry.Update(category, request.Amount, request.Date, request.PaymentMethod, request.Description);
        }
        catch (DomainException ex)
        {
            return Result<FinanceEntryDto>.Failure(ex.Message);
        }

        string actor = await FinanceScope.ActorNameAsync(db, currentUser, cancellationToken);
        db.AuditLogs.Add(AuditLog.Create(
            entry.BranchId,
            actor,
            AuditLogCategory.Payment,
            AuditLogSeverity.Info,
            "FinanceEntryUpdated",
            $"{actor} {entry.Date:dd.MM.yyyy} tarihli {FinanceEntryRules.TypeLabel(entry.Type)} kaydını düzenledi ({category.Name}; " +
            $"{FinanceEntryRules.Money(oldAmount)} → {FinanceEntryRules.Money(entry.Amount)}).",
            nameof(FinanceEntry),
            entry.Id));

        await db.SaveChangesAsync(cancellationToken);
        return Result<FinanceEntryDto>.Success(await FinanceEntryRules.ToDtoAsync(db, entry, cancellationToken));
    }
}

// ── Sil (yumuşak) ───────────────────────────────────────────────────────────────────────────────
public class DeleteFinanceEntryCommand : IRequest<Result>
{
    public Guid Id { get; set; }
}

public class DeleteFinanceEntryCommandHandler(IAppDbContext db, ICurrentUserService currentUser)
    : IRequestHandler<DeleteFinanceEntryCommand, Result>
{
    public async Task<Result> Handle(DeleteFinanceEntryCommand request, CancellationToken cancellationToken)
    {
        FinanceEntry? entry = await FinanceScope.FindEntryAsync(db, currentUser, request.Id, cancellationToken);
        if (entry is null)
            return Result.Failure(FinanceScope.EntryNotFoundMessage);

        entry.MarkAsDeleted();
        string actor = await FinanceScope.ActorNameAsync(db, currentUser, cancellationToken);
        db.AuditLogs.Add(AuditLog.Create(
            entry.BranchId,
            actor,
            AuditLogCategory.Payment,
            AuditLogSeverity.Warning,
            "FinanceEntryDeleted",
            $"{actor} {entry.Date:dd.MM.yyyy} tarihli {FinanceEntryRules.Money(entry.Amount)} {FinanceEntryRules.TypeLabel(entry.Type)} kaydını sildi.",
            nameof(FinanceEntry),
            entry.Id));

        await db.SaveChangesAsync(cancellationToken);
        return Result.Success();
    }
}

using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using RestaurantBill.Application.DTOs.Finance;
using RestaurantBill.Application.Interfaces;
using RestaurantBill.Domain.Entities;
using RestaurantBill.Domain.Enums;
using RestaurantBill.Domain.Exceptions;
using RestaurantBill.Domain.Shared;

namespace RestaurantBill.Application.Features.Finance;

// Gelir & Gider kategorileri: şube başına, ilk açılışta hazır varsayılanlarla. Silme yumuşaktır; silinen kategorinin
// eski kayıtları adını korur ve raporda görünmeye devam eder, yeni kayıtta seçilemez.

internal static class FinanceCategoryNames
{
    public const string DuplicateMessage = "Bu adla bir kategori zaten var.";

    public static Task<bool> ExistsAsync(IAppDbContext db, Guid branchId, FinanceEntryType type, string name, Guid? exceptId, CancellationToken cancellationToken)
    {
        string lowered = name.Trim().ToLower();
        return db.FinanceCategories.AnyAsync(c => c.BranchId == branchId && c.Type == type && !c.IsDeleted
            && c.Name.ToLower() == lowered && (exceptId == null || c.Id != exceptId), cancellationToken);
    }
}

// ── Liste ───────────────────────────────────────────────────────────────────────────────────────
public class GetFinanceCategoriesQuery : IRequest<Result<List<FinanceCategoryDto>>>
{
    /// <summary>Sahibin "Tümü" modunda hangi şubenin kategorileri; şube modunda boş bırakılır.</summary>
    public Guid? BranchId { get; set; }
}

public class GetFinanceCategoriesQueryHandler(IAppDbContext db, ICurrentUserService currentUser)
    : IRequestHandler<GetFinanceCategoriesQuery, Result<List<FinanceCategoryDto>>>
{
    public async Task<Result<List<FinanceCategoryDto>>> Handle(GetFinanceCategoriesQuery request, CancellationToken cancellationToken)
    {
        var (branchId, error) = await FinanceScope.ResolveSingleBranchAsync(db, currentUser, request.BranchId, cancellationToken);
        if (error is not null)
            return Result<List<FinanceCategoryDto>>.Failure(error);

        await FinanceScope.EnsureDefaultCategoriesAsync(db, branchId, cancellationToken);

        List<FinanceCategoryDto> items = await db.FinanceCategories.AsNoTracking()
            .Where(c => c.BranchId == branchId && !c.IsDeleted)
            .OrderBy(c => c.Type).ThenBy(c => c.SortOrder).ThenBy(c => c.Name)
            .Select(c => new FinanceCategoryDto
            {
                Id = c.Id,
                Type = c.Type,
                Name = c.Name,
                EntryCount = db.FinanceEntries.Count(e => e.CategoryId == c.Id && !e.IsDeleted),
            })
            .ToListAsync(cancellationToken);

        return Result<List<FinanceCategoryDto>>.Success(items);
    }
}

// ── Ekle ────────────────────────────────────────────────────────────────────────────────────────
public class CreateFinanceCategoryCommand : IRequest<Result<FinanceCategoryDto>>
{
    public Guid? BranchId { get; set; }
    public FinanceEntryType Type { get; set; }
    public string Name { get; set; } = string.Empty;
}

public class CreateFinanceCategoryCommandValidator : AbstractValidator<CreateFinanceCategoryCommand>
{
    public CreateFinanceCategoryCommandValidator()
    {
        RuleFor(x => x.Type).IsInEnum().WithMessage("Kategori türünü seçin (gider ya da gelir).");
        RuleFor(x => x.Name).Must(n => !string.IsNullOrWhiteSpace(n)).WithMessage("Kategori adını girin.");
        RuleFor(x => x.Name).Must(n => (n?.Trim().Length ?? 0) <= FinanceCategory.NameMaxLength)
            .WithMessage($"Kategori adı en fazla {FinanceCategory.NameMaxLength} karakter olabilir.");
    }
}

public class CreateFinanceCategoryCommandHandler(IAppDbContext db, ICurrentUserService currentUser)
    : IRequestHandler<CreateFinanceCategoryCommand, Result<FinanceCategoryDto>>
{
    public async Task<Result<FinanceCategoryDto>> Handle(CreateFinanceCategoryCommand request, CancellationToken cancellationToken)
    {
        var (branchId, error) = await FinanceScope.ResolveSingleBranchAsync(db, currentUser, request.BranchId, cancellationToken);
        if (error is not null)
            return Result<FinanceCategoryDto>.Failure(error);

        await FinanceScope.EnsureDefaultCategoriesAsync(db, branchId, cancellationToken);

        if (await FinanceCategoryNames.ExistsAsync(db, branchId, request.Type, request.Name, null, cancellationToken))
            return Result<FinanceCategoryDto>.Failure(FinanceCategoryNames.DuplicateMessage);

        int nextOrder = (await db.FinanceCategories
            .Where(c => c.BranchId == branchId)
            .MaxAsync(c => (int?)c.SortOrder, cancellationToken) ?? -1) + 1;

        FinanceCategory category;
        try
        {
            category = FinanceCategory.Create(branchId, request.Type, request.Name, nextOrder);
        }
        catch (DomainException ex)
        {
            return Result<FinanceCategoryDto>.Failure(ex.Message);
        }

        db.FinanceCategories.Add(category);
        await db.SaveChangesAsync(cancellationToken);

        return Result<FinanceCategoryDto>.Success(new FinanceCategoryDto { Id = category.Id, Type = category.Type, Name = category.Name });
    }
}

// ── Yeniden adlandır ────────────────────────────────────────────────────────────────────────────
public class RenameFinanceCategoryCommand : IRequest<Result<FinanceCategoryDto>>
{
    public Guid Id { get; set; }
    public string Name { get; set; } = string.Empty;
}

public class RenameFinanceCategoryCommandValidator : AbstractValidator<RenameFinanceCategoryCommand>
{
    public RenameFinanceCategoryCommandValidator()
    {
        RuleFor(x => x.Name).Must(n => !string.IsNullOrWhiteSpace(n)).WithMessage("Kategori adını girin.");
        RuleFor(x => x.Name).Must(n => (n?.Trim().Length ?? 0) <= FinanceCategory.NameMaxLength)
            .WithMessage($"Kategori adı en fazla {FinanceCategory.NameMaxLength} karakter olabilir.");
    }
}

public class RenameFinanceCategoryCommandHandler(IAppDbContext db, ICurrentUserService currentUser)
    : IRequestHandler<RenameFinanceCategoryCommand, Result<FinanceCategoryDto>>
{
    public async Task<Result<FinanceCategoryDto>> Handle(RenameFinanceCategoryCommand request, CancellationToken cancellationToken)
    {
        FinanceCategory? category = await FinanceScope.FindCategoryAsync(db, currentUser, request.Id, cancellationToken);
        if (category is null)
            return Result<FinanceCategoryDto>.Failure(FinanceScope.CategoryNotFoundMessage);

        if (await FinanceCategoryNames.ExistsAsync(db, category.BranchId, category.Type, request.Name, category.Id, cancellationToken))
            return Result<FinanceCategoryDto>.Failure(FinanceCategoryNames.DuplicateMessage);

        try
        {
            category.Rename(request.Name);
        }
        catch (DomainException ex)
        {
            return Result<FinanceCategoryDto>.Failure(ex.Message);
        }

        await db.SaveChangesAsync(cancellationToken);

        int entryCount = await db.FinanceEntries.CountAsync(e => e.CategoryId == category.Id && !e.IsDeleted, cancellationToken);
        return Result<FinanceCategoryDto>.Success(new FinanceCategoryDto { Id = category.Id, Type = category.Type, Name = category.Name, EntryCount = entryCount });
    }
}

// ── Sil (yumuşak) ───────────────────────────────────────────────────────────────────────────────
public class DeleteFinanceCategoryCommand : IRequest<Result>
{
    public Guid Id { get; set; }
}

public class DeleteFinanceCategoryCommandHandler(IAppDbContext db, ICurrentUserService currentUser)
    : IRequestHandler<DeleteFinanceCategoryCommand, Result>
{
    public async Task<Result> Handle(DeleteFinanceCategoryCommand request, CancellationToken cancellationToken)
    {
        FinanceCategory? category = await FinanceScope.FindCategoryAsync(db, currentUser, request.Id, cancellationToken);
        if (category is null)
            return Result.Failure(FinanceScope.CategoryNotFoundMessage);

        // Kayıtlar dokunulmadan kalır: kategori adıyla listede ve raporda görünmeye devam eder.
        category.MarkAsDeleted();
        await db.SaveChangesAsync(cancellationToken);
        return Result.Success();
    }
}

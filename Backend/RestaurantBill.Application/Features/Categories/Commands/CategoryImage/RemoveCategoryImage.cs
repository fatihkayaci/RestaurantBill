using FluentValidation;
using MediatR;
using RestaurantBill.Application.Common;
using RestaurantBill.Application.Interfaces;
using RestaurantBill.Domain.Entities;
using RestaurantBill.Domain.Shared;

namespace RestaurantBill.Application.Features.Categories.Commands.CategoryImage;

/// <summary>Kategorinin kapak görselini kaldırır; site ve menüler yeniden fotoğraflı ilk ürüne düşer.</summary>
public class RemoveCategoryImageCommand : IRequest<Result>, IInvalidatesCache
{
    public Guid CategoryId { get; set; }

    public string[] CacheKeysToInvalidate => ["categories:all"];
}

public class RemoveCategoryImageCommandValidator : AbstractValidator<RemoveCategoryImageCommand>
{
    public RemoveCategoryImageCommandValidator()
    {
        RuleFor(x => x.CategoryId).NotEqual(Guid.Empty).WithMessage("Geçersiz bir kategori seçtiniz.");
    }
}

public class RemoveCategoryImageCommandHandler(IAppDbContext db, ICurrentUserService currentUser, IImageStorageService imageStorage)
    : IRequestHandler<RemoveCategoryImageCommand, Result>
{
    public async Task<Result> Handle(RemoveCategoryImageCommand request, CancellationToken cancellationToken)
    {
        (Category? category, string? error) = await CategoryImageScope.FindAsync(db, currentUser, request.CategoryId, cancellationToken);
        if (category is null)
            return Result.Failure(error!);

        string previousKey = category.ImageUrl;
        if (string.IsNullOrWhiteSpace(previousKey))
            return Result.Success();

        category.RemoveImage();
        await CategoryImageScope.AddAuditLogAsync(db, currentUser, category, "CategoryImageRemoved",
            $"{category.Name} kategorisinin görselini kaldırdı.", cancellationToken);
        await db.SaveChangesAsync(cancellationToken);

        // Kategorinin kendi dosyası silinir (en iyi çaba); hazır görsel paylaşılır, silinmez.
        await imageStorage.DeleteReplacedImageAsync(previousKey, cancellationToken);

        return Result.Success();
    }
}

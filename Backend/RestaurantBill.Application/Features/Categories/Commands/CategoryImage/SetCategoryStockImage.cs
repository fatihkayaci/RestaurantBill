using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using RestaurantBill.Application.Common;
using RestaurantBill.Application.Interfaces;
using RestaurantBill.Domain.Entities;
using RestaurantBill.Domain.Shared;

namespace RestaurantBill.Application.Features.Categories.Commands.CategoryImage;

/// <summary>
/// Kategorinin kapak görselini hazır görsel kütüphanesinden seçer: kategori yalnızca paylaşılan anahtarı saklar, dosya
/// kopyalanmaz. Dönen değer görselin tam CDN adresi.
/// </summary>
public class SetCategoryStockImageCommand : IRequest<Result<string>>, IInvalidatesCache
{
    public Guid CategoryId { get; set; }
    public Guid StockImageId { get; set; }

    public string[] CacheKeysToInvalidate => ["categories:all"];
}

public class SetCategoryStockImageCommandValidator : AbstractValidator<SetCategoryStockImageCommand>
{
    public SetCategoryStockImageCommandValidator()
    {
        RuleFor(x => x.CategoryId).NotEqual(Guid.Empty).WithMessage("Geçersiz bir kategori seçtiniz.");
        RuleFor(x => x.StockImageId).NotEqual(Guid.Empty).WithMessage("Geçersiz bir görsel seçtiniz.");
    }
}

public class SetCategoryStockImageCommandHandler(
    IAppDbContext db, ICurrentUserService currentUser, IImageStorageService imageStorage, IOptions<BunnyStorageOptions> storageOptions)
    : IRequestHandler<SetCategoryStockImageCommand, Result<string>>
{
    public async Task<Result<string>> Handle(SetCategoryStockImageCommand request, CancellationToken cancellationToken)
    {
        (Category? category, string? error) = await CategoryImageScope.FindAsync(db, currentUser, request.CategoryId, cancellationToken);
        if (category is null)
            return Result<string>.Failure(error!);

        StockImage? stockImage = await db.StockImages.AsNoTracking()
            .FirstOrDefaultAsync(s => s.Id == request.StockImageId && s.IsActive && !s.IsDeleted, cancellationToken);
        if (stockImage is null)
            return Result<string>.Failure("Böyle bir hazır görsel bulunamadı.");

        string url = $"{storageOptions.Value.CdnBaseUrl.TrimEnd('/')}/{stockImage.StorageKey}";
        string previousKey = category.ImageUrl;
        if (previousKey == stockImage.StorageKey)
            return Result<string>.Success(url);

        category.UpdateImage(stockImage.StorageKey);
        await CategoryImageScope.AddAuditLogAsync(db, currentUser, category, "CategoryStockImageSelected",
            $"{category.Name} kategorisine hazır görsel seçti ({stockImage.Title}).", cancellationToken);
        await db.SaveChangesAsync(cancellationToken);

        // Yüklemedeki gibi: kategorinin kendi eski dosyası silinir; eski görsel de hazır görselse dokunulmaz.
        await imageStorage.DeleteReplacedImageAsync(previousKey, cancellationToken);

        return Result<string>.Success(url);
    }
}

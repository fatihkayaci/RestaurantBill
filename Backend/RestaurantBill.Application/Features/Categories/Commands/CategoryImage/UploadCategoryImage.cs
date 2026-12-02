using FluentValidation;
using MediatR;
using Microsoft.Extensions.Options;
using RestaurantBill.Application.Common;
using RestaurantBill.Application.Interfaces;
using RestaurantBill.Domain.Entities;
using RestaurantBill.Domain.Shared;

namespace RestaurantBill.Application.Features.Categories.Commands.CategoryImage;

/// <summary>Kategorinin kapak görselini yükler (ürün görseliyle aynı depo ve kurallar). Dönen değer görselin tam CDN adresi.</summary>
public class UploadCategoryImageCommand : IRequest<Result<string>>, IInvalidatesCache
{
    public Guid CategoryId { get; set; }
    public Stream Content { get; set; } = Stream.Null;
    public string ContentType { get; set; } = string.Empty;
    public long Length { get; set; }

    public string[] CacheKeysToInvalidate => ["categories:all"];
}

public class UploadCategoryImageCommandValidator : AbstractValidator<UploadCategoryImageCommand>
{
    private static readonly string[] AllowedContentTypes = ["image/jpeg", "image/png", "image/webp"];
    private const long MaxFileSizeBytes = 5 * 1024 * 1024;

    public UploadCategoryImageCommandValidator()
    {
        RuleFor(x => x.CategoryId)
            .NotEqual(Guid.Empty).WithMessage("Geçersiz bir kategori seçtiniz.");

        RuleFor(x => x.Length)
            .GreaterThan(0).WithMessage("Dosya boş olamaz.")
            .LessThanOrEqualTo(MaxFileSizeBytes).WithMessage("Dosya boyutu 5 MB'ı aşamaz.");

        RuleFor(x => x.ContentType)
            .Must(ct => AllowedContentTypes.Contains(ct, StringComparer.OrdinalIgnoreCase))
            .WithMessage("Sadece JPEG, PNG veya WebP formatında görsel yükleyebilirsiniz.");
    }
}

public class UploadCategoryImageCommandHandler(
    IAppDbContext db, ICurrentUserService currentUser, IImageStorageService imageStorage, IOptions<BunnyStorageOptions> storageOptions)
    : IRequestHandler<UploadCategoryImageCommand, Result<string>>
{
    public async Task<Result<string>> Handle(UploadCategoryImageCommand request, CancellationToken cancellationToken)
    {
        (Category? category, string? error) = await CategoryImageScope.FindAsync(db, currentUser, request.CategoryId, cancellationToken);
        if (category is null)
            return Result<string>.Failure(error!);

        string newKey;
        try
        {
            newKey = await imageStorage.UploadAsync(request.Content, currentUser.BranchId, cancellationToken);
        }
        catch (ImageUploadException ex)
        {
            return Result<string>.Failure(ex.Message);
        }
        catch
        {
            return Result<string>.Failure("Görsel dosyası işlenemedi. Lütfen geçerli bir resim yükleyin.");
        }

        string previousKey = category.ImageUrl;
        category.UpdateImage(newKey);
        await CategoryImageScope.AddAuditLogAsync(db, currentUser, category, "CategoryImageUpdated",
            $"{category.Name} kategorisinin görselini güncelledi.", cancellationToken);
        await db.SaveChangesAsync(cancellationToken);

        // Kategorinin kendi eski dosyası silinir (en iyi çaba); paylaşılan hazır görsel silinmez.
        await imageStorage.DeleteReplacedImageAsync(previousKey, cancellationToken);

        return Result<string>.Success($"{storageOptions.Value.CdnBaseUrl.TrimEnd('/')}/{newKey}");
    }
}

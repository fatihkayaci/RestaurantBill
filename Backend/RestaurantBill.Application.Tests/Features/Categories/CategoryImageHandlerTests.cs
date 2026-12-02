using Microsoft.Extensions.Options;
using RestaurantBill.Application.Common;
using RestaurantBill.Application.Features.Categories.Commands.CategoryImage;
using RestaurantBill.Application.Features.Categories.Commands.DeleteCategory;
using RestaurantBill.Application.Features.Categories.Queries.GetAllCategories;
using RestaurantBill.Application.Tests.Fakes;
using RestaurantBill.Application.Tests.Infrastructure;
using RestaurantBill.Domain.Entities;
using RestaurantBill.Domain.Shared;

namespace RestaurantBill.Application.Tests.Features.Categories;

// Kategori kapak görseli: ürün görseliyle aynı kurallar (yükle, hazır görsel seç, kaldır; eski kendi dosyası silinir,
// paylaşılan hazır görsel hiç silinmez).
public class CategoryImageHandlerTests
{
    private const string OwnKey = "products/branch/own.webp";
    private const string NewKey = "products/branch/new.webp";
    private const string AdanaKey = "shared/stock/adana.webp";
    private const string CayKey = "shared/stock/cay.webp";

    private static IOptions<BunnyStorageOptions> Options() =>
        Microsoft.Extensions.Options.Options.Create(new BunnyStorageOptions { CdnBaseUrl = "https://cdn.test" });

    public abstract class CategoryImageTestBase : ApplicationTestBase
    {
        protected async Task<Category> SeedCategoryAsync(string currentKey = "", Guid? branchId = null)
        {
            Category category = Category.Create("Yöresel lezzetler", branchId ?? CurrentUser.BranchId);
            if (currentKey.Length > 0) category.UpdateImage(currentKey);
            DbContext.Categories.Add(category);
            await DbContext.SaveChangesAsync();
            await SeedActorAsync();
            return category;
        }

        protected Task<Result<string>> UploadAsync(FakeImageStorageService storage, Guid categoryId)
            => new UploadCategoryImageCommandHandler(Db, CurrentUser, storage, Options())
                .Handle(new UploadCategoryImageCommand
                {
                    CategoryId = categoryId,
                    Content = new MemoryStream([1, 2, 3]),
                    ContentType = "image/png",
                    Length = 3
                }, CancellationToken.None);
    }

    public class UploadTests : CategoryImageTestBase
    {
        [Fact]
        public async Task Uploads_SetsKey_ReturnsCdnUrl_AndWritesAuditLog()
        {
            Category category = await SeedCategoryAsync();
            var storage = new FakeImageStorageService { NextKey = NewKey };

            var result = await UploadAsync(storage, category.Id);

            Assert.True(result.IsSuccess, result.Error);
            Assert.Equal($"https://cdn.test/{NewKey}", result.Value);
            Assert.Equal(NewKey, DbContext.Categories.Single().ImageUrl);
            Assert.Equal(CurrentUser.BranchId, storage.LastBranchId);
            Assert.Empty(storage.DeletedKeys);
            Assert.Equal("CategoryImageUpdated", Assert.Single(DbContext.AuditLogs.ToList()).Action);
        }

        [Fact]
        public async Task ReplacingOwnFile_DeletesTheOldFile()
        {
            Category category = await SeedCategoryAsync(OwnKey);
            var storage = new FakeImageStorageService { NextKey = NewKey };

            await UploadAsync(storage, category.Id);

            Assert.Equal(NewKey, DbContext.Categories.Single().ImageUrl);
            Assert.Equal(new[] { OwnKey }, storage.DeletedKeys);
        }

        [Fact]
        public async Task ReplacingStockImage_NeverDeletesTheSharedFile()
        {
            Category category = await SeedCategoryAsync(AdanaKey);
            var storage = new FakeImageStorageService { NextKey = NewKey };

            await UploadAsync(storage, category.Id);

            Assert.Empty(storage.DeletedKeys);
        }

        [Fact]
        public async Task CategoryOfAnotherBranch_Fails()
        {
            Category category = await SeedCategoryAsync(branchId: Guid.NewGuid());
            var storage = new FakeImageStorageService();

            var result = await UploadAsync(storage, category.Id);

            Assert.True(result.IsFailure);
            Assert.Empty(storage.UploadedKeys);
            Assert.Equal(string.Empty, DbContext.Categories.Single().ImageUrl);
        }

        [Fact]
        public async Task UnknownCategory_Fails()
        {
            Assert.True((await UploadAsync(new FakeImageStorageService(), Guid.NewGuid())).IsFailure);
        }

        [Fact]
        public async Task StorageError_Fails_AndKeepsOldImage()
        {
            Category category = await SeedCategoryAsync(OwnKey);
            var storage = new FakeImageStorageService { ThrowOnUpload = true };

            var result = await UploadAsync(storage, category.Id);

            Assert.True(result.IsFailure);
            Assert.Equal(OwnKey, DbContext.Categories.Single().ImageUrl);
            Assert.Empty(storage.DeletedKeys);
        }

        [Fact]
        public void Validator_RejectsLargeOrWrongTypeFiles()
        {
            var validator = new UploadCategoryImageCommandValidator();
            Guid id = Guid.NewGuid();

            Assert.True(validator.Validate(new UploadCategoryImageCommand { CategoryId = id, ContentType = "image/webp", Length = 1024 }).IsValid);
            Assert.False(validator.Validate(new UploadCategoryImageCommand { CategoryId = id, ContentType = "image/gif", Length = 1024 }).IsValid);
            Assert.False(validator.Validate(new UploadCategoryImageCommand { CategoryId = id, ContentType = "image/png", Length = 5 * 1024 * 1024 + 1 }).IsValid);
            Assert.False(validator.Validate(new UploadCategoryImageCommand { CategoryId = Guid.Empty, ContentType = "image/png", Length = 1 }).IsValid);
        }
    }

    public class StockImageTests : CategoryImageTestBase
    {
        private async Task<StockImage> SeedStockAsync()
        {
            StockImage image = StockImage.Create(AdanaKey, "Adana", ["kebap"], "Ana yemek");
            DbContext.StockImages.Add(image);
            await DbContext.SaveChangesAsync();
            return image;
        }

        private Task<Result<string>> SendAsync(FakeImageStorageService storage, Guid categoryId, Guid imageId)
            => new SetCategoryStockImageCommandHandler(Db, CurrentUser, storage, Options())
                .Handle(new SetCategoryStockImageCommand { CategoryId = categoryId, StockImageId = imageId }, CancellationToken.None);

        [Fact]
        public async Task SetsSharedKey_WithoutUploadOrDelete_AndWritesAuditLog()
        {
            Category category = await SeedCategoryAsync();
            StockImage image = await SeedStockAsync();
            var storage = new FakeImageStorageService();

            var result = await SendAsync(storage, category.Id, image.Id);

            Assert.True(result.IsSuccess, result.Error);
            Assert.Equal($"https://cdn.test/{AdanaKey}", result.Value);
            Assert.Equal(AdanaKey, DbContext.Categories.Single().ImageUrl);
            Assert.Empty(storage.UploadedKeys);
            Assert.Empty(storage.DeletedKeys);
            Assert.Equal("CategoryStockImageSelected", Assert.Single(DbContext.AuditLogs.ToList()).Action);
        }

        [Fact]
        public async Task ReplacingOwnFile_DeletesIt()
        {
            Category category = await SeedCategoryAsync(OwnKey);
            StockImage image = await SeedStockAsync();
            var storage = new FakeImageStorageService();

            await SendAsync(storage, category.Id, image.Id);

            Assert.Equal(new[] { OwnKey }, storage.DeletedKeys);
        }

        [Fact]
        public async Task ReplacingAnotherStockImage_NeverDeletesTheSharedFile()
        {
            Category category = await SeedCategoryAsync(CayKey);
            StockImage image = await SeedStockAsync();
            var storage = new FakeImageStorageService();

            await SendAsync(storage, category.Id, image.Id);

            Assert.Equal(AdanaKey, DbContext.Categories.Single().ImageUrl);
            Assert.Empty(storage.DeletedKeys);
        }

        [Fact]
        public async Task UnknownOrInactiveStockImage_Fails()
        {
            Category category = await SeedCategoryAsync(OwnKey);
            StockImage image = await SeedStockAsync();
            image.Update(image.Title, image.GetKeywords(), image.Group, image.SortOrder, isActive: false);
            await DbContext.SaveChangesAsync();
            var storage = new FakeImageStorageService();

            Assert.True((await SendAsync(storage, category.Id, image.Id)).IsFailure);
            Assert.True((await SendAsync(storage, category.Id, Guid.NewGuid())).IsFailure);
            Assert.Equal(OwnKey, DbContext.Categories.Single().ImageUrl);
            Assert.Empty(storage.DeletedKeys);
        }

        [Fact]
        public async Task CategoryOfAnotherBranch_Fails()
        {
            Category category = await SeedCategoryAsync(branchId: Guid.NewGuid());
            StockImage image = await SeedStockAsync();

            Assert.True((await SendAsync(new FakeImageStorageService(), category.Id, image.Id)).IsFailure);
            Assert.Equal(string.Empty, DbContext.Categories.Single().ImageUrl);
        }
    }

    public class RemoveTests : CategoryImageTestBase
    {
        private Task<Result> SendAsync(FakeImageStorageService storage, Guid categoryId)
            => new RemoveCategoryImageCommandHandler(Db, CurrentUser, storage)
                .Handle(new RemoveCategoryImageCommand { CategoryId = categoryId }, CancellationToken.None);

        [Fact]
        public async Task OwnFile_IsClearedAndDeleted_AndWritesAuditLog()
        {
            Category category = await SeedCategoryAsync(OwnKey);
            var storage = new FakeImageStorageService();

            var result = await SendAsync(storage, category.Id);

            Assert.True(result.IsSuccess, result.Error);
            Assert.Equal(string.Empty, DbContext.Categories.Single().ImageUrl);
            Assert.Equal(new[] { OwnKey }, storage.DeletedKeys);
            Assert.Equal("CategoryImageRemoved", Assert.Single(DbContext.AuditLogs.ToList()).Action);
        }

        [Fact]
        public async Task StockImage_IsCleared_ButSharedFileIsKept()
        {
            Category category = await SeedCategoryAsync(AdanaKey);
            var storage = new FakeImageStorageService();

            await SendAsync(storage, category.Id);

            Assert.Equal(string.Empty, DbContext.Categories.Single().ImageUrl);
            Assert.Empty(storage.DeletedKeys);
        }

        [Fact]
        public async Task WithoutImage_IsNoOp()
        {
            Category category = await SeedCategoryAsync();
            var storage = new FakeImageStorageService();

            Assert.True((await SendAsync(storage, category.Id)).IsSuccess);
            Assert.Empty(storage.DeletedKeys);
            Assert.Empty(DbContext.AuditLogs.ToList());
        }

        [Fact]
        public async Task CategoryOfAnotherBranch_Fails()
        {
            Category category = await SeedCategoryAsync(OwnKey, branchId: Guid.NewGuid());
            var storage = new FakeImageStorageService();

            Assert.True((await SendAsync(storage, category.Id)).IsFailure);
            Assert.Equal(OwnKey, DbContext.Categories.Single().ImageUrl);
            Assert.Empty(storage.DeletedKeys);
        }
    }

    public class DeleteAndListTests : CategoryImageTestBase
    {
        [Fact]
        public async Task DeletingCategory_DeletesItsOwnImage()
        {
            Category category = await SeedCategoryAsync(OwnKey);
            var storage = new FakeImageStorageService();

            var result = await new DeleteCategoryCommandHandler(Db, CurrentUser, storage)
                .Handle(new DeleteCategoryCommand { Id = category.Id }, CancellationToken.None);

            Assert.True(result.IsSuccess, result.Error);
            Assert.Equal(new[] { OwnKey }, storage.DeletedKeys);
        }

        [Fact]
        public async Task DeletingCategory_WithStockImage_KeepsSharedFile()
        {
            Category category = await SeedCategoryAsync(AdanaKey);
            var storage = new FakeImageStorageService();

            await new DeleteCategoryCommandHandler(Db, CurrentUser, storage)
                .Handle(new DeleteCategoryCommand { Id = category.Id }, CancellationToken.None);

            Assert.Empty(storage.DeletedKeys);
        }

        [Fact]
        public async Task AdminList_ReturnsFullCdnUrl_AndStockFlag()
        {
            // Kategori sorgusu şubenin KDV oranını da okur: şube kaydı gerekir.
            Branch branch = Branch.Create(CurrentUser.CompanyId, "Merkez Şube", "Yönetici", "111", "b@mail.com", "İstanbul", "Kadıköy", "Adres", 0);
            typeof(BaseEntity).GetProperty(nameof(BaseEntity.Id))!.SetValue(branch, CurrentUser.BranchId);
            DbContext.Branches.Add(branch);
            Category withStock = await SeedCategoryAsync(AdanaKey);
            DbContext.Categories.Add(Category.Create("Çorbalar", CurrentUser.BranchId));
            await DbContext.SaveChangesAsync();

            var result = await new GetAllCategoryQueryHandler(Db, CurrentUser, Options())
                .Handle(new GetAllCategoryQuery(), CancellationToken.None);

            Assert.True(result.IsSuccess, result.Error);
            var stock = result.Value!.Single(c => c.Id == withStock.Id);
            Assert.Equal($"https://cdn.test/{AdanaKey}", stock.ImageUrl);
            Assert.True(stock.IsStockImage);
            var plain = result.Value!.Single(c => c.Name == "Çorbalar");
            Assert.Equal(string.Empty, plain.ImageUrl);
            Assert.False(plain.IsStockImage);
        }
    }
}

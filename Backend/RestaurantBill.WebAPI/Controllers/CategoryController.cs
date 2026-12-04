using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using RestaurantBill.Application.Features.Categories.Commands.CategoryImage;
using RestaurantBill.Application.Features.Categories.Commands.CreateCategory;
using RestaurantBill.Application.Features.Categories.Commands.DeleteCategory;
using RestaurantBill.Application.Features.Categories.Commands.ReorderCategories;
using RestaurantBill.Application.Features.Categories.Commands.UpdateCategory;
using RestaurantBill.Application.Features.Categories.Queries.GetAllCategories;

namespace RestaurantBill.WebAPI.Controllers
{
    [Authorize]
    [Route("api/[controller]")]
    [ApiController]
    public class CategoryController : BaseController
    {
        private readonly IMediator _mediator;
        public CategoryController(IMediator mediator)
        {
            _mediator = mediator;
        }
        #region get methods
        /// <summary>
        /// Returns all categories.
        /// </summary>
        /// <returns>200 OK with category list on success.</returns>
        // Kasiyer: telefon siparişinin ürün seçicisi (maliyet bu uçta yok).
        [Authorize(Roles = "Owner,Admin,Waiter,Kitchen,Cashier")]
        [HttpGet]
        public async Task<IActionResult> GetAll()
        {
            var query = new GetAllCategoryQuery();
            var result = await _mediator.Send(query);
            return HandleResult(result);
        }
        #endregion
        #region post methods

        /// <summary>
        /// Creates a new category. Only accessible by Admin.
        /// </summary>
        /// <param name="command">Category creation details containing Name.</param>
        /// <param name="cancellationToken">Token to cancel the asynchronous operation.</param>
        /// <returns>200 OK with success message on creation.</returns>
        
        [Authorize(Roles = "Owner,Admin")]
        [HttpPost("create")]
        public async Task<IActionResult> CreateCategory([FromBody]CreateCategoryCommand command, CancellationToken cancellationToken)
        {
            var result = await _mediator.Send(command, cancellationToken);
            return HandleResult(result);
        }
        
        /// <summary>Sets the order of the branch's categories (first id is shown first).</summary>
        [Authorize(Roles = "Owner,Admin")]
        [HttpPost("reorder")]
        public async Task<IActionResult> ReorderCategories([FromBody]ReorderCategoriesCommand command, CancellationToken cancellationToken)
        {
            var result = await _mediator.Send(command, cancellationToken);
            return HandleResult(result);
        }

        /// <summary>
        /// Updates an existing category. Only accessible by Admin.
        /// </summary>
        /// <param name="command">Category update details containing Id and Name.</param>
        /// <param name="cancellationToken">Token to cancel the asynchronous operation.</param>
        /// <returns>200 OK with success message on update.</returns>
        [Authorize(Roles = "Owner,Admin")]
        [HttpPost("update")]
        public async Task<IActionResult> UpdateCategory([FromBody]UpdateCategoryCommand command, CancellationToken cancellationToken)
        {
            var result = await _mediator.Send(command, cancellationToken);
            return HandleResult(result);
        }
            

        /// <summary>
        /// Uploads (or replaces) the category's cover image (JPEG, PNG or WebP, max 5 MB). Returns the full CDN URL.
        /// Site, QR menu and online ordering show it as the category cover; without it they fall back to the first product photo.
        /// </summary>
        [Authorize(Roles = "Owner,Admin")]
        [HttpPost("{id:guid}/image")]
        [RequestSizeLimit(6_000_000)]
        public async Task<IActionResult> UploadImage([FromRoute] Guid id, IFormFile file, CancellationToken cancellationToken)
        {
            if (file is null || file.Length == 0)
                return BadRequest(new { Error = "Dosya seçilmedi." });

            await using Stream stream = file.OpenReadStream();
            var command = new UploadCategoryImageCommand
            {
                CategoryId = id,
                Content = stream,
                ContentType = file.ContentType,
                Length = file.Length
            };

            var result = await _mediator.Send(command, cancellationToken);
            return HandleResult(result);
        }

        /// <summary> Sets the category's cover image to a stock (shared library) image; nothing is uploaded or copied. Returns the CDN url. </summary>
        [Authorize(Roles = "Owner,Admin")]
        [HttpPost("{id:guid}/stock-image")]
        public async Task<IActionResult> SetStockImage([FromRoute] Guid id, [FromBody] StockImageBody body, CancellationToken cancellationToken)
        {
            var result = await _mediator.Send(new SetCategoryStockImageCommand { CategoryId = id, StockImageId = body.StockImageId }, cancellationToken);
            return HandleResult(result);
        }

        public sealed record StockImageBody(Guid StockImageId);

        #endregion
        #region delete methods

        /// <summary> Removes the category's cover image (covers fall back to the first product photo again). </summary>
        [Authorize(Roles = "Owner,Admin")]
        [HttpDelete("{id:guid}/image")]
        public async Task<IActionResult> RemoveImage([FromRoute] Guid id, CancellationToken cancellationToken)
        {
            var result = await _mediator.Send(new RemoveCategoryImageCommand { CategoryId = id }, cancellationToken);
            return HandleResult(result);
        }

        
        /// <summary>
        /// Deletes a category by its ID. Only accessible by Admin.
        /// </summary>
        /// <param name="id">The ID of the category to delete.</param>
        /// <param name="cancellationToken">Token to cancel the asynchronous operation.</param>
        /// <returns>200 OK with success message on deletion.</returns>
        
        [Authorize(Roles = "Owner,Admin")]
        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteCategory([FromRoute]Guid id, CancellationToken cancellationToken)
        {
            var result = await _mediator.Send(new DeleteCategoryCommand{Id= id}, cancellationToken);
            return HandleResult(result);
        }
        #endregion
    }
}

using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using RestaurantBill.Application.Features.Finance;
using RestaurantBill.Domain.Enums;

namespace RestaurantBill.WebAPI.Controllers;

// "Gelir & Gider": kategorili gider/gelir kayıtları ve dönem raporu (satış geliri ödemelerden otomatik). Yalnız
// yönetim (Owner/Admin); kasaya hareket yazmaz. Şube modunda o şube; sahibin "Tümü" modunda liste ve rapor bütün
// şubeler (?branchId= ile tek şube), kayıt/kategori eklemek için şube seçilmeli.
[Authorize(Roles = "Owner,Admin")]
[Route("api/finance")]
[ApiController]
public class FinanceController : BaseController
{
    private readonly IMediator _mediator;

    public FinanceController(IMediator mediator)
    {
        _mediator = mediator;
    }

    // ── Rapor ───────────────────────────────────────────────────────────────────────────────────

    /// <summary>Dönem özeti: satış geliri, diğer gelir, toplam gider, net; kategori ve ödeme şekline göre gider.</summary>
    [HttpGet("report")]
    public async Task<IActionResult> GetReport([FromQuery] DateOnly from, [FromQuery] DateOnly to, [FromQuery] Guid? branchId, CancellationToken cancellationToken)
    {
        var result = await _mediator.Send(new GetFinanceReportQuery { From = from, To = to, BranchId = branchId }, cancellationToken);
        return HandleResult(result);
    }

    // ── Kayıtlar ────────────────────────────────────────────────────────────────────────────────

    /// <summary>En yeni işlem tarihi önce; tarih aralığı, tür ve kategori süzgeci; sayfalı.</summary>
    [HttpGet("entries")]
    public async Task<IActionResult> GetEntries(
        [FromQuery] int pageNumber = 1,
        [FromQuery] int pageSize = 20,
        [FromQuery] DateOnly? from = null,
        [FromQuery] DateOnly? to = null,
        [FromQuery] FinanceEntryType? type = null,
        [FromQuery] Guid? categoryId = null,
        [FromQuery] Guid? branchId = null,
        CancellationToken cancellationToken = default)
    {
        var result = await _mediator.Send(new GetFinanceEntriesQuery
        {
            PageNumber = pageNumber,
            PageSize = pageSize,
            From = from,
            To = to,
            Type = type,
            CategoryId = categoryId,
            BranchId = branchId,
        }, cancellationToken);
        return HandleResult(result);
    }

    [HttpPost("entries")]
    public async Task<IActionResult> CreateEntry([FromBody] CreateFinanceEntryCommand command, CancellationToken cancellationToken)
    {
        var result = await _mediator.Send(command, cancellationToken);
        return HandleResult(result);
    }

    [HttpPut("entries/{id:guid}")]
    public async Task<IActionResult> UpdateEntry([FromRoute] Guid id, [FromBody] UpdateFinanceEntryCommand command, CancellationToken cancellationToken)
    {
        command.Id = id;
        var result = await _mediator.Send(command, cancellationToken);
        return HandleResult(result);
    }

    [HttpDelete("entries/{id:guid}")]
    public async Task<IActionResult> DeleteEntry([FromRoute] Guid id, CancellationToken cancellationToken)
    {
        var result = await _mediator.Send(new DeleteFinanceEntryCommand { Id = id }, cancellationToken);
        return HandleResult(result);
    }

    // ── Kategoriler ─────────────────────────────────────────────────────────────────────────────

    /// <summary>Şubenin kategorileri; ilk açılışta hazır varsayılanlar eklenir. "Tümü" modunda ?branchId= gerekir.</summary>
    [HttpGet("categories")]
    public async Task<IActionResult> GetCategories([FromQuery] Guid? branchId, CancellationToken cancellationToken)
    {
        var result = await _mediator.Send(new GetFinanceCategoriesQuery { BranchId = branchId }, cancellationToken);
        return HandleResult(result);
    }

    [HttpPost("categories")]
    public async Task<IActionResult> CreateCategory([FromBody] CreateFinanceCategoryCommand command, CancellationToken cancellationToken)
    {
        var result = await _mediator.Send(command, cancellationToken);
        return HandleResult(result);
    }

    /// <summary>{ name } — yalnız ad değişir; tür sabittir.</summary>
    [HttpPut("categories/{id:guid}")]
    public async Task<IActionResult> RenameCategory([FromRoute] Guid id, [FromBody] RenameFinanceCategoryCommand command, CancellationToken cancellationToken)
    {
        command.Id = id;
        var result = await _mediator.Send(command, cancellationToken);
        return HandleResult(result);
    }

    /// <summary>Yumuşak silme: eski kayıtlar kategori adıyla kalır.</summary>
    [HttpDelete("categories/{id:guid}")]
    public async Task<IActionResult> DeleteCategory([FromRoute] Guid id, CancellationToken cancellationToken)
    {
        var result = await _mediator.Send(new DeleteFinanceCategoryCommand { Id = id }, cancellationToken);
        return HandleResult(result);
    }

    // ── Tekrarlayan kalemler ────────────────────────────────────────────────────────────────────

    /// <summary>Tekrarlayan gelir/gider tanımları (sonraki vade ve bekleyen sayısıyla).</summary>
    [HttpGet("recurring")]
    public async Task<IActionResult> GetRecurrings([FromQuery] Guid? branchId, CancellationToken cancellationToken)
    {
        var result = await _mediator.Send(new GetFinanceRecurringsQuery { BranchId = branchId }, cancellationToken);
        return HandleResult(result);
    }

    /// <summary>Başlangıç bugün ya da geçmişteyse vadeler hemen üretilir (en fazla 12 ay geriye).</summary>
    [HttpPost("recurring")]
    public async Task<IActionResult> CreateRecurring([FromBody] CreateFinanceRecurringCommand command, CancellationToken cancellationToken)
    {
        var result = await _mediator.Send(command, cancellationToken);
        return HandleResult(result);
    }

    /// <summary>Yalnız gelecek vadeleri etkiler; yazılmış kayıtlar değişmez.</summary>
    [HttpPut("recurring/{id:guid}")]
    public async Task<IActionResult> UpdateRecurring([FromRoute] Guid id, [FromBody] UpdateFinanceRecurringCommand command, CancellationToken cancellationToken)
    {
        command.Id = id;
        var result = await _mediator.Send(command, cancellationToken);
        return HandleResult(result);
    }

    /// <summary>{ isActive } — pasifken geçen vadeler sonradan üretilmez.</summary>
    [HttpPut("recurring/{id:guid}/active")]
    public async Task<IActionResult> SetRecurringActive([FromRoute] Guid id, [FromBody] SetFinanceRecurringActiveCommand command, CancellationToken cancellationToken)
    {
        command.Id = id;
        var result = await _mediator.Send(command, cancellationToken);
        return HandleResult(result);
    }

    /// <summary>Yumuşak silme: gelecek üretim durur; geçmiş kayıtlar ve bekleyen vadeler kalır.</summary>
    [HttpDelete("recurring/{id:guid}")]
    public async Task<IActionResult> DeleteRecurring([FromRoute] Guid id, CancellationToken cancellationToken)
    {
        var result = await _mediator.Send(new DeleteFinanceRecurringCommand { Id = id }, cancellationToken);
        return HandleResult(result);
    }

    // ── Bekleyen vadeler (değişken tutarlı kalemler) ───────────────────────────────────────────

    /// <summary>Önce bugüne kadarki vadeleri üretir (catch-up), sonra onay bekleyenleri vade sırasıyla döner.</summary>
    [HttpGet("pending")]
    public async Task<IActionResult> GetPending([FromQuery] Guid? branchId, CancellationToken cancellationToken)
    {
        var result = await _mediator.Send(new GetFinancePendingQuery { BranchId = branchId }, cancellationToken);
        return HandleResult(result);
    }

    /// <summary>{ amount, date, paymentMethod, categoryId? } — bekleyeni kayda dönüştürür.</summary>
    [HttpPost("pending/{id:guid}/confirm")]
    public async Task<IActionResult> ConfirmPending([FromRoute] Guid id, [FromBody] ConfirmFinancePendingCommand command, CancellationToken cancellationToken)
    {
        command.Id = id;
        var result = await _mediator.Send(command, cancellationToken);
        return HandleResult(result);
    }

    /// <summary>"Bu dönem yok": kayıt yazılmaz.</summary>
    [HttpPost("pending/{id:guid}/skip")]
    public async Task<IActionResult> SkipPending([FromRoute] Guid id, CancellationToken cancellationToken)
    {
        var result = await _mediator.Send(new SkipFinancePendingCommand { Id = id }, cancellationToken);
        return HandleResult(result);
    }
}

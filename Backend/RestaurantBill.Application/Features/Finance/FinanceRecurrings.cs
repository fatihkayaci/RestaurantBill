using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using RestaurantBill.Application.Common;
using RestaurantBill.Application.DTOs.Finance;
using RestaurantBill.Application.Interfaces;
using RestaurantBill.Domain.Entities;
using RestaurantBill.Domain.Enums;
using RestaurantBill.Domain.Exceptions;
using RestaurantBill.Domain.Shared;

namespace RestaurantBill.Application.Features.Finance;

// Tekrarlayan gelir/gider kalemleri ve bekleyen vadeler. Kapsam ve yetki diğer Gelir & Gider uçlarıyla aynı: liste
// IReportScopeResolver ile, ekleme tek şubede (FinanceScope.ResolveSingleBranchAsync), id ile gelenler erişilebilir
// şubelerle sınırlı (başka şubeninki "bulunamadı"). Vade üretimi FinanceRecurringGenerator'da.

internal static class FinanceRecurringRules
{
    public const string NotFoundMessage = "Tekrarlayan kalem bulunamadı.";
    public const string PendingNotFoundMessage = "Bekleyen vade bulunamadı.";
    public const string AlreadyResolvedMessage = "Bu vade zaten işlenmiş; sayfayı yenileyin.";

    /// <summary>Listede ve denetim kaydında görünen ad: açıklama varsa o, yoksa kategori adı.</summary>
    public static string Label(FinanceRecurring recurring)
        => string.IsNullOrWhiteSpace(recurring.Description) ? recurring.Category?.Name ?? string.Empty : recurring.Description;

    public static string ScheduleText(FinanceRecurring r) => r.Frequency switch
    {
        FinanceRecurrenceFrequency.Haftalik => $"her {DayName(r.WeekDay!.Value)}",
        FinanceRecurrenceFrequency.Aylik => $"her ayın {r.MonthDay}. günü",
        FinanceRecurrenceFrequency.Yillik => $"her yıl {r.MonthDay} {MonthName(r.Month!.Value)}",
        _ => string.Empty,
    };

    private static string DayName(DayOfWeek day) => System.Globalization.CultureInfo.GetCultureInfo("tr-TR").DateTimeFormat.GetDayName(day);
    private static string MonthName(int month) => System.Globalization.CultureInfo.GetCultureInfo("tr-TR").DateTimeFormat.GetMonthName(month);

    public static async Task<FinanceRecurring?> FindAsync(IAppDbContext db, ICurrentUserService currentUser, Guid id, CancellationToken cancellationToken)
    {
        List<Guid> branchIds = await db.GetAccessibleBranchIdsAsync(currentUser, cancellationToken);
        return await db.FinanceRecurrings
            .Include(r => r.Category)
            .FirstOrDefaultAsync(r => r.Id == id && branchIds.Contains(r.BranchId) && !r.IsDeleted, cancellationToken);
    }

    public static async Task<FinanceRecurringOccurrence?> FindPendingAsync(IAppDbContext db, ICurrentUserService currentUser, Guid id, CancellationToken cancellationToken)
    {
        List<Guid> branchIds = await db.GetAccessibleBranchIdsAsync(currentUser, cancellationToken);
        return await db.FinanceRecurringOccurrences
            .Include(o => o.Recurring).ThenInclude(r => r.Category)
            .FirstOrDefaultAsync(o => o.Id == id && branchIds.Contains(o.BranchId), cancellationToken);
    }

    public static async Task<Branch?> BranchAsync(IAppDbContext db, Guid branchId, CancellationToken cancellationToken)
        => await db.Branches.AsNoTracking().FirstOrDefaultAsync(b => b.Id == branchId, cancellationToken);

    public static async Task<FinanceRecurringDto> ToDtoAsync(IAppDbContext db, FinanceRecurring r, DateOnly today, CancellationToken cancellationToken)
    {
        string branchName = await db.Branches.AsNoTracking().Where(b => b.Id == r.BranchId).Select(b => b.BranchName).FirstOrDefaultAsync(cancellationToken)
                            ?? string.Empty;
        int pending = await db.FinanceRecurringOccurrences
            .CountAsync(o => o.RecurringId == r.Id && o.Status == FinanceOccurrenceStatus.Bekliyor, cancellationToken);
        return ToDto(r, branchName, today, pending);
    }

    public static FinanceRecurringDto ToDto(FinanceRecurring r, string branchName, DateOnly today, int pendingCount) => new()
    {
        Id = r.Id,
        BranchId = r.BranchId,
        BranchName = branchName,
        Type = r.Type,
        CategoryId = r.CategoryId,
        CategoryName = r.Category.Name,
        CategoryDeleted = r.Category.IsDeleted,
        Amount = r.Amount,
        IsFixedAmount = r.IsFixedAmount,
        PaymentMethod = r.PaymentMethod,
        Description = r.Description,
        Frequency = r.Frequency,
        WeekDay = r.WeekDay,
        MonthDay = r.MonthDay,
        Month = r.Month,
        StartDate = r.StartDate,
        EndDate = r.EndDate,
        IsActive = r.IsActive,
        NextDueDate = r.Category.IsDeleted ? null : r.NextDueDate(today),
        PendingCount = pendingCount,
    };
}

// ── Liste ───────────────────────────────────────────────────────────────────────────────────────
public class GetFinanceRecurringsQuery : IRequest<Result<List<FinanceRecurringDto>>>
{
    /// <summary>Sahibin "Tümü" modunda tek şubeye süzer.</summary>
    public Guid? BranchId { get; set; }
}

public class GetFinanceRecurringsQueryHandler(IAppDbContext db, IReportScopeResolver scope, FinanceRecurringGenerator generator)
    : IRequestHandler<GetFinanceRecurringsQuery, Result<List<FinanceRecurringDto>>>
{
    public async Task<Result<List<FinanceRecurringDto>>> Handle(GetFinanceRecurringsQuery request, CancellationToken cancellationToken)
    {
        List<Branch> branches = await scope.ResolveAsync(request.BranchId, cancellationToken);
        List<Guid> branchIds = branches.Select(b => b.Id).ToList();
        Dictionary<Guid, DateOnly> today = branches.ToDictionary(b => b.Id, generator.Today);

        List<FinanceRecurring> items = await db.FinanceRecurrings.AsNoTracking()
            .Include(r => r.Category)
            .Where(r => branchIds.Contains(r.BranchId) && !r.IsDeleted)
            .ToListAsync(cancellationToken);
        List<Guid> ids = items.Select(r => r.Id).ToList();
        Dictionary<Guid, int> pending = await db.FinanceRecurringOccurrences.AsNoTracking()
            .Where(o => ids.Contains(o.RecurringId) && o.Status == FinanceOccurrenceStatus.Bekliyor)
            .GroupBy(o => o.RecurringId)
            .Select(g => new { g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.Key, x => x.Count, cancellationToken);

        List<FinanceRecurringDto> result = items
            .Select(r => FinanceRecurringRules.ToDto(r, branches.First(b => b.Id == r.BranchId).BranchName, today[r.BranchId],
                pending.GetValueOrDefault(r.Id)))
            .OrderByDescending(r => r.IsActive)
            .ThenBy(r => r.Type)
            .ThenBy(r => r.NextDueDate ?? DateOnly.MaxValue)
            .ThenBy(r => r.Description.Length == 0 ? r.CategoryName : r.Description, StringComparer.CurrentCulture)
            .ToList();
        return Result<List<FinanceRecurringDto>>.Success(result);
    }
}

// ── Ekle / düzenle ──────────────────────────────────────────────────────────────────────────────
public abstract class FinanceRecurringInput
{
    public Guid CategoryId { get; set; }
    public decimal Amount { get; set; }
    public bool IsFixedAmount { get; set; }
    public FinancePaymentMethod PaymentMethod { get; set; }
    public string? Description { get; set; }
    public FinanceRecurrenceFrequency Frequency { get; set; }
    public DayOfWeek? WeekDay { get; set; }
    public int? MonthDay { get; set; }
    public int? Month { get; set; }
    public DateOnly StartDate { get; set; }
    public DateOnly? EndDate { get; set; }
}

public class CreateFinanceRecurringCommand : FinanceRecurringInput, IRequest<Result<FinanceRecurringDto>>
{
    public Guid? BranchId { get; set; }
}

public class UpdateFinanceRecurringCommand : FinanceRecurringInput, IRequest<Result<FinanceRecurringDto>>
{
    public Guid Id { get; set; }
}

internal static class FinanceRecurringValidation
{
    public static void Apply<T>(AbstractValidator<T> v) where T : FinanceRecurringInput
    {
        v.RuleFor(x => x.CategoryId).NotEmpty().WithMessage("Kategori seçin.");
        v.RuleFor(x => x.Amount).GreaterThan(0).WithMessage("Tutar sıfırdan büyük olmalı.");
        v.RuleFor(x => x.Amount).LessThanOrEqualTo(FinanceEntry.MaxAmount).WithMessage("Tutar çok büyük.");
        v.RuleFor(x => x.Amount).Must(a => decimal.Round(a, 2) == a).WithMessage("Tutar en fazla 2 ondalık basamak olabilir.");
        v.RuleFor(x => x.PaymentMethod).IsInEnum().WithMessage("Ödeme şeklini seçin.");
        v.RuleFor(x => x.Frequency).IsInEnum().WithMessage("Sıklığı seçin.");
        v.RuleFor(x => x.StartDate).NotEqual(default(DateOnly)).WithMessage("Başlangıç tarihini girin.");
        v.RuleFor(x => x.EndDate).Must((x, end) => end is null || end >= x.StartDate).WithMessage("Bitiş tarihi başlangıçtan önce olamaz.");
        v.RuleFor(x => x.Description).Must(d => (d?.Trim().Length ?? 0) <= FinanceEntry.DescriptionMaxLength)
            .WithMessage($"Açıklama en fazla {FinanceEntry.DescriptionMaxLength} karakter olabilir.");
    }
}

public class CreateFinanceRecurringCommandValidator : AbstractValidator<CreateFinanceRecurringCommand>
{
    public CreateFinanceRecurringCommandValidator() => FinanceRecurringValidation.Apply(this);
}

public class UpdateFinanceRecurringCommandValidator : AbstractValidator<UpdateFinanceRecurringCommand>
{
    public UpdateFinanceRecurringCommandValidator() => FinanceRecurringValidation.Apply(this);
}

public class CreateFinanceRecurringCommandHandler(IAppDbContext db, ICurrentUserService currentUser, FinanceRecurringGenerator generator)
    : IRequestHandler<CreateFinanceRecurringCommand, Result<FinanceRecurringDto>>
{
    public async Task<Result<FinanceRecurringDto>> Handle(CreateFinanceRecurringCommand request, CancellationToken cancellationToken)
    {
        var (branchId, error) = await FinanceScope.ResolveSingleBranchAsync(db, currentUser, request.BranchId, cancellationToken);
        if (error is not null)
            return Result<FinanceRecurringDto>.Failure(error);

        FinanceCategory? category = await db.FinanceCategories
            .FirstOrDefaultAsync(c => c.Id == request.CategoryId && c.BranchId == branchId && !c.IsDeleted, cancellationToken);
        if (category is null)
            return Result<FinanceRecurringDto>.Failure(FinanceScope.CategoryNotFoundMessage);

        FinanceRecurring recurring;
        try
        {
            recurring = FinanceRecurring.Create(branchId, category, request.Amount, request.IsFixedAmount, request.PaymentMethod,
                request.Description, request.Frequency, request.WeekDay, request.MonthDay, request.Month, request.StartDate, request.EndDate);
        }
        catch (DomainException ex)
        {
            return Result<FinanceRecurringDto>.Failure(ex.Message);
        }

        db.FinanceRecurrings.Add(recurring);
        string actor = await FinanceScope.ActorNameAsync(db, currentUser, cancellationToken);
        db.AuditLogs.Add(AuditLog.Create(
            branchId,
            actor,
            AuditLogCategory.Payment,
            AuditLogSeverity.Info,
            "FinanceRecurringCreated",
            $"{actor} tekrarlayan {FinanceEntryRules.TypeLabel(recurring.Type)} ekledi: \"{FinanceRecurringRules.Label(recurring)}\", " +
            $"{FinanceRecurringRules.ScheduleText(recurring)}, {FinanceEntryRules.Money(recurring.Amount)}{(recurring.IsFixedAmount ? "" : " (tahmini)")}, " +
            $"{recurring.StartDate:dd.MM.yyyy} başlangıçlı.",
            nameof(FinanceRecurring),
            recurring.Id));
        await db.SaveChangesAsync(cancellationToken);

        // Başlangıç bugün ya da geçmişteyse vadeler hemen üretilir (geçmiş en fazla 12 ay).
        await generator.GenerateForRecurringAsync(recurring.Id, cancellationToken);

        Branch? branch = await FinanceRecurringRules.BranchAsync(db, branchId, cancellationToken);
        DateOnly today = branch is null ? DateOnly.FromDateTime(DateTime.UtcNow) : generator.Today(branch);
        return Result<FinanceRecurringDto>.Success(await FinanceRecurringRules.ToDtoAsync(db, recurring, today, cancellationToken));
    }
}

public class UpdateFinanceRecurringCommandHandler(IAppDbContext db, ICurrentUserService currentUser, FinanceRecurringGenerator generator)
    : IRequestHandler<UpdateFinanceRecurringCommand, Result<FinanceRecurringDto>>
{
    public async Task<Result<FinanceRecurringDto>> Handle(UpdateFinanceRecurringCommand request, CancellationToken cancellationToken)
    {
        FinanceRecurring? recurring = await FinanceRecurringRules.FindAsync(db, currentUser, request.Id, cancellationToken);
        if (recurring is null)
            return Result<FinanceRecurringDto>.Failure(FinanceRecurringRules.NotFoundMessage);

        FinanceCategory? category = await db.FinanceCategories
            .FirstOrDefaultAsync(c => c.Id == request.CategoryId && c.BranchId == recurring.BranchId, cancellationToken);
        if (category is null)
            return Result<FinanceRecurringDto>.Failure(FinanceScope.CategoryNotFoundMessage);
        if (category.IsDeleted)
            return Result<FinanceRecurringDto>.Failure("Bu kategori silinmiş; kaydetmek için başka bir kategori seçin.");
        if (category.Type != recurring.Type)
            return Result<FinanceRecurringDto>.Failure("Tanımın türü değiştirilemez; gider bir gider kategorisinde, gelir bir gelir kategorisinde kalır.");

        // Değişiklik yalnız gelecek vadeleri etkiler: bugüne kadar vadesi gelmişler önce eski kurala göre üretilir.
        await generator.GenerateForRecurringAsync(recurring.Id, cancellationToken);
        if (!db.ChangeTracker.Entries<FinanceRecurring>().Any(e => e.Entity == recurring))
        {
            // Üretim eşzamanlı bir çalışmayla çakıştı ve tanımı izlemeden çıkardı: güncel halini yeniden oku.
            recurring = await FinanceRecurringRules.FindAsync(db, currentUser, request.Id, cancellationToken);
            if (recurring is null)
                return Result<FinanceRecurringDto>.Failure(FinanceRecurringRules.NotFoundMessage);
        }

        decimal oldAmount = recurring.Amount;
        string oldSchedule = FinanceRecurringRules.ScheduleText(recurring);
        try
        {
            recurring.Update(category, request.Amount, request.IsFixedAmount, request.PaymentMethod, request.Description,
                request.Frequency, request.WeekDay, request.MonthDay, request.Month, request.StartDate, request.EndDate);
        }
        catch (DomainException ex)
        {
            return Result<FinanceRecurringDto>.Failure(ex.Message);
        }

        string actor = await FinanceScope.ActorNameAsync(db, currentUser, cancellationToken);
        db.AuditLogs.Add(AuditLog.Create(
            recurring.BranchId,
            actor,
            AuditLogCategory.Payment,
            AuditLogSeverity.Info,
            "FinanceRecurringUpdated",
            $"{actor} tekrarlayan {FinanceEntryRules.TypeLabel(recurring.Type)} \"{FinanceRecurringRules.Label(recurring)}\" tanımını düzenledi " +
            $"({oldSchedule} → {FinanceRecurringRules.ScheduleText(recurring)}; {FinanceEntryRules.Money(oldAmount)} → {FinanceEntryRules.Money(recurring.Amount)}). " +
            "Geçmiş kayıtlar değişmedi.",
            nameof(FinanceRecurring),
            recurring.Id));
        await db.SaveChangesAsync(cancellationToken);

        Branch? branch = await FinanceRecurringRules.BranchAsync(db, recurring.BranchId, cancellationToken);
        DateOnly today = branch is null ? DateOnly.FromDateTime(DateTime.UtcNow) : generator.Today(branch);
        return Result<FinanceRecurringDto>.Success(await FinanceRecurringRules.ToDtoAsync(db, recurring, today, cancellationToken));
    }
}

// ── Aktif / pasif ───────────────────────────────────────────────────────────────────────────────
public class SetFinanceRecurringActiveCommand : IRequest<Result<FinanceRecurringDto>>
{
    public Guid Id { get; set; }
    public bool IsActive { get; set; }
}

public class SetFinanceRecurringActiveCommandHandler(IAppDbContext db, ICurrentUserService currentUser, FinanceRecurringGenerator generator)
    : IRequestHandler<SetFinanceRecurringActiveCommand, Result<FinanceRecurringDto>>
{
    public async Task<Result<FinanceRecurringDto>> Handle(SetFinanceRecurringActiveCommand request, CancellationToken cancellationToken)
    {
        FinanceRecurring? recurring = await FinanceRecurringRules.FindAsync(db, currentUser, request.Id, cancellationToken);
        if (recurring is null)
            return Result<FinanceRecurringDto>.Failure(FinanceRecurringRules.NotFoundMessage);

        Branch? branch = await FinanceRecurringRules.BranchAsync(db, recurring.BranchId, cancellationToken);
        DateOnly today = branch is null ? DateOnly.FromDateTime(DateTime.UtcNow) : generator.Today(branch);

        if (recurring.IsActive != request.IsActive)
        {
            // Pasifken geçen vadeler sonradan üretilmez; yeniden açılınca bugünün vadesi (varsa) hemen üretilir.
            recurring.SetActive(request.IsActive, today);
            string actor = await FinanceScope.ActorNameAsync(db, currentUser, cancellationToken);
            db.AuditLogs.Add(AuditLog.Create(
                recurring.BranchId,
                actor,
                AuditLogCategory.Payment,
                AuditLogSeverity.Info,
                request.IsActive ? "FinanceRecurringActivated" : "FinanceRecurringDeactivated",
                $"{actor} tekrarlayan {FinanceEntryRules.TypeLabel(recurring.Type)} \"{FinanceRecurringRules.Label(recurring)}\" tanımını " +
                (request.IsActive ? "yeniden aktif etti." : "pasife aldı."),
                nameof(FinanceRecurring),
                recurring.Id));
            await db.SaveChangesAsync(cancellationToken);

            if (request.IsActive)
                await generator.GenerateForRecurringAsync(recurring.Id, cancellationToken);
        }

        return Result<FinanceRecurringDto>.Success(await FinanceRecurringRules.ToDtoAsync(db, recurring, today, cancellationToken));
    }
}

// ── Sil (yumuşak) ───────────────────────────────────────────────────────────────────────────────
public class DeleteFinanceRecurringCommand : IRequest<Result>
{
    public Guid Id { get; set; }
}

public class DeleteFinanceRecurringCommandHandler(IAppDbContext db, ICurrentUserService currentUser)
    : IRequestHandler<DeleteFinanceRecurringCommand, Result>
{
    public async Task<Result> Handle(DeleteFinanceRecurringCommand request, CancellationToken cancellationToken)
    {
        FinanceRecurring? recurring = await FinanceRecurringRules.FindAsync(db, currentUser, request.Id, cancellationToken);
        if (recurring is null)
            return Result.Failure(FinanceRecurringRules.NotFoundMessage);

        // Gelecek üretim durur. Yazılmış kayıtlar ve onay bekleyen vadeler kalır: bekleyen fatura (ör. geçen ayın
        // elektriği) tanım silinse de ödenecektir; yönetici onaylar ya da atlar.
        recurring.MarkAsDeleted();
        int pending = await db.FinanceRecurringOccurrences
            .CountAsync(o => o.RecurringId == recurring.Id && o.Status == FinanceOccurrenceStatus.Bekliyor, cancellationToken);
        string actor = await FinanceScope.ActorNameAsync(db, currentUser, cancellationToken);
        db.AuditLogs.Add(AuditLog.Create(
            recurring.BranchId,
            actor,
            AuditLogCategory.Payment,
            AuditLogSeverity.Warning,
            "FinanceRecurringDeleted",
            $"{actor} tekrarlayan {FinanceEntryRules.TypeLabel(recurring.Type)} \"{FinanceRecurringRules.Label(recurring)}\" tanımını sildi. " +
            "Geçmiş kayıtlar kaldı" + (pending > 0 ? $"; {pending} bekleyen vade onay/atla için listede duruyor." : "."),
            nameof(FinanceRecurring),
            recurring.Id));
        await db.SaveChangesAsync(cancellationToken);
        return Result.Success();
    }
}

// ── Bekleyenler ─────────────────────────────────────────────────────────────────────────────────
public class GetFinancePendingQuery : IRequest<Result<List<FinancePendingDto>>>
{
    public Guid? BranchId { get; set; }
}

public class GetFinancePendingQueryHandler(IAppDbContext db, IReportScopeResolver scope, FinanceRecurringGenerator generator)
    : IRequestHandler<GetFinancePendingQuery, Result<List<FinancePendingDto>>>
{
    public async Task<Result<List<FinancePendingDto>>> Handle(GetFinancePendingQuery request, CancellationToken cancellationToken)
    {
        List<Branch> branches = await scope.ResolveAsync(request.BranchId, cancellationToken);
        List<Guid> branchIds = branches.Select(b => b.Id).ToList();
        if (branchIds.Count == 0)
            return Result<List<FinancePendingDto>>.Success([]);

        // Sayfa açılışında catch-up: arka plan servisi henüz çalışmadıysa bugüne kadarki vadeler burada üretilir.
        await generator.GenerateForBranchesAsync(branchIds, cancellationToken);

        List<FinancePendingDto> items = await db.FinanceRecurringOccurrences.AsNoTracking()
            .Where(o => branchIds.Contains(o.BranchId) && o.Status == FinanceOccurrenceStatus.Bekliyor)
            .OrderBy(o => o.DueDate)
            .Select(o => new FinancePendingDto
            {
                Id = o.Id,
                RecurringId = o.RecurringId,
                BranchId = o.BranchId,
                BranchName = db.Branches.Where(b => b.Id == o.BranchId).Select(b => b.BranchName).FirstOrDefault() ?? string.Empty,
                Type = o.Recurring.Type,
                CategoryId = o.Recurring.CategoryId,
                CategoryName = o.Recurring.Category.Name,
                CategoryDeleted = o.Recurring.Category.IsDeleted,
                Description = o.Recurring.Description,
                DueDate = o.DueDate,
                EstimatedAmount = o.EstimatedAmount,
                PaymentMethod = o.Recurring.PaymentMethod,
            })
            .ToListAsync(cancellationToken);
        return Result<List<FinancePendingDto>>.Success(items);
    }
}

public class ConfirmFinancePendingCommand : IRequest<Result<FinanceEntryDto>>
{
    public Guid Id { get; set; }
    public decimal Amount { get; set; }
    /// <summary>Kaydın tarihi; varsayılan vade günüdür (fatura sonra gelirse düzeltilebilir).</summary>
    public DateOnly Date { get; set; }
    public FinancePaymentMethod PaymentMethod { get; set; }
    /// <summary>Boşsa tanımın kategorisi; tanımın kategorisi silindiyse aynı türden bir kategori seçilmeli.</summary>
    public Guid? CategoryId { get; set; }
}

public class ConfirmFinancePendingCommandValidator : AbstractValidator<ConfirmFinancePendingCommand>
{
    public ConfirmFinancePendingCommandValidator()
    {
        RuleFor(x => x.Amount).GreaterThan(0).WithMessage("Tutar sıfırdan büyük olmalı.");
        RuleFor(x => x.Amount).LessThanOrEqualTo(FinanceEntry.MaxAmount).WithMessage("Tutar çok büyük.");
        RuleFor(x => x.Amount).Must(a => decimal.Round(a, 2) == a).WithMessage("Tutar en fazla 2 ondalık basamak olabilir.");
        RuleFor(x => x.Date).NotEqual(default(DateOnly)).WithMessage("Tarihi girin.");
        RuleFor(x => x.PaymentMethod).IsInEnum().WithMessage("Ödeme şeklini seçin.");
    }
}

public class ConfirmFinancePendingCommandHandler(IAppDbContext db, ICurrentUserService currentUser)
    : IRequestHandler<ConfirmFinancePendingCommand, Result<FinanceEntryDto>>
{
    public async Task<Result<FinanceEntryDto>> Handle(ConfirmFinancePendingCommand request, CancellationToken cancellationToken)
    {
        FinanceRecurringOccurrence? occurrence = await FinanceRecurringRules.FindPendingAsync(db, currentUser, request.Id, cancellationToken);
        if (occurrence is null)
            return Result<FinanceEntryDto>.Failure(FinanceRecurringRules.PendingNotFoundMessage);
        if (occurrence.Status != FinanceOccurrenceStatus.Bekliyor)
            return Result<FinanceEntryDto>.Failure(FinanceRecurringRules.AlreadyResolvedMessage);

        FinanceRecurring recurring = occurrence.Recurring;
        FinanceCategory category = recurring.Category;
        if (request.CategoryId is Guid categoryId && categoryId != Guid.Empty && categoryId != category.Id)
        {
            FinanceCategory? chosen = await db.FinanceCategories
                .FirstOrDefaultAsync(c => c.Id == categoryId && c.BranchId == occurrence.BranchId && !c.IsDeleted, cancellationToken);
            if (chosen is null)
                return Result<FinanceEntryDto>.Failure(FinanceScope.CategoryNotFoundMessage);
            if (chosen.Type != recurring.Type)
                return Result<FinanceEntryDto>.Failure("Kategori, tekrarlayan kalemin türüyle uyumlu değil.");
            category = chosen;
        }
        if (category.IsDeleted)
            return Result<FinanceEntryDto>.Failure("Bu kalemin kategorisi silinmiş; onaylamak için başka bir kategori seçin.");

        FinanceEntry entry;
        try
        {
            entry = FinanceEntry.CreateFromRecurring(recurring, category, request.Amount, request.Date, request.PaymentMethod, recurring.Description);
            db.FinanceEntries.Add(entry);
            occurrence.Confirm(entry);
        }
        catch (DomainException ex)
        {
            return Result<FinanceEntryDto>.Failure(ex.Message);
        }

        string actor = await FinanceScope.ActorNameAsync(db, currentUser, cancellationToken);
        db.AuditLogs.Add(AuditLog.Create(
            occurrence.BranchId,
            actor,
            AuditLogCategory.Payment,
            AuditLogSeverity.Info,
            "FinanceRecurringConfirmed",
            $"{actor} tekrarlayan {FinanceEntryRules.TypeLabel(recurring.Type)} \"{FinanceRecurringRules.Label(recurring)}\" için " +
            $"{occurrence.DueDate:dd.MM.yyyy} vadesini onayladı: {FinanceEntryRules.Money(entry.Amount)} " +
            $"(tahmini {FinanceEntryRules.Money(occurrence.EstimatedAmount)}), {entry.Date:dd.MM.yyyy} tarihli kayıt.",
            nameof(FinanceEntry),
            entry.Id));

        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            // Aynı bekleyeni başka bir istek az önce onayladı ya da atladı.
            return Result<FinanceEntryDto>.Failure(FinanceRecurringRules.AlreadyResolvedMessage);
        }
        return Result<FinanceEntryDto>.Success(await FinanceEntryRules.ToDtoAsync(db, entry, cancellationToken));
    }
}

public class SkipFinancePendingCommand : IRequest<Result>
{
    public Guid Id { get; set; }
}

public class SkipFinancePendingCommandHandler(IAppDbContext db, ICurrentUserService currentUser)
    : IRequestHandler<SkipFinancePendingCommand, Result>
{
    public async Task<Result> Handle(SkipFinancePendingCommand request, CancellationToken cancellationToken)
    {
        FinanceRecurringOccurrence? occurrence = await FinanceRecurringRules.FindPendingAsync(db, currentUser, request.Id, cancellationToken);
        if (occurrence is null)
            return Result.Failure(FinanceRecurringRules.PendingNotFoundMessage);
        if (occurrence.Status != FinanceOccurrenceStatus.Bekliyor)
            return Result.Failure(FinanceRecurringRules.AlreadyResolvedMessage);

        occurrence.Skip();
        string actor = await FinanceScope.ActorNameAsync(db, currentUser, cancellationToken);
        db.AuditLogs.Add(AuditLog.Create(
            occurrence.BranchId,
            actor,
            AuditLogCategory.Payment,
            AuditLogSeverity.Info,
            "FinanceRecurringSkipped",
            $"{actor} tekrarlayan {FinanceEntryRules.TypeLabel(occurrence.Recurring.Type)} \"{FinanceRecurringRules.Label(occurrence.Recurring)}\" için " +
            $"{occurrence.DueDate:dd.MM.yyyy} vadesini atladı (bu dönem yok).",
            nameof(FinanceRecurring),
            occurrence.RecurringId));

        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            return Result.Failure(FinanceRecurringRules.AlreadyResolvedMessage);
        }
        return Result.Success();
    }
}

using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using RestaurantBill.Application.Interfaces;
using RestaurantBill.Domain.Entities;
using RestaurantBill.Domain.Enums;
using RestaurantBill.Domain.Exceptions;
using RestaurantBill.Domain.Shared;

namespace RestaurantBill.Application.Features.Branches.Payment;

// Oturumdaki şubenin IBAN bilgisi: Ayarlar → Ödeme'de düzenlenir (IBAN, hesap sahibi ve banka adını yalnız sahip değiştirir;
// yönetici QR menü anahtarını, ödeme notunu ve havale açıklamasını değiştirebilir), kasiyer IBAN ile ödemede QR'a yazar. Admin isterse
// aynı hesap masa QR sayfasında "IBAN ile öde" olarak da gösterilir (ShowIbanOnTable; varsayılan kapalı).

public class BranchPaymentSettingsDto
{
    /// <summary>Boşluksuz "TR..."; tanımlı değilse boş.</summary>
    public string Iban { get; set; } = string.Empty;
    /// <summary>"TR33 0006 ..." biçiminde, ekranda göstermek için.</summary>
    public string IbanFormatted { get; set; } = string.Empty;
    public string AccountHolderName { get; set; } = string.Empty;
    public string BankName { get; set; } = string.Empty;
    /// <summary>Masa QR sayfasında "IBAN ile öde" açık mı.</summary>
    public bool ShowIbanOnTable { get; set; }
    /// <summary>Ödeme ekranlarında gösterilen yönetici notu; boşsa ekranın sabit açıklaması.</summary>
    public string IbanPaymentNote { get; set; } = string.Empty;
    /// <summary>Havale açıklaması şablonu ({masa}, {siparis}); boşsa otomatik açıklama.</summary>
    public string IbanTransferDescription { get; set; } = string.Empty;

    public static BranchPaymentSettingsDto From(Branch branch) => new()
    {
        Iban = branch.Iban,
        IbanFormatted = branch.HasIban ? TurkishIban.Format(branch.Iban) : string.Empty,
        AccountHolderName = branch.IbanHolderName,
        BankName = branch.PaymentBankName,
        ShowIbanOnTable = branch.ShowIbanOnTable,
        IbanPaymentNote = branch.IbanPaymentNote,
        IbanTransferDescription = branch.IbanTransferDescription,
    };
}

// ── Oku ─────────────────────────────────────────────────────────────────────────────────────────
public class GetBranchPaymentSettingsQuery : IRequest<Result<BranchPaymentSettingsDto>>
{
}

public class GetBranchPaymentSettingsQueryHandler(IAppDbContext db, ICurrentUserService currentUser)
    : IRequestHandler<GetBranchPaymentSettingsQuery, Result<BranchPaymentSettingsDto>>
{
    public async Task<Result<BranchPaymentSettingsDto>> Handle(GetBranchPaymentSettingsQuery request, CancellationToken cancellationToken)
    {
        Branch? branch = await db.Branches.AsNoTracking()
            .FirstOrDefaultAsync(b => b.Id == currentUser.BranchId && !b.IsDeleted, cancellationToken);
        if (branch is null) return Result<BranchPaymentSettingsDto>.Failure("Şube bulunamadı.");

        return Result<BranchPaymentSettingsDto>.Success(BranchPaymentSettingsDto.From(branch));
    }
}

// ── Kaydet ──────────────────────────────────────────────────────────────────────────────────────
public class UpdateBranchPaymentSettingsCommand : IRequest<Result<BranchPaymentSettingsDto>>
{
    /// <summary>Boş bırakılırsa (hesap sahibiyle birlikte) IBAN kaldırılır.</summary>
    public string Iban { get; set; } = string.Empty;
    public string AccountHolderName { get; set; } = string.Empty;
    /// <summary>İsteğe bağlı.</summary>
    public string BankName { get; set; } = string.Empty;
    /// <summary>Masa QR sayfasında "IBAN ile öde"; geçerli IBAN ve hesap sahibi olmadan açılamaz.</summary>
    public bool ShowIbanOnTable { get; set; }
    /// <summary>İsteğe bağlı; IBAN gösterilen ekranlarda müşteriye/personele görünen not.</summary>
    public string IbanPaymentNote { get; set; } = string.Empty;
    /// <summary>İsteğe bağlı havale açıklaması şablonu; {masa} ve {siparis} ekranda doldurulur.</summary>
    public string IbanTransferDescription { get; set; } = string.Empty;
}

public class UpdateBranchPaymentSettingsCommandValidator : AbstractValidator<UpdateBranchPaymentSettingsCommand>
{
    public UpdateBranchPaymentSettingsCommandValidator()
    {
        RuleFor(x => x.Iban)
            .Must(TurkishIban.IsValid).WithMessage("Geçerli bir IBAN girin: TR ile başlayan 26 karakter.")
            .When(x => !string.IsNullOrWhiteSpace(x.Iban));

        RuleFor(x => x.AccountHolderName)
            .NotEmpty().WithMessage("Hesap sahibinin adını girin.")
            .When(x => !string.IsNullOrWhiteSpace(x.Iban));

        RuleFor(x => x.AccountHolderName)
            .MaximumLength(Branch.IbanHolderNameMaxLength)
            .WithMessage($"Hesap sahibi adı en fazla {Branch.IbanHolderNameMaxLength} karakter olabilir.");

        RuleFor(x => x.BankName)
            .MaximumLength(Branch.PaymentBankNameMaxLength)
            .WithMessage($"Banka adı en fazla {Branch.PaymentBankNameMaxLength} karakter olabilir.");

        RuleFor(x => x.ShowIbanOnTable)
            .Must((command, show) => !show || (TurkishIban.IsValid(command.Iban) && !string.IsNullOrWhiteSpace(command.AccountHolderName)))
            .WithMessage("QR menüde göstermek için önce geçerli bir IBAN ve hesap sahibi girin.");

        RuleFor(x => x.IbanPaymentNote)
            .Must(v => (v?.Trim().Length ?? 0) <= Branch.IbanPaymentNoteMaxLength)
            .WithMessage($"Ödeme notu en fazla {Branch.IbanPaymentNoteMaxLength} karakter olabilir.");

        RuleFor(x => x.IbanTransferDescription)
            .Must(v => (v?.Trim().Length ?? 0) <= Branch.IbanTransferDescriptionMaxLength)
            .WithMessage($"Havale açıklaması en fazla {Branch.IbanTransferDescriptionMaxLength} karakter olabilir.");
    }
}

public class UpdateBranchPaymentSettingsCommandHandler(IAppDbContext db, ICurrentUserService currentUser)
    : IRequestHandler<UpdateBranchPaymentSettingsCommand, Result<BranchPaymentSettingsDto>>
{
    public async Task<Result<BranchPaymentSettingsDto>> Handle(UpdateBranchPaymentSettingsCommand request, CancellationToken cancellationToken)
    {
        Branch? branch = await db.Branches
            .FirstOrDefaultAsync(b => b.Id == currentUser.BranchId && !b.IsDeleted, cancellationToken);
        if (branch is null) return Result<BranchPaymentSettingsDto>.Failure("Şube bulunamadı.");

        // Hesap bilgisi (IBAN, hesap sahibi, banka) para nereye gidecek demek: yalnız restoran sahibi değiştirir.
        bool accountChanged = TurkishIban.Normalize(request.Iban) != branch.Iban
            || (request.AccountHolderName?.Trim() ?? string.Empty) != branch.IbanHolderName
            || (request.BankName?.Trim() ?? string.Empty) != branch.PaymentBankName;
        if (accountChanged && currentUser.Role != nameof(UserRole.Owner))
            return Result<BranchPaymentSettingsDto>.Failure("IBAN bilgisini yalnız restoran sahibi değiştirebilir.");

        try
        {
            branch.SetIban(request.Iban, request.AccountHolderName, request.BankName);
            branch.SetShowIbanOnTable(request.ShowIbanOnTable);
            branch.SetIbanNotes(request.IbanPaymentNote, request.IbanTransferDescription);
        }
        catch (DomainException ex)
        {
            return Result<BranchPaymentSettingsDto>.Failure(ex.Message);
        }

        User? actor = await db.Users.FirstOrDefaultAsync(u => u.Id == currentUser.UserId, cancellationToken);
        db.AuditLogs.Add(AuditLog.Create(
            branch.Id,
            actor?.FullName ?? string.Empty,
            AuditLogCategory.System,
            AuditLogSeverity.Info,
            "BranchIbanUpdated",
            !branch.HasIban
                ? $"{actor?.FullName} {branch.BranchName} şubesinin IBAN bilgisini kaldırdı."
                : accountChanged
                    ? $"{actor?.FullName} {branch.BranchName} şubesinin IBAN bilgisini güncelledi ({branch.IbanHolderName}, …{branch.Iban[^4..]}; " +
                      $"QR menüde {(branch.ShowIbanOnTable ? "gösteriliyor" : "gösterilmiyor")})."
                    : $"{actor?.FullName} {branch.BranchName} şubesinin IBAN ödeme ayarlarını güncelledi (IBAN aynı; " +
                      $"QR menüde {(branch.ShowIbanOnTable ? "gösteriliyor" : "gösterilmiyor")}).",
            nameof(Branch),
            branch.Id));

        await db.SaveChangesAsync(cancellationToken);
        return Result<BranchPaymentSettingsDto>.Success(BranchPaymentSettingsDto.From(branch));
    }
}

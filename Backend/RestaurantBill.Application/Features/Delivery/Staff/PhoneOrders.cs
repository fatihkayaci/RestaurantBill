using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using RestaurantBill.Application.Common;
using RestaurantBill.Application.DTOs;
using RestaurantBill.Application.DTOs.Delivery;
using RestaurantBill.Application.Features.Delivery.Public;
using RestaurantBill.Application.Interfaces;
using RestaurantBill.Domain.Entities;
using RestaurantBill.Domain.Enums;
using RestaurantBill.Domain.Exceptions;
using RestaurantBill.Domain.Shared;

namespace RestaurantBill.Application.Features.Delivery.Staff;

// Telefon siparişi: personel (yönetici, paket yetkili kasiyer, yetkili garson) telefonla gelen paket/gel al siparişini
// girer. Müşteri sitesinin kuralları uygulanmaz (online sipariş kapalı/durdurulmuş, saat dışı, en az tutar, telefon
// doğrulaması, numara başına sınırlar, gel al ayarı); sipariş oluştuğu anda kabul edilir ve mutfağa gider.
internal static class PhoneOrderAccess
{
    public static async Task<string?> CheckAsync(IAppDbContext db, ICurrentUserService currentUser, CancellationToken cancellationToken)
    {
        StaffAccess access = await db.GetStaffAccessAsync(currentUser, cancellationToken);
        return access.PhoneOrderDeniedReason;
    }
}

// ── Form seçenekleri: bölgeler, IBAN, önerilen süreler ───────────────────────────────────────────
public class GetPhoneOrderOptionsQuery : IRequest<Result<PhoneOrderOptionsDto>>
{
    public Guid? BranchId { get; set; }
}

public class GetPhoneOrderOptionsQueryHandler(IAppDbContext db, ICurrentUserService currentUser)
    : IRequestHandler<GetPhoneOrderOptionsQuery, Result<PhoneOrderOptionsDto>>
{
    public async Task<Result<PhoneOrderOptionsDto>> Handle(GetPhoneOrderOptionsQuery request, CancellationToken cancellationToken)
    {
        if (await PhoneOrderAccess.CheckAsync(db, currentUser, cancellationToken) is { } denied)
            return Result<PhoneOrderOptionsDto>.Failure(denied);

        var (branchId, error) = await DeliveryStaff.ResolveSingleBranchAsync(db, currentUser, request.BranchId, cancellationToken);
        if (error is not null)
            return Result<PhoneOrderOptionsDto>.Failure(error);

        Branch branch = await db.Branches.AsNoTracking().FirstAsync(b => b.Id == branchId, cancellationToken);
        OnlineOrderSettings settings = branch.GetOnlineOrderSettings();
        List<PhoneOrderZoneDto> zones = await db.DeliveryZones.AsNoTracking()
            .Where(z => z.BranchId == branchId && z.IsActive && !z.IsDeleted)
            .OrderBy(z => z.SortOrder).ThenBy(z => z.Name)
            .Select(z => new PhoneOrderZoneDto
            {
                Id = z.Id,
                Name = z.Name,
                Fee = z.Fee,
                MinOrderAmount = z.MinOrderAmount,
                EstimatedMinutes = z.EstimatedMinutes
            })
            .ToListAsync(cancellationToken);

        return Result<PhoneOrderOptionsDto>.Success(new PhoneOrderOptionsDto
        {
            BranchId = branchId,
            Zones = zones,
            AcceptsIban = branch.HasPayableIban,
            DefaultEtaMinutes = settings.DefaultEtaMinutes,
            PickupEtaMinutes = settings.PickupEtaMinutes
        });
    }
}

// ── Engelli numara uyarısı: personel yine de devam edebilir ─────────────────────────────────────
public class CheckPhoneOrderPhoneQuery : IRequest<Result<PhoneOrderPhoneCheckDto>>
{
    public Guid? BranchId { get; set; }
    public string Phone { get; set; } = string.Empty;
}

public class CheckPhoneOrderPhoneQueryHandler(IAppDbContext db, ICurrentUserService currentUser)
    : IRequestHandler<CheckPhoneOrderPhoneQuery, Result<PhoneOrderPhoneCheckDto>>
{
    public async Task<Result<PhoneOrderPhoneCheckDto>> Handle(CheckPhoneOrderPhoneQuery request, CancellationToken cancellationToken)
    {
        if (await PhoneOrderAccess.CheckAsync(db, currentUser, cancellationToken) is { } denied)
            return Result<PhoneOrderPhoneCheckDto>.Failure(denied);

        var (branchId, error) = await DeliveryStaff.ResolveSingleBranchAsync(db, currentUser, request.BranchId, cancellationToken);
        if (error is not null)
            return Result<PhoneOrderPhoneCheckDto>.Failure(error);

        string phone = TurkishPhone.Normalize(request.Phone ?? string.Empty);
        if (phone.Length == 0)
            return Result<PhoneOrderPhoneCheckDto>.Success(new PhoneOrderPhoneCheckDto());

        BlockedPhone? blocked = await db.BlockedPhones.AsNoTracking()
            .FirstOrDefaultAsync(b => b.BranchId == branchId && b.Phone == phone && !b.IsDeleted, cancellationToken);
        return Result<PhoneOrderPhoneCheckDto>.Success(new PhoneOrderPhoneCheckDto
        {
            IsBlocked = blocked is not null,
            BlockReason = blocked?.Reason ?? string.Empty
        });
    }
}

// ── Oluşturma: fiyat sunucuda, sipariş kabul edilmiş olarak açılır, mutfak siparişi (Order) aynı anda ───────
public class CreatePhoneDeliveryOrderCommand : IRequest<Result<PhoneOrderCreatedDto>>
{
    public Guid? BranchId { get; set; }
    /// <summary>Formun açılışında üretilen anahtar; çift tıklamada aynı sipariş döner.</summary>
    public Guid ClientRequestId { get; set; }
    /// <summary>Gel al: bölge, adres ve teslimat ücreti yoktur.</summary>
    public bool Pickup { get; set; }
    /// <summary>Yalnızca adrese teslimde zorunlu; ücret bölgeden gelir.</summary>
    public Guid ZoneId { get; set; }
    public List<CartLineInput> Lines { get; set; } = [];
    public string CustomerName { get; set; } = string.Empty;
    public string Phone { get; set; } = string.Empty;
    public string Address { get; set; } = string.Empty;
    public string? AddressDirections { get; set; }
    public string? Note { get; set; }
    /// <summary>Adrese teslimde zorunlu (Nakit/Kart/Iban). Gel al'da boş ya da Iban.</summary>
    public PaymentMethod? PaymentMethod { get; set; }
    /// <summary>Müşteriye söylenen süre (dakika).</summary>
    public int EstimatedMinutes { get; set; }
}

public class CreatePhoneDeliveryOrderCommandValidator : AbstractValidator<CreatePhoneDeliveryOrderCommand>
{
    public CreatePhoneDeliveryOrderCommandValidator()
    {
        RuleFor(x => x.ClientRequestId).NotEqual(Guid.Empty).WithMessage("Geçersiz istek. Formu kapatıp yeniden açın.");
        RuleFor(x => x.ZoneId).NotEqual(Guid.Empty).When(x => !x.Pickup).WithMessage("Teslimat bölgesini seçin.");
        RuleFor(x => x.Lines).CartRules();
        RuleFor(x => x.CustomerName)
            .NotEmpty().WithMessage("Müşterinin adını girin.")
            .MaximumLength(DeliveryOrder.NameMaxLength).WithMessage($"Ad soyad en fazla {DeliveryOrder.NameMaxLength} karakter olabilir.");
        RuleFor(x => x.Phone)
            .Must(TurkishPhone.IsValid).WithMessage("Geçerli bir telefon numarası girin.");
        RuleFor(x => x.Address)
            .NotEmpty().When(x => !x.Pickup).WithMessage("Adresi girin.")
            .MaximumLength(DeliveryOrder.AddressMaxLength).WithMessage($"Adres en fazla {DeliveryOrder.AddressMaxLength} karakter olabilir.");
        RuleFor(x => x.AddressDirections)
            .MaximumLength(DeliveryOrder.DirectionsMaxLength).WithMessage($"Adres tarifi en fazla {DeliveryOrder.DirectionsMaxLength} karakter olabilir.");
        RuleFor(x => x.Note)
            .MaximumLength(DeliveryOrder.NoteMaxLength).WithMessage($"Sipariş notu en fazla {DeliveryOrder.NoteMaxLength} karakter olabilir.");
        RuleFor(x => x.PaymentMethod)
            .Must(m => m is PaymentMethod.Nakit or PaymentMethod.Kart or PaymentMethod.Iban).When(x => !x.Pickup)
            .WithMessage("Ödeme yöntemini seçin.");
        RuleFor(x => x.PaymentMethod)
            .Must(m => m is null or PaymentMethod.Iban).When(x => x.Pickup)
            .WithMessage(SubmitDeliveryOrderCommandHandler.PickupPaymentMessage);
        RuleFor(x => x.EstimatedMinutes)
            .InclusiveBetween(DeliveryZone.EstimatedMinutesMin, DeliveryZone.EstimatedMinutesMax)
            .WithMessage($"Tahmini süre {DeliveryZone.EstimatedMinutesMin}–{DeliveryZone.EstimatedMinutesMax} dakika arasında olmalı.");
    }
}

public class CreatePhoneDeliveryOrderCommandHandler(
    IAppDbContext db,
    ICurrentUserService currentUser,
    IOrderPricingService pricing,
    ICashierNotificationService cashierNotifications,
    IKitchenNotificationService kitchenNotifications,
    TimeProvider clock)
    : IRequestHandler<CreatePhoneDeliveryOrderCommand, Result<PhoneOrderCreatedDto>>
{
    public const string IbanUnavailableMessage = "Şubede geçerli bir IBAN tanımlı değil; nakit ya da kart seçin.";
    public const string ZoneUnavailableMessage = "Seçilen bölgeye teslimat kapalı. Listeden başka bir bölge seçin.";

    public async Task<Result<PhoneOrderCreatedDto>> Handle(CreatePhoneDeliveryOrderCommand request, CancellationToken cancellationToken)
    {
        if (await PhoneOrderAccess.CheckAsync(db, currentUser, cancellationToken) is { } denied)
            return Fail(denied);

        var (branchId, branchError) = await DeliveryStaff.ResolveSingleBranchAsync(db, currentUser, request.BranchId, cancellationToken);
        if (branchError is not null)
            return Fail(branchError);

        // Çift tıklama ya da bağlantı kopması: ilk sipariş döner.
        if (await FindExistingAsync(branchId, request.ClientRequestId, cancellationToken) is { } existing)
            return Ok(existing);

        string phone = TurkishPhone.Normalize(request.Phone);
        if (phone.Length == 0)
            return Fail("Geçerli bir telefon numarası girin.");

        Branch branch = await db.Branches.AsNoTracking().FirstAsync(b => b.Id == branchId, cancellationToken);
        // IBAN'ı personel müşteriye söyler: şubede ödeme alınabilir bir IBAN olması yeterli (sitedeki "IBAN kabul" ayarı aranmaz).
        if (request.PaymentMethod == PaymentMethod.Iban && !branch.HasPayableIban)
            return Fail(IbanUnavailableMessage);

        // Bölge dışı adres engellenmez ama bölgesiz sipariş de açılmaz: personel en yakın bölgeyi seçer (ücret oradan gelir).
        DeliveryZone? zone = null;
        if (!request.Pickup)
        {
            zone = await db.DeliveryZones.AsNoTracking()
                .FirstOrDefaultAsync(z => z.Id == request.ZoneId && z.BranchId == branchId && z.IsActive && !z.IsDeleted, cancellationToken);
            if (zone is null)
                return Fail(ZoneUnavailableMessage);
        }

        Result<PricedCart> pricedResult = await pricing.PriceCartAsync(branchId, request.Lines, zone, cancellationToken);
        if (pricedResult.IsFailure)
            return Fail(pricedResult.Error!);
        PricedCart cart = pricedResult.Value!;

        bool phoneBlocked = await db.BlockedPhones.AsNoTracking()
            .AnyAsync(b => b.BranchId == branchId && b.Phone == phone && !b.IsDeleted, cancellationToken);
        string actor = await db.ActorNameAsync(currentUser, cancellationToken);
        DateTime now = clock.GetUtcNow().UtcDateTime;

        // Numara şube içinde en büyük + 1; aynı anda açılan iki sipariş çakışırsa bir kez yeniden numara alınır.
        for (int attempt = 0; ; attempt++)
        {
            DeliveryOrder delivery;
            Order order;
            AuditLog audit;
            try
            {
                (delivery, order, audit) = await BuildAsync(branchId, phone, zone, cart, request, actor, phoneBlocked, now, cancellationToken);
            }
            catch (DomainException ex)
            {
                return Fail(ex.Message);
            }

            try
            {
                await db.SaveChangesAsync(cancellationToken);
            }
            catch (DbUpdateException) when (attempt == 0)
            {
                Detach(delivery, order, audit);
                if (await FindExistingAsync(branchId, request.ClientRequestId, cancellationToken) is { } raced)
                    return Ok(raced);
                continue;
            }

            // Kabuldeki gibi: mutfak ve kasa listeleri, online sipariş ekranları yenilenir. Personel girdiği için "yeni sipariş" uyarısı çalmaz.
            await kitchenNotifications.SendOrdersChangedAsync(branchId);
            await cashierNotifications.SendOrdersChangedAsync(branchId);
            await cashierNotifications.SendDeliveryOrdersChangedAsync(branchId,
                new DeliveryOrdersChangedDto { Id = delivery.Id, Status = delivery.Status });
            return Ok(delivery);
        }
    }

    private async Task<(DeliveryOrder, Order, AuditLog)> BuildAsync(Guid branchId, string phone, DeliveryZone? zone, PricedCart cart,
        CreatePhoneDeliveryOrderCommand request, string actor, bool phoneBlocked, DateTime now, CancellationToken cancellationToken)
    {
        int lastNumber = await db.DeliveryOrders
            .Where(d => d.BranchId == branchId)
            .MaxAsync(d => (int?)d.Number, cancellationToken) ?? 0;

        DeliveryOrder delivery = zone is null
            ? DeliveryOrder.CreatePickup(branchId, lastNumber + 1, request.ClientRequestId, request.CustomerName, phone,
                request.Note, request.PaymentMethod, clientIp: null)
            : DeliveryOrder.Create(branchId, lastNumber + 1, request.ClientRequestId, request.CustomerName, phone,
                request.Address, request.AddressDirections, request.Note, zone, request.PaymentMethod!.Value, clientIp: null);
        delivery.MarkPhoneOrder();

        Order order = delivery.IsPickup
            ? Order.CreatePickup(branchId, delivery.Note)
            : Order.CreateDelivery(branchId, delivery.DeliveryFee, delivery.Note);

        foreach (PricedLine line in cart.Lines)
        {
            if (line.SetMenu is { } setMenu)
            {
                delivery.AddSetMenuLine(setMenu, line.UnitPrice, line.TaxRate, line.Quantity, DeliveryScope.SerializeSelections(line.Selections), line.Note);
                order.AddSetMenuAtPrice(setMenu, line.Selections, line.UnitPrice, line.Quantity, line.TaxRate, line.Note);
            }
            else
            {
                delivery.AddProductLine(line.Product!, line.UnitPrice, line.TaxRate, line.Quantity, line.Note);
                order.AddItemAtPrice(line.Product!, line.UnitPrice, line.Quantity, line.TaxRate, line.Note);
            }
        }

        delivery.Accept(order, request.EstimatedMinutes, currentUser.UserId, now);

        db.DeliveryOrders.Add(delivery);
        db.Orders.Add(order);
        string kind = delivery.IsPickup ? "gel al" : $"paket ({delivery.ZoneName})";
        AuditLog audit = AuditLog.Create(branchId, actor, AuditLogCategory.Order,
            phoneBlocked ? AuditLogSeverity.Warning : AuditLogSeverity.Info, "PhoneDeliveryOrderCreated",
            $"{actor} telefonla {kind} sipariş #{delivery.Number} girdi (₺{delivery.Total:0.##}, {request.EstimatedMinutes} dk)."
                + (phoneBlocked ? " Numara engelli listede." : string.Empty),
            nameof(DeliveryOrder), delivery.Id);
        db.AuditLogs.Add(audit);
        return (delivery, order, audit);
    }

    private void Detach(DeliveryOrder delivery, Order order, AuditLog audit)
    {
        foreach (DeliveryOrderLine line in delivery.Lines)
            db.DeliveryOrderLines.Entry(line).State = EntityState.Detached;
        foreach (OrderItem item in order.OrderItems)
            db.OrderItems.Entry(item).State = EntityState.Detached;
        db.DeliveryOrders.Entry(delivery).State = EntityState.Detached;
        db.Orders.Entry(order).State = EntityState.Detached;
        db.AuditLogs.Entry(audit).State = EntityState.Detached;
    }

    private Task<DeliveryOrder?> FindExistingAsync(Guid branchId, Guid clientRequestId, CancellationToken cancellationToken)
        => db.DeliveryOrders.AsNoTracking().FirstOrDefaultAsync(d => d.BranchId == branchId && d.ClientRequestId == clientRequestId, cancellationToken);

    private static Result<PhoneOrderCreatedDto> Ok(DeliveryOrder delivery)
        => Result<PhoneOrderCreatedDto>.Success(new PhoneOrderCreatedDto { Id = delivery.Id, Number = delivery.Number, Total = delivery.Total });

    private static Result<PhoneOrderCreatedDto> Fail(string message) => Result<PhoneOrderCreatedDto>.Failure(message);
}

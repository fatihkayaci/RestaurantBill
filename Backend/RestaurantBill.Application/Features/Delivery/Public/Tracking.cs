using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using RestaurantBill.Application.Common;
using RestaurantBill.Application.DTOs;
using RestaurantBill.Application.DTOs.CustomerSite;
using RestaurantBill.Application.DTOs.Delivery;
using RestaurantBill.Application.Features.CustomerSite;
using RestaurantBill.Application.Interfaces;
using RestaurantBill.Domain.Entities;
using RestaurantBill.Domain.Enums;
using RestaurantBill.Domain.Exceptions;
using RestaurantBill.Domain.Shared;

namespace RestaurantBill.Application.Features.Delivery.Public;

internal static class TrackingLookup
{
    /// <summary>"Kurye Kaan Demir" gibi tam addan yalnızca ilk kelime; boşsa boş.</summary>
    public static string FirstName(string? fullName)
        => (fullName ?? string.Empty).Split(' ', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).FirstOrDefault() ?? string.Empty;

    // Anahtar rastgele 128 bittir; yine de yalnızca slug'ın restoranındaki sipariş bulunur.
    public static async Task<(DeliveryOrder? Order, Branch? Branch)> FindAsync(
        IAppDbContext db, ITenantResolver tenant, string token, bool track, CancellationToken cancellationToken)
    {
        string normalized = token?.Trim().ToLowerInvariant() ?? string.Empty;
        if (normalized.Length != AccessToken.Length)
            return (null, null);

        Company? company = await CustomerSiteScope.ResolveCompanyAsync(db, tenant, cancellationToken);
        if (company is null)
            return (null, null);

        IQueryable<DeliveryOrder> query = db.DeliveryOrders.Include(d => d.Lines);
        if (!track)
            query = query.AsNoTracking();

        DeliveryOrder? order = await query.FirstOrDefaultAsync(d => d.AccessToken == normalized && !d.IsDeleted, cancellationToken);
        if (order is null)
            return (null, null);

        Branch? branch = await db.Branches.AsNoTracking()
            .FirstOrDefaultAsync(b => b.Id == order.BranchId && b.CompanyId == company.Id && !b.IsDeleted, cancellationToken);
        return branch is null ? (null, null) : (order, branch);
    }
}

// ── Takip sayfası ───────────────────────────────────────────────────────────────────────────────
public class GetDeliveryTrackingQuery : IRequest<Result<DeliveryTrackingDto>>
{
    public string Token { get; set; } = string.Empty;
}

// storageOptions: kapak görselinin tam adresi için (yoksa kapak boş döner; eski testler iki parametreyle kurar).
public class GetDeliveryTrackingQueryHandler(IAppDbContext db, ITenantResolver tenant, IOptions<BunnyStorageOptions>? storageOptions = null)
    : IRequestHandler<GetDeliveryTrackingQuery, Result<DeliveryTrackingDto>>
{
    public async Task<Result<DeliveryTrackingDto>> Handle(GetDeliveryTrackingQuery request, CancellationToken cancellationToken)
    {
        var (order, branch) = await TrackingLookup.FindAsync(db, tenant, request.Token, track: false, cancellationToken);
        if (order is null || branch is null)
            return Result<DeliveryTrackingDto>.Failure(DeliveryScope.TrackingNotFoundMessage);

        Dictionary<Guid, string> names = await db.LoadSelectionNamesAsync([order], cancellationToken);

        // Müşteriye kuryenin yalnızca ilk adı, yalnızca sipariş yoldayken gösterilir.
        string courierFirstName = string.Empty;
        if (order.Status == DeliveryOrderStatus.OnTheWay && order.CourierUserId is Guid courierId)
        {
            string? fullName = await db.Users.AsNoTracking().Where(u => u.Id == courierId).Select(u => u.FullName).FirstOrDefaultAsync(cancellationToken);
            courierFirstName = TrackingLookup.FirstName(fullName);
        }

        // Takip sayfası restoranın markasıyla açılır: ad, vurgu rengi ve kapak (restoran sitesiyle aynı alanlar).
        var company = await db.Companies.AsNoTracking()
            .Where(c => c.Id == branch.CompanyId).Select(c => new { c.Name, c.Site }).FirstOrDefaultAsync(cancellationToken);
        string companyName = company?.Name ?? string.Empty;
        SiteSnapshot site = company?.Site ?? SiteSnapshot.Empty;
        string cdnBaseUrl = storageOptions?.Value.CdnBaseUrl.TrimEnd('/') ?? string.Empty;

        return Result<DeliveryTrackingDto>.Success(new DeliveryTrackingDto
        {
            CompanyName = companyName,
            AccentColor = site.AccentColor,
            Theme = site.Content.Theme,
            Design = site.Content.Design,
            Font = site.Content.Font,
            CoverImageUrl = string.IsNullOrWhiteSpace(site.CoverImage) || cdnBaseUrl.Length == 0 ? string.Empty : $"{cdnBaseUrl}/{site.CoverImage}",
            AcceptedAt = order.AcceptedAt,
            Number = order.Number,
            TrackingCode = TrackingCode.Format(order.TrackingCode),
            Status = order.Status,
            StatusLabel = DeliveryScope.CustomerLabel(order.Status, order.IsPickup),
            StatusDescription = DeliveryScope.CustomerDescription(order),
            IsPickup = order.IsPickup,
            PickupAddress = order.IsPickup ? DeliveryScope.PickupAddressOf(branch) : string.Empty,
            CustomerName = DeliveryScope.MaskName(order.CustomerName),
            CustomerPhone = DeliveryScope.MaskPhone(order.CustomerPhone),
            ZoneName = order.ZoneName,
            PaymentPreference = order.PaymentPreference,
            // Ayar sonradan kapatılsa da müşterinin seçtiği IBAN'a ödeyebilmesi için şubenin IBAN'ı gösterilir.
            IbanPayment = order.PaymentPreference == PaymentMethod.Iban
                && order.Status is not (DeliveryOrderStatus.Rejected or DeliveryOrderStatus.Cancelled)
                    ? TableIbanPaymentDto.ForPayment(branch)
                    : null,
            Lines = DeliveryScope.ToLineDtos(order, names),
            Subtotal = order.Subtotal,
            DeliveryFee = order.DeliveryFee,
            Total = order.Total,
            CreatedAt = order.CreatedAt,
            EstimatedMinutes = order.EstimatedMinutes,
            EstimatedDeliveryAt = order.AcceptedAt is DateTime acceptedAt && order.EstimatedMinutes is int eta ? acceptedAt.AddMinutes(eta) : null,
            DeliveredAt = order.DeliveredAt,
            DispatchedAt = order.DispatchedAt,
            CourierFirstName = courierFirstName,
            RejectReason = order.RejectReason,
            CancelReason = order.CancelReason,
            CanCancel = order.Status == DeliveryOrderStatus.Received,
            BranchName = branch.BranchName,
            RestaurantPhone = branch.Number
        });
    }
}

// ── Takip koduyla bulma: müşteri sayfayı kapattıysa SMS/e-postadaki ya da telefonda okunan kodla döner ─────────
public class FindDeliveryOrderByCodeQuery : IRequest<Result<DeliveryTrackingLookupDto>>
{
    public string Code { get; set; } = string.Empty;
}

public class FindDeliveryOrderByCodeQueryHandler(IAppDbContext db, ITenantResolver tenant, TimeProvider clock)
    : IRequestHandler<FindDeliveryOrderByCodeQuery, Result<DeliveryTrackingLookupDto>>
{
    /// <summary>Kodla yalnızca son günlerin siparişleri bulunur; eski siparişler tahmin denemelerine açık kalmasın.</summary>
    public const int LookupWindowDays = 30;

    public async Task<Result<DeliveryTrackingLookupDto>> Handle(FindDeliveryOrderByCodeQuery request, CancellationToken cancellationToken)
    {
        string code = TrackingCode.Normalize(request.Code);
        if (code.Length == 0)
            return Result<DeliveryTrackingLookupDto>.Failure(DeliveryScope.TrackingCodeNotFoundMessage);

        Company? company = await CustomerSiteScope.ResolveCompanyAsync(db, tenant, cancellationToken);
        if (company is null)
            return Result<DeliveryTrackingLookupDto>.Failure(DeliveryScope.TrackingCodeNotFoundMessage);

        DateTime since = clock.GetUtcNow().UtcDateTime.AddDays(-LookupWindowDays);
        // Kod tüm restoranlarda tektir; yine de yalnızca slug'ın restoranının şubelerindeki sipariş döner.
        DeliveryTrackingLookupDto? found = await db.DeliveryOrders.AsNoTracking()
            .Where(d => d.TrackingCode == code && !d.IsDeleted && d.CreatedAt >= since)
            .Where(d => db.Branches.Any(b => b.Id == d.BranchId && b.CompanyId == company.Id && !b.IsDeleted))
            .Select(d => new DeliveryTrackingLookupDto { Token = d.AccessToken, Number = d.Number, Status = d.Status })
            .FirstOrDefaultAsync(cancellationToken);

        return found is null
            ? Result<DeliveryTrackingLookupDto>.Failure(DeliveryScope.TrackingCodeNotFoundMessage)
            : Result<DeliveryTrackingLookupDto>.Success(found);
    }
}

// ── Müşteri iptali: yalnızca restoran onaylamadan önce ─────────────────────────────────────────────
public class CancelDeliveryOrderByCustomerCommand : IRequest<Result>
{
    public string Token { get; set; } = string.Empty;
}

public class CancelDeliveryOrderByCustomerCommandHandler(
    IAppDbContext db, ITenantResolver tenant, ICashierNotificationService cashierNotifications, TimeProvider clock)
    : IRequestHandler<CancelDeliveryOrderByCustomerCommand, Result>
{
    public async Task<Result> Handle(CancelDeliveryOrderByCustomerCommand request, CancellationToken cancellationToken)
    {
        var (order, _) = await TrackingLookup.FindAsync(db, tenant, request.Token, track: true, cancellationToken);
        if (order is null)
            return Result.Failure(DeliveryScope.TrackingNotFoundMessage);

        try
        {
            order.CancelByCustomer(clock.GetUtcNow().UtcDateTime);
        }
        catch (DomainException ex)
        {
            return Result.Failure(ex.Message);
        }

        db.AddAudit(order, "Online müşteri", "DeliveryOrderCancelledByCustomer", $"Müşteri online paket sipariş #{order.Number}'i iptal etti.");
        await db.SaveChangesAsync(cancellationToken);

        await cashierNotifications.SendDeliveryOrdersChangedAsync(order.BranchId,
            new DeliveryOrdersChangedDto { Id = order.Id, Status = order.Status });
        return Result.Success();
    }
}

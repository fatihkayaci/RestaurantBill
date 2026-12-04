using RestaurantBill.Domain.Enums;

namespace RestaurantBill.Application.DTOs;
public class OrderDto
{
    public Guid Id { get; set; }
    /// <summary>Paket siparişte null.</summary>
    public Guid? TableId { get; set; }
    /// <summary>Masa adı; paket siparişte "PAKET #123 · Moda" (etiket yüklenmediyse "Paket").</summary>
    public string TableName { get; set; } = string.Empty;
    public OrderType OrderType { get; set; }
    /// <summary>Paket siparişin şube içindeki numarası; masa siparişinde null.</summary>
    public int? DeliveryNumber { get; set; }
    /// <summary>Paket siparişin teslimat bölgesi (mahalle); masa siparişinde null.</summary>
    public string? ZoneName { get; set; }
    /// <summary>Paket sipariş personelce telefonla girildi; masa siparişinde false.</summary>
    public bool IsPhoneOrder { get; set; }
    public string Note { get; set; } = string.Empty;
    public decimal TotalPrice { get; set; }
    /// <summary>Tutar girerek (ürün seçmeden) alınmış, henüz kapanmamış ödemelerin toplamı.</summary>
    public decimal PaidAmount { get; set; }
    /// <summary>Masada ödenecek kalan: TotalPrice - PaidAmount.</summary>
    public decimal RemainingAmount { get; set; }
    public OrderStatus Status { get; set; }
    public DateTime CreatedAt { get; set; }
    public string CreatedByUserName { get; set; } = string.Empty;
    /// <summary>Garson hesabı istediyse istek anı (UTC), yoksa null.</summary>
    public DateTime? BillRequestedAt { get; set; }
    /// <summary>Müşterinin hesap isterken seçtiği ödeme tercihi; null: belirtilmedi.</summary>
    public BillPaymentHint? BillPaymentHint { get; set; }
    /// <summary>Müşteri hesabın kaç kişiye bölüneceğini söyledi; null: bölünmeyecek.</summary>
    public int? BillSplitCount { get; set; }
    public ICollection<OrderItemDto> OrderItems { get; set; } = new List<OrderItemDto>();
}

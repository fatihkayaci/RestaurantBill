namespace RestaurantBill.Domain.Enums;

// Gider/gelir kaydının ödeme şekli. Satış ödemelerinin PaymentMethod'undan ayrıdır (QR yok, "Diğer" var); kasaya
// hareket yazılmaz, yalnız raporda dağılım için tutulur.
public enum FinancePaymentMethod
{
    Nakit = 1,
    Kart = 2,
    Havale = 3,
    Diger = 4
}

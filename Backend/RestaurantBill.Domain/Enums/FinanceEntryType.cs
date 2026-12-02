namespace RestaurantBill.Domain.Enums;

// Gelir & Gider kaydının türü. Satış geliri elle girilmez; ödemelerden hesaplanır (Gelir burada "diğer gelir"dir).
public enum FinanceEntryType
{
    Gider = 1,
    Gelir = 2
}
